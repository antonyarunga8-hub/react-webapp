import Foundation

public struct SupportRepository: Sendable {
    let client: APIClient
    public init(client: APIClient) { self.client = client }

    public func tickets(offset: Int = 0) async throws -> [TicketSummary] {
        try await client.send(.get("tickets", query: ["offset": String(offset)]), as: Page<TicketSummary>.self).items
    }
    public func ticket(_ id: String) async throws -> Ticket { try await client.send(.get("tickets", id)) }
    public func open(_ draft: TicketDraft) async throws -> CreatedRecord { try await client.send(.post("tickets", body: draft)) }
    public func reply(to id: String, _ text: String) async throws { try await client.perform(.post("tickets", id, "messages", body: ["body": text])) }
    public func rate(_ id: String, rating: Int, comment: String?) async throws {
        struct Body: Encodable { let rating: Int; let comment: String? }
        try await client.perform(.post("tickets", id, "feedback", body: Body(rating: rating, comment: comment)))
    }
}

public struct VendorRepository: Sendable {
    let client: APIClient
    public init(client: APIClient) { self.client = client }

    public func orders(status: Status? = nil, offset: Int = 0) async throws -> Page<VendorOrder> {
        try await client.send(.get("vendor", "r", "fulfilment", query: ["status": status?.rawValue, "limit": "50", "offset": String(offset)]))
    }
    public func order(_ id: String) async throws -> VendorOrder {
        struct Answer: Decodable { let item: VendorOrder }
        return try await client.send(.get("vendor", "r", "fulfilment", id), as: Answer.self).item
    }
    public func run(_ action: FulfilmentAction, on id: String, shipment: ShipmentDraft? = nil) async throws {
        let endpoint: Endpoint = shipment.map { .post("vendor", "r", "fulfilment", id, "actions", action.rawValue, body: $0) }
            ?? .post("vendor", "r", "fulfilment", id, "actions", action.rawValue, body: [String: String]())
        try await client.perform(endpoint)
    }
}
