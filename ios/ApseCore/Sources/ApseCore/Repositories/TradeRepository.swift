import Foundation

/// Services, bookings and requests for quotation.
public struct TradeRepository: Sendable {
    let reader: CachedReader
    private var client: APIClient { reader.client }
    public init(reader: CachedReader) { self.reader = reader }

    // MARK: Services

    public func services(text: String = "", offset: Int = 0) async throws -> Fetched<Page<Service>> {
        try await reader.get(.get("services", query: ["q": text.isEmpty ? nil : String(text.prefix(100)), "offset": String(offset)]))
    }
    public func service(_ slug: String) async throws -> Fetched<ServiceDetail> { try await reader.get(.get("services", slug)) }
    /// Free times change by the minute, so they are never read from the cache.
    public func slots(service slug: String, on day: CalendarDay) async throws -> SlotList {
        try await client.send(.get("services", slug, "slots", query: ["date": day.description]))
    }
    public func book(service slug: String, slot: SlotList.Slot, address: String?, notes: String?) async throws -> Booking {
        struct Body: Encodable { let startsAt: Date; let address: String?; let notes: String? }
        return try await client.send(.post("services", slug, "book", body: Body(startsAt: slot.startsAt, address: address, notes: notes)))
    }

    // MARK: Bookings

    public func bookings(offset: Int = 0) async throws -> Fetched<[Booking]> {
        try await reader.get(.get("bookings", query: ["offset": String(offset)]), as: Page<Booking>.self).map(\.items)
    }
    public func booking(_ id: String) async throws -> Booking { try await client.send(.get("bookings", id)) }
    public func cancelBooking(_ id: String) async throws { try await client.perform(.post("bookings", id, "cancel")) }
    public func messageBooking(_ id: String, _ text: String) async throws {
        try await client.perform(.post("bookings", id, "messages", body: ["body": text]))
    }
    public func reviewBooking(_ id: String, rating: Int, title: String?, body: String) async throws {
        try await client.perform(.post("bookings", id, "review", body: ReviewDraft(rating: rating, title: title, body: body)))
    }

    // MARK: Requests for quotation

    public func requests(offset: Int = 0) async throws -> Fetched<[RFQSummary]> {
        try await reader.get(.get("rfqs", query: ["offset": String(offset)]), as: Page<RFQSummary>.self).map(\.items)
    }
    public func request(_ idOrNumber: String) async throws -> Fetched<RFQDetail> { try await reader.get(.get("rfqs", idOrNumber)) }
    public func createRequest(_ draft: RFQDraft) async throws -> CreatedRecord { try await client.send(.post("rfqs", body: draft)) }
    public func message(request id: String, vendorID: String, _ text: String) async throws {
        try await client.perform(.post("rfqs", id, "messages", body: ["body": text, "vendor_id": vendorID]))
    }
    public func counter(request id: String, _ offer: CounterOffer) async throws {
        try await client.perform(.post("rfqs", id, "quotations", body: offer))
    }
    public func accept(quotation id: String) async throws -> AcceptedOffer { try await client.send(.post("quotations", id, "accept")) }
    public func confirmDelivery(request id: String) async throws { try await client.perform(.post("rfqs", id, "confirm-delivery")) }
    public func withdraw(request id: String) async throws { try await client.perform(.post("rfqs", id, "cancel")) }
}
