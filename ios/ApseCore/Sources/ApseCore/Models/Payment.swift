import Foundation

public struct Payment: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let orderId: String?
    public let invoiceId: String?
    public let provider: String
    public let status: Status
    public let amountMinor: Int
    public let currency: String
    public let redirectUrl: String?
    public let failureReason: String?
}

public struct CheckoutRequest: Encodable, Hashable, Sendable {
    public var address: AddressDraft
    public var paymentMethod: String
    public var channel: Channel
    public var promo: String?
    /// Only for methods approved on the customer's phone.
    public var phone: String?
    public var poReference: String?
    public let client = "ios"

    public init(address: AddressDraft, paymentMethod: String, channel: Channel, promo: String? = nil, phone: String? = nil, poReference: String? = nil) {
        (self.address, self.paymentMethod, self.channel) = (address, paymentMethod, channel)
        (self.promo, self.phone, self.poReference) = (promo, phone, poReference)
    }
}

public struct CheckoutResult: Decodable, Sendable {
    public struct StartedPayment: Decodable, Hashable, Sendable {
        public let id: String
        public let redirectUrl: String?
        public let status: Status
    }
    public let order: Order
    /// Nil for cash on delivery, or when the provider could not start the payment.
    public let payment: StartedPayment?
    public let paymentError: String?
    /// True when the server had already placed this order and returned it again.
    public let replay: Bool
}

public struct Invoice: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let number: String
    public let kind: String
    public let status: Status
    public let currency: String
    public let totalMinor: Int
    public let issuedAt: Date
    public let dueAt: CalendarDay?
    public let orderId: String?
    public let rfqId: String?

    /// Order invoices are settled through the order itself.
    public var isPayable: Bool { status == "issued" && kind != "customer" }
}
