import Foundation
import Observation

/// Takes one order or invoice through an online payment.
@MainActor @Observable
public final class PaymentModel: Identifiable {
    public enum State: Equatable, Sendable {
        /// Waiting for the customer to pick a method.
        case choosing
        case starting
        /// Show the provider's own page. The app never sees card details.
        case providerPage(URL)
        case checking
        case stillPending
        case succeeded
        case failed(String)
        /// We could not find out. The payment may have gone through.
        case unknown(String)
    }

    public private(set) var state: State
    public private(set) var payment: Payment?
    public private(set) var paymentID: String?
    public private(set) var subject: PaymentSubject?
    public var errorMessage: String?

    private let payments: PaymentRepository
    private let poller: PaymentPoller
    private var isPolling = false

    /// Starts from an order or invoice that still has to be paid.
    public init(subject: PaymentSubject, payments: PaymentRepository, poller: PaymentPoller? = nil) {
        (self.subject, self.payments, state) = (subject, payments, .choosing)
        self.poller = poller ?? PaymentPoller(status: { try await payments.status($0) })
    }

    /// Follows a payment that already exists, for example from a return link. Call `check()` next.
    public init(paymentID: String, payments: PaymentRepository, poller: PaymentPoller? = nil) {
        (self.paymentID, self.payments, state) = (paymentID, payments, .checking)
        self.poller = poller ?? PaymentPoller(status: { try await payments.status($0) })
    }

    /// True while leaving the screen could hide an answer that is on its way.
    public var isBusy: Bool { state == .starting || state == .checking }
    /// A new attempt is only offered once the server says the last one is over.
    public var canChooseMethod: Bool {
        guard subject != nil else { return false }
        switch state {
        case .choosing, .failed: return true
        default: return false
        }
    }

    public func pay(with method: PaymentMethod, phone: String? = nil) async {
        guard let subject, canChooseMethod else { return }
        let previous = state
        (state, errorMessage) = (.starting, nil)
        do {
            let started = try await payments.start(subject, provider: method.key, phone: method.needsPhone ? phone : nil)
            payment = started
            await follow(id: started.id, redirect: started.redirectUrl)
        } catch {
            (state, errorMessage) = (previous, error.userMessage)
        }
    }

    /// Continues with a payment that checkout has already started.
    public func follow(_ started: CheckoutResult.StartedPayment) async { await follow(id: started.id, redirect: started.redirectUrl) }

    private func follow(id: String, redirect: String?) async {
        paymentID = id
        if let redirect {
            guard let url = URL(string: redirect), let scheme = url.scheme?.lowercased(), ["https", "http"].contains(scheme) else {
                state = .unknown("The payment page address was not valid.")
                return
            }
            state = .providerPage(url)
        } else {
            await check() // Approved on the customer's phone, so there is no page to open.
        }
    }

    /// Call whenever the provider's page closes, however it closed.
    public func providerPageClosed() async { await check() }

    public func check() async {
        guard let paymentID, !isPolling else { return }
        isPolling = true
        defer { isPolling = false }
        (state, errorMessage) = (.checking, nil)
        do {
            switch try await poller.settle(paymentID) {
            case .succeeded(let payment): update(payment, .succeeded)
            case .failed(let payment): update(payment, .failed(payment.failureReason ?? Self.reason(for: payment)))
            case .stillPending(let payment): update(payment, .stillPending)
            case .unreachable(let message): state = .unknown(message)
            }
        } catch {
            state = error is CancellationError ? .stillPending : .unknown(error.userMessage ?? "")
        }
    }

    /// The provider's page can be opened again while the payment is still open.
    public func reopenProviderPage() {
        guard state == .stillPending, let url = payment?.redirectUrl.flatMap(URL.init(string:)) else { return }
        state = .providerPage(url)
    }

    private func update(_ payment: Payment, _ state: State) {
        (self.payment, self.state) = (payment, state)
        if subject == nil { subject = payment.orderId.map(PaymentSubject.order) ?? payment.invoiceId.map(PaymentSubject.invoice) }
    }

    private static func reason(for payment: Payment) -> String {
        payment.status == "cancelled" ? "This payment was cancelled." : "The payment did not go through."
    }
}
