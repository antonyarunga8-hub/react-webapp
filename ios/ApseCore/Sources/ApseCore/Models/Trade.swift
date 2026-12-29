import Foundation

// MARK: Services and bookings

public struct Service: Codable, Hashable, Sendable, Identifiable {
    public enum Pricing: String, Codable, Sendable { case fixed, hourly, quote }
    public let id: String
    public let slug: String
    public let title: String
    public let description: String
    public let category: String?
    public let pricing: Pricing
    public let priceMinor: Int?
    public let durationMin: Int
    public let city: String?
    public let imageUrl: String?
    public let cancelWindowHours: Int
    public let ratingAvg: Double?
    public let ratingCount: Int
    public let vendorName: String

    public func priceText(_ money: MoneyFormatter) -> String {
        switch (pricing, priceMinor) {
        case (.fixed, let price?): money.string(price)
        case (.hourly, let price?): "\(money.string(price)) per hour"
        default: "Price on request"
        }
    }
}

public struct ServiceDetail: Decodable, Sendable {
    public struct Hours: Decodable, Hashable, Sendable {
        /// 0 is Sunday.
        public let weekday: Int
        public let opens: String
        public let closes: String
    }
    public let service: Service
    public let hours: [Hours]
    public let reviews: [Review]

    private enum Keys: String, CodingKey { case hours, reviews }
    public init(from decoder: Decoder) throws {
        service = try Service(from: decoder)
        let container = try decoder.container(keyedBy: Keys.self)
        hours = try container.decode([Hours].self, forKey: .hours)
        reviews = try container.decode([Review].self, forKey: .reviews)
    }
}

public struct SlotList: Decodable, Sendable {
    public struct Slot: Decodable, Hashable, Sendable, Identifiable {
        public let startsAt: Date
        public let endsAt: Date
        public var id: Date { startsAt }
    }
    /// Times belong to the provider's time zone and must be shown in it.
    public let timeZone: String
    public let items: [Slot]
    public var zone: TimeZone { TimeZone(identifier: timeZone) ?? .current }
}

public struct Booking: Decodable, Hashable, Sendable, Identifiable {
    public struct Message: Decodable, Hashable, Sendable, Identifiable {
        public let id: Int
        public let body: String
        public let at: Date
        public let fromCustomer: Bool
    }
    public let id: String
    public let number: String
    public let startsAt: Date
    public let endsAt: Date
    public let status: Status
    public let priceMinor: Int?
    public let currency: String
    public let address: String?
    public let notes: String?
    public let serviceTitle: String?
    public let serviceSlug: String?
    public let cancelWindowHours: Int?
    public let vendorName: String?
    public let messages: [Message]?
}

// MARK: Requests for quotation

public struct RFQSummary: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let number: String
    public let title: String
    public let qty: Int
    public let unit: String
    public let status: Status
    public let createdAt: Date
    public let openQuotes: Int?
}

public struct Quotation: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let number: String
    public let vendorId: String
    public let vendorName: String?
    public let revision: Int
    public let unitMinor: Int
    public let qty: Int
    public let shippingMinor: Int
    public let moq: Int?
    public let leadTimeDays: Int?
    public let shippingTerms: String?
    public let notes: String?
    public let validUntil: CalendarDay
    public let proposedBy: String
    public let status: Status

    public var totalMinor: Int { unitMinor * qty + shippingMinor }
    public var isFromBuyer: Bool { proposedBy == "buyer" }
}

public struct RFQDetail: Decodable, Sendable, Identifiable {
    public struct Message: Decodable, Hashable, Sendable, Identifiable {
        public let id: Int
        public let vendorId: String?
        public let vendorName: String?
        public let senderSide: String
        public let body: String
        public let at: Date
    }
    public struct Vendor: Decodable, Hashable, Sendable, Identifiable {
        public let id: String
        public let name: String
    }
    public struct InvoiceSummary: Decodable, Hashable, Sendable {
        public let id: String
        public let number: String
        public let status: Status
        public let totalMinor: Int
        public let dueAt: CalendarDay?
    }

    public let id: String
    public let number: String
    public let title: String
    public let description: String
    public let category: String?
    public let qty: Int
    public let unit: String
    public let currency: String
    public let targetUnitMinor: Int?
    public let neededBy: CalendarDay?
    public let sampleRequired: Bool
    public let status: Status
    public let side: String
    public let createdAt: Date
    public let quotations: [Quotation]
    public let messages: [Message]
    public let vendors: [Vendor]
    public let invoice: InvoiceSummary?

    public var isNegotiable: Bool { ["quoted", "negotiating"].contains(status.rawValue) }
    public var canWithdraw: Bool { ["open", "quoted", "negotiating"].contains(status.rawValue) && side == "buyer" }
    public var canConfirmDelivery: Bool { status == "delivered" && side == "buyer" }

    public func canAccept(_ quote: Quotation, today: CalendarDay) -> Bool {
        side == "buyer" && isNegotiable && !quote.isFromBuyer && quote.status == "submitted" && quote.validUntil >= today
    }
    /// A buyer can answer any seller that has quoted, using the latest revision as the starting point.
    public func canCounter(_ quote: Quotation) -> Bool {
        side == "buyer" && isNegotiable && quote.status == "submitted"
    }
}

public struct RFQDraft: Encodable, Hashable, Sendable {
    public struct Contact: Encodable, Hashable, Sendable {
        public var name: String
        public var phone: String
        public var company: String?
        public init(name: String = "", phone: String = "", company: String? = nil) { (self.name, self.phone, self.company) = (name, phone, company) }
    }
    public var title = ""
    public var description = ""
    public var category: String?
    public var qty = 1
    public var unit = "units"
    public var targetUnitMinor: Int?
    public var neededBy: CalendarDay?
    public var city: String?
    public var postalCode: String?
    public var sampleRequired = false
    public var qualityRequirements: String?
    public var contact = Contact()
    public init() {}
}

public struct CounterOffer: Encodable, Hashable, Sendable {
    public var vendorId: String
    public var unitMinor: Int
    public var qty: Int
    public var shippingMinor: Int
    public var notes: String?
    public var validUntil: CalendarDay
    public init(vendorId: String, unitMinor: Int, qty: Int, shippingMinor: Int, notes: String? = nil, validUntil: CalendarDay) {
        (self.vendorId, self.unitMinor, self.qty) = (vendorId, unitMinor, qty)
        (self.shippingMinor, self.notes, self.validUntil) = (shippingMinor, notes, validUntil)
    }
}

public struct AcceptedOffer: Decodable, Sendable {
    public let invoiceId: String
    public let number: String
    public let totalMinor: Int
}
