import Foundation

public struct OrderSummary: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let number: String
    public let status: Status
    public let paymentStatus: Status
    public let paymentMethod: String
    public let channel: Channel
    public let currency: String
    public let totalMinor: Int
    public let createdAt: Date
    public let itemCount: Int?
    public let vendorCount: Int
}

public struct Order: Decodable, Sendable, Identifiable {
    public struct Item: Decodable, Hashable, Sendable, Identifiable {
        public let id: String
        public let productId: String
        public let name: String
        public let sku: String
        public let imageUrl: String?
        public let qty: Int
        public let returnedQty: Int
        public let unitMinor: Int
        public let lineMinor: Int
        public let discountMinor: Int
    }
    public struct TrackingEvent: Decodable, Hashable, Sendable {
        public let at: Date
        public let status: Status
        public let note: String?
        public let location: String?
    }
    public struct Shipment: Decodable, Hashable, Sendable, Identifiable {
        public let id: String
        public let carrier: String
        public let trackingNumber: String?
        public let trackingUrl: String?
        public let status: Status
        private let events: [TrackingEvent]?
        public var history: [TrackingEvent] { events ?? [] }
        /// Carrier links are typed in by sellers, so only https pages are opened.
        public var trackingPage: URL? {
            guard let url = trackingUrl.flatMap(URL.init(string:)), url.scheme?.lowercased() == "https" else { return nil }
            return url
        }
    }
    /// One seller's part of the order.
    public struct Parcel: Decodable, Hashable, Sendable, Identifiable {
        public let id: String
        public let number: String
        public let status: Status
        public let totalMinor: Int
        public let shippingMinor: Int
        public let deliveredAt: Date?
        public let vendorName: String
        private let items: [Item]?
        public let shipments: [Shipment]
        public var lines: [Item] { items ?? [] }
    }
    public struct ReturnRequest: Decodable, Hashable, Sendable, Identifiable {
        public let id: String
        public let number: String
        public let orderItemId: String
        public let qty: Int
        public let reason: ReturnReason
        public let resolution: String
        public let status: Status
        public let note: String?
        public let createdAt: Date
    }
    public struct Refund: Decodable, Hashable, Sendable, Identifiable {
        public let number: String
        public let amountMinor: Int
        public let status: Status
        public let reason: String
        public let createdAt: Date
        public var id: String { number }
    }

    public let id: String
    public let number: String
    public let currency: String
    public let status: Status
    public let paymentMethod: String
    public let paymentStatus: Status
    public let address: Address
    public let subtotalMinor: Int
    public let discountMinor: Int
    public let shippingMinor: Int
    public let taxMinor: Int
    public let totalMinor: Int
    public let holdExpiresAt: Date?
    public let cancelledReason: String?
    public let createdAt: Date
    public let vendorOrders: [Parcel]
    public let returns: [ReturnRequest]
    public let refunds: [Refund]

    public var canCancel: Bool {
        !["cancelled", "delivered"].contains(status.rawValue)
            && !vendorOrders.contains { ["shipped", "delivered"].contains($0.status.rawValue) }
    }

    public func canPay(at now: Date = Date()) -> Bool {
        status == "pending_payment" && holdExpiresAt.map { $0 > now } ?? true
    }

    /// How many of an item can still be sent back. The server has the final say.
    public func returnableQuantity(of item: Item, windowDays: Int, at now: Date = Date()) -> Int {
        guard let parcel = vendorOrders.first(where: { $0.lines.contains(item) }), parcel.status == "delivered",
              let delivered = parcel.deliveredAt, now.timeIntervalSince(delivered) <= Double(windowDays) * 86_400 else { return 0 }
        let open = returns.filter { $0.orderItemId == item.id && ["requested", "approved"].contains($0.status.rawValue) }
        return max(0, item.qty - item.returnedQty - open.reduce(0) { $0 + $1.qty })
    }
}

public enum ReturnReason: String, Codable, CaseIterable, Sendable, Identifiable {
    case damaged
    case wrongItem = "wrong_item"
    case notAsDescribed = "not_as_described"
    case changedMind = "changed_mind"
    case other
    public var id: String { rawValue }

    public init(from decoder: Decoder) throws {
        self = ReturnReason(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .other
    }
    public var label: String {
        switch self {
        case .damaged: "Arrived damaged"
        case .wrongItem: "Wrong item"
        case .notAsDescribed: "Not as described"
        case .changedMind: "Changed my mind"
        case .other: "Something else"
        }
    }
}

public struct ReturnDraft: Encodable, Hashable, Sendable {
    public enum Resolution: String, Codable, CaseIterable, Sendable { case refund, exchange }
    public var qty: Int
    public var reason: ReturnReason
    public var detail: String?
    public var resolution: Resolution
    public init(qty: Int = 1, reason: ReturnReason = .damaged, detail: String? = nil, resolution: Resolution = .refund) {
        (self.qty, self.reason, self.detail, self.resolution) = (qty, reason, detail, resolution)
    }
}
