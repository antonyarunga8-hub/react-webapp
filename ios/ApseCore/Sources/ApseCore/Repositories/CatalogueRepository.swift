import Foundation

public struct CatalogueRepository: Sendable {
    let reader: CachedReader
    public init(reader: CachedReader) { self.reader = reader }

    public static let pageSize = 24
    private static let idsPerRequest = 50

    public func config() async throws -> Fetched<AppConfig> { try await reader.get(.get("config")) }

    public func products(_ query: ProductQuery, channel: Channel = .retail, offset: Int = 0, limit: Int = pageSize) async throws -> Fetched<ProductPage> {
        try await reader.get(.get("products", query: query.parameters(channel: channel, limit: limit, offset: offset)))
    }

    /// Products by id, in the order asked for. Products that are no longer sold are left out.
    public func products(ids: [String]) async throws -> Fetched<[ProductCard]> {
        var found: [String: ProductCard] = [:]
        var savedAt: Date?
        for start in stride(from: 0, to: ids.count, by: Self.idsPerRequest) {
            let chunk = ids[start..<min(start + Self.idsPerRequest, ids.count)]
            let page: Fetched<ProductPage> = try await reader.get(.get("products", query: ["ids": chunk.joined(separator: ","), "limit": "100"]))
            for product in page.value.items { found[product.id] = product }
            savedAt = savedAt ?? page.savedAt
        }
        return Fetched(ids.compactMap { found[$0] }, savedAt: savedAt)
    }

    public func product(_ slugOrID: String) async throws -> Fetched<ProductDetail> { try await reader.get(.get("products", slugOrID)) }

    public func categories() async throws -> Fetched<[Category]> {
        try await reader.get(.get("categories"), as: Page<Category>.self).map(\.items)
    }

    public func content(type: String) async throws -> Fetched<[ContentItem]> {
        try await reader.get(.get("content", query: ["type": type]), as: Page<ContentItem>.self).map(\.items)
    }

    public func suggestions(_ text: String) async throws -> Suggestions {
        try await reader.client.send(.get("search", "suggestions", query: ["q": String(text.prefix(60))]))
    }

    public func addReview(productID: String, rating: Int, title: String?, body: String) async throws {
        try await reader.client.perform(.post("products", productID, "reviews", body: ReviewDraft(rating: rating, title: title, body: body)))
    }
}

struct ReviewDraft: Encodable, Sendable {
    let rating: Int
    let title: String?
    let body: String
}
