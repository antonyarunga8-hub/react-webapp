import Foundation

public struct CartItem: Codable, Hashable, Sendable {
    public let variantId: String
    public var qty: Int
    public init(variantId: String, qty: Int) { (self.variantId, self.qty) = (variantId, qty) }
}

/// A basket priced by the server. The app never works out prices, shipping or tax itself.
public struct CartQuote: Decodable, Sendable, Equatable {
    public struct Line: Decodable, Hashable, Sendable, Identifiable {
        public let variantId: String
        public let productId: String
        public let name: String
        public let variant: String?
        public let slug: String
        public let emoji: String?
        public let imageUrl: String?
        public let available: Int
        public let qty: Int
        public let unitMinor: Int
        public let lineMinor: Int
        public let discountMinor: Int
        public var id: String { variantId }
    }
    public struct Group: Decodable, Hashable, Sendable, Identifiable {
        public let vendorId: String
        public let vendorName: String
        public let vendorCity: String?
        public let lines: [Line]
        public let subtotalMinor: Int
        public let shippingMinor: Int
        public let totalMinor: Int
        public var id: String { vendorId }
    }
    public struct Problem: Decodable, Hashable, Sendable, Identifiable {
        public let variantId: String
        public let code: String
        public let message: String
        public let available: Int?
        public let moq: Int?
        public var id: String { variantId + code }
    }
    public struct Promotion: Decodable, Hashable, Sendable {
        public let code: String
        public let name: String
    }

    public let currency: String
    public let taxLabel: String?
    /// False until the business has set a tax rate; the app then shows no tax line rather than a zero.
    public let taxRateConfigured: Bool?
    public let problems: [Problem]
    public let groups: [Group]
    public let promotion: Promotion?
    public let subtotalMinor: Int
    public let discountMinor: Int
    public let shippingMinor: Int
    public let taxMinor: Int
    public let totalMinor: Int

    public var lines: [Line] { groups.flatMap(\.lines) }
    public var isEmpty: Bool { groups.isEmpty && problems.isEmpty }
    public var itemCount: Int { lines.reduce(0) { $0 + $1.qty } }
    public var canCheckOut: Bool { !groups.isEmpty && problems.isEmpty }
}
