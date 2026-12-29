import Foundation
import Observation

/// One basket for the whole app: kept on the device for guests, on the server for signed-in customers.
/// Prices, shipping and problems always come from the server.
@MainActor @Observable
public final class CartModel {
    public private(set) var quote: CartQuote?
    public private(set) var isWorking = false
    public private(set) var errorMessage: String?
    public private(set) var promoError: String?
    public private(set) var promo: String?
    public private(set) var guestItems: [CartItem]
    public private(set) var channel: Channel = .retail

    private let shop: ShopRepository
    private let store: GuestCartStore
    private let isSignedIn: @MainActor () -> Bool
    private var generation = 0

    public init(shop: ShopRepository, store: GuestCartStore, isSignedIn: @escaping @MainActor () -> Bool) {
        (self.shop, self.store, self.isSignedIn) = (shop, store, isSignedIn)
        guestItems = store.load()
    }

    /// Total units, for the tab badge.
    public var count: Int {
        isSignedIn() ? quote?.itemCount ?? 0 : guestItems.reduce(0) { $0 + $1.qty }
    }

    public func quantity(of variantID: String) -> Int {
        if !isSignedIn() { return guestItems.first { $0.variantId == variantID }?.qty ?? 0 }
        return quote?.lines.first { $0.variantId == variantID }?.qty ?? 0
    }

    // MARK: Reading

    public func refresh() async {
        // Items a guest collected may still be waiting if an earlier merge failed.
        if isSignedIn(), !guestItems.isEmpty { await mergeGuestItems() }
        generation += 1
        let current = generation
        if !isSignedIn(), guestItems.isEmpty { // Nothing to price, so no request (and no offline error) is needed.
            (quote, errorMessage, isWorking) = (nil, nil, false)
            return
        }
        isWorking = true
        defer { if current == generation { isWorking = false } }
        do {
            let fresh = try await fetchQuote()
            guard current == generation else { return }
            (quote, errorMessage) = (fresh, nil)
        } catch {
            guard current == generation else { return }
            errorMessage = error.userMessage ?? errorMessage
        }
    }

    private func fetchQuote() async throws -> CartQuote {
        do {
            let fresh = try await price(promo: promo)
            if promo != nil { promoError = nil }
            return fresh
        } catch let error as APIError where promo != nil && error.code?.hasPrefix("promo_") == true {
            // A code that does not apply must not hide the basket.
            (promo, promoError) = (nil, error.message)
            return try await price(promo: nil)
        }
    }

    private func price(promo: String?) async throws -> CartQuote {
        isSignedIn() ? try await shop.cart(channel: channel, promo: promo)
            : try await shop.quote(guestItems, channel: channel, promo: promo)
    }

    // MARK: Changing

    @discardableResult
    public func add(_ variantID: String, quantity: Int = 1) async -> Bool {
        if isSignedIn(), quote == nil {
            await refresh()
            guard quote != nil else { return false } // Without it, the existing quantity would be overwritten.
        }
        return await setQuantity(of: variantID, to: self.quantity(of: variantID) + quantity)
    }

    @discardableResult
    public func setQuantity(of variantID: String, to quantity: Int) async -> Bool {
        errorMessage = nil
        do {
            if isSignedIn() { try await shop.setQuantity(variantID: variantID, to: max(0, quantity)) }
            else { try setGuestQuantity(of: variantID, to: quantity) }
        } catch {
            errorMessage = error.userMessage
            return false
        }
        await refresh()
        return true
    }

    @discardableResult
    public func remove(_ variantID: String) async -> Bool { await setQuantity(of: variantID, to: 0) }

    private func setGuestQuantity(of variantID: String, to quantity: Int) throws {
        var items = guestItems
        if let index = items.firstIndex(where: { $0.variantId == variantID }) {
            if quantity > 0 { items[index].qty = quantity } else { items.remove(at: index) }
        } else if quantity > 0 {
            guard items.count < GuestCartStore.maxLines else { throw CartProblem.full }
            items.append(CartItem(variantId: variantID, qty: quantity))
        }
        try store.save(items)
        guestItems = items
    }

    public func applyPromo(_ code: String) async {
        let trimmed = code.trimmingCharacters(in: .whitespacesAndNewlines)
        promo = trimmed.isEmpty ? nil : String(trimmed.prefix(40))
        promoError = nil
        await refresh()
    }

    public func use(_ newChannel: Channel) async {
        guard newChannel != channel else { return }
        channel = newChannel
        await refresh()
    }

    /// Used by checkout, which has just asked the server for a fresh price.
    func adopt(_ fresh: CartQuote) {
        generation += 1
        (quote, isWorking) = (fresh, false)
    }

    // MARK: Session changes

    func mergeGuestItems() async {
        guard !guestItems.isEmpty else { return }
        let items = guestItems
        do {
            try await shop.merge(items)
            // Anything added while the request was running stays for the next merge.
            guestItems = guestItems.filter { !items.contains($0) }
            try? store.save(guestItems)
        } catch {
            // Nothing is lost: the items stay on the device and are merged on the next refresh.
        }
    }

    func reset() {
        generation += 1
        (quote, promo, promoError, errorMessage, channel, isWorking) = (nil, nil, nil, nil, .retail, false)
    }
}

enum CartProblem: LocalizedError {
    case full
    var errorDescription: String? { "Your cart can hold \(GuestCartStore.maxLines) different items. Remove one to add another." }
}
