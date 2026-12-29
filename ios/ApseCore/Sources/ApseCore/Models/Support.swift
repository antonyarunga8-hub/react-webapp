import Foundation

public struct TicketSummary: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let number: String
    public let subject: String
    public let category: String
    public let status: Status
    public let updatedAt: Date
}

public struct Ticket: Decodable, Sendable, Identifiable {
    public struct Message: Decodable, Hashable, Sendable, Identifiable {
        public let id: String
        public let fromStaff: Bool
        public let body: String
        public let at: Date
    }
    public let id: String
    public let number: String
    public let subject: String
    public let category: String
    public let status: Status
    /// The rating already given, from 1 to 5.
    public let csat: Int?
    public let messages: [Message]

    public var canReply: Bool { status != "closed" }
    public var canRate: Bool { csat == nil && ["resolved", "closed"].contains(status.rawValue) }
}

public struct TicketDraft: Encodable, Hashable, Sendable {
    public enum Category: String, Codable, CaseIterable, Sendable, Identifiable {
        case general, order, payment, `return`, account, seller, service
        public var id: String { rawValue }
        public var label: String { rawValue.prefix(1).uppercased() + rawValue.dropFirst() }
    }
    public var subject: String
    public var body: String
    public var category: Category
    public var orderId: String?
    public init(subject: String = "", body: String = "", category: Category = .general, orderId: String? = nil) {
        (self.subject, self.body, self.category, self.orderId) = (subject, body, category, orderId)
    }
}

/// What the server returns after creating a record; the detail is fetched separately.
public struct CreatedRecord: Decodable, Sendable {
    public let id: String
    public let number: String?
}
