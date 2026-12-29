import Foundation

/// `GET /config`: every market rule the app needs. The app has no defaults of its own.
public struct AppConfig: Decodable, Sendable, Equatable {
    public struct Market: Decodable, Sendable, Equatable {
        public let currency: String
        public let locale: String
        public let country: String
        public let postalCodePattern: String?
        public let phoneMinDigits: Int
    }
    public struct Tax: Decodable, Sendable, Equatable {
        public let label: String
        public let inclusive: Bool
        /// Null until the business has confirmed a rate.
        public let defaultBps: Int?
    }
    public struct Shipping: Decodable, Sendable, Equatable {
        public let ratePerKgMinor: Int
        public let minimumMinor: Int
        public let freeAboveMinor: Int?
    }
    public struct Returns: Decodable, Sendable, Equatable { public let windowDays: Int }
    public struct Checkout: Decodable, Sendable, Equatable {
        public let holdMinutes: Int
        public let codEnabled: Bool
        public let codMaxMinor: Int?
    }
    public struct Contact: Decodable, Sendable, Equatable {
        public let email: String
        public let phone: String
        public let address: String
    }

    public let market: Market
    public let tax: Tax
    public let shipping: Shipping
    public let returns: Returns
    public let checkout: Checkout
    public let contact: Contact
    public let paymentMethods: [PaymentMethod]

    public var money: MoneyFormatter { MoneyFormatter(market: market) }

    /// Methods that can pay `total`. The server checks again.
    public func methods(forTotal total: Int) -> [PaymentMethod] {
        paymentMethods.filter { !$0.isCashOnDelivery || checkout.codMaxMinor.map { total <= $0 } ?? true }
    }
    /// Invoices and held orders can only be paid online.
    public var onlineMethods: [PaymentMethod] { paymentMethods.filter { !$0.isCashOnDelivery } }
}

public struct PaymentMethod: Decodable, Hashable, Sendable, Identifiable {
    public let key: String
    public let label: String
    /// `offline`, `redirect` (hosted page) or `phone` (approved on the customer's phone).
    public let mode: String
    public init(key: String, label: String, mode: String) { (self.key, self.label, self.mode) = (key, label, mode) }

    public var id: String { key }
    public var isCashOnDelivery: Bool { key == "cod" }
    public var needsPhone: Bool { mode == "phone" }
}
