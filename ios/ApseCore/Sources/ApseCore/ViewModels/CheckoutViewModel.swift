import Foundation
import Observation

/// Places one order. One idempotency key belongs to the attempt and is reused for every retry,
/// so an answer lost on the way back can never lead to a second order.
@MainActor @Observable
public final class CheckoutViewModel: Identifiable {
    public private(set) var quote: CartQuote?
    public private(set) var addresses: [Address] = []
    public var selectedAddressID: String?
    public var draft: AddressDraft
    public var savesAddress = true
    public var methodKey: String?
    public var phone = ""
    public var poReference = ""

    public private(set) var isLoading = false
    public private(set) var isPlacing = false
    public private(set) var fields: [String: String] = [:]
    public private(set) var errorMessage: String?
    public private(set) var notice: String?
    public private(set) var result: CheckoutResult?
    /// The last request got no clear answer. Only the same request may be sent again.
    public private(set) var outcomeUnknown = false

    public let config: AppConfig
    private let shop: ShopRepository
    private let account: AccountRepository
    private let cart: CartModel
    private let idempotencyKey: String
    private var unanswered: CheckoutRequest?

    public init(config: AppConfig, services: Services, cart: CartModel, user: User?, idempotencyKey: String = UUID().uuidString) {
        self.config = config
        (shop, account, self.cart, self.idempotencyKey) = (services.shop, services.account, cart, idempotencyKey)
        draft = AddressDraft(name: user?.name ?? "", phone: user?.phone ?? "", country: config.market.country)
        phone = user?.phone ?? ""
    }

    // MARK: Choices

    public var methods: [PaymentMethod] { config.methods(forTotal: quote?.totalMinor ?? 0) }
    public var method: PaymentMethod? { methods.first { $0.key == methodKey } }
    public var usesNewAddress: Bool { selectedAddressID == nil }
    public var canPlace: Bool { !isPlacing && !isLoading && (outcomeUnknown || (quote?.canCheckOut == true && method != nil)) }

    public func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            async let saved = account.addresses()
            async let price = shop.cart(channel: cart.channel, promo: cart.promo)
            let (list, fresh) = (try await saved, try await price)
            addresses = list
            show(fresh)
            selectedAddressID = (list.first { $0.isDefault == true } ?? list.first)?.id
            if method == nil { methodKey = methods.count == 1 ? methods.first?.key : nil }
            errorMessage = nil
        } catch {
            errorMessage = error.userMessage
        }
    }

    // MARK: Placing the order

    public func placeOrder() async {
        guard canPlace, result == nil else { return }
        (errorMessage, notice, fields) = (nil, nil, [:])
        isPlacing = true
        defer { isPlacing = false }

        if let unanswered { await send(unanswered); return }
        guard let request = makeRequest(), await priceIsUnchanged() else { return }
        await send(request)
    }

    private func makeRequest() -> CheckoutRequest? {
        guard let method else { errorMessage = "Choose how to pay."; return nil }
        let address: AddressDraft
        if let saved = addresses.first(where: { $0.id == selectedAddressID }) { address = AddressDraft(saved).cleaned }
        else { address = draft.cleaned }
        fields = address.problems(market: config.market)
        if method.needsPhone, phone.filter(\.isNumber).count < config.market.phoneMinDigits { fields["phone_payment"] = "Enter the phone number that will approve the payment." }
        guard fields.isEmpty else { errorMessage = "Check the highlighted details."; return nil }
        let reference = poReference.trimmingCharacters(in: .whitespacesAndNewlines)
        return CheckoutRequest(address: address, paymentMethod: method.key, channel: cart.channel, promo: cart.promo,
                               phone: method.needsPhone ? phone.filter(\.isNumber) : nil, poReference: reference.isEmpty ? nil : String(reference.prefix(60)))
    }

    /// Nobody should pay a total they have not seen, so a changed price stops here once.
    private func priceIsUnchanged() async -> Bool {
        do {
            let fresh = try await shop.cart(channel: cart.channel, promo: cart.promo)
            let shown = quote?.totalMinor
            show(fresh)
            guard fresh.canCheckOut else {
                errorMessage = fresh.problems.first?.message ?? "Your cart is empty."
                return false
            }
            guard fresh.totalMinor == shown else {
                notice = "The total is now \(config.money.string(fresh.totalMinor, currency: fresh.currency)). Check it, then place the order."
                return false
            }
            return true
        } catch {
            errorMessage = error.userMessage
            return false
        }
    }

    private func send(_ request: CheckoutRequest) async {
        do {
            let placed = try await shop.checkout(request, idempotencyKey: idempotencyKey)
            (unanswered, outcomeUnknown) = (nil, false)
            if placed.replay { notice = "This order had already been placed, so it was not placed again." }
            await saveAddressIfWanted(request.address)
            await cart.refresh()
            result = placed
        } catch {
            if (error as? APIError)?.leavesOutcomeUnknown ?? true {
                (unanswered, outcomeUnknown) = (request, true)
                errorMessage = "We did not get an answer, so your order may or may not have been placed. Try again: it cannot be placed twice."
            } else {
                (unanswered, outcomeUnknown) = (nil, false)
                errorMessage = error.userMessage
                for (field, message) in (error as? APIError)?.serverError?.fields ?? [:] {
                    fields[field.replacingOccurrences(of: "address.", with: "")] = message
                }
                if error.apiCode == "cart_changed" || error.apiCode == "insufficient_stock",
                   let fresh = try? await shop.cart(channel: cart.channel, promo: cart.promo) { show(fresh) }
            }
        }
    }

    private func saveAddressIfWanted(_ address: AddressDraft) async {
        guard usesNewAddress, savesAddress else { return }
        // The order is already placed; failing to save the address must not look like a failed order.
        _ = try? await account.addAddress(address, isDefault: addresses.isEmpty)
    }

    private func show(_ fresh: CartQuote) {
        quote = fresh
        cart.adopt(fresh)
    }
}
