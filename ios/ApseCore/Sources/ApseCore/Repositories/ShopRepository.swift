import Foundation

/// Cart, wishlist, checkout and orders.
public struct ShopRepository: Sendable {
    let reader: CachedReader
    private var client: APIClient { reader.client }
    public init(reader: CachedReader) { self.reader = reader }

    // MARK: Cart

    public func cart(channel: Channel, promo: String?) async throws -> CartQuote {
        try await client.send(.get("cart", query: ["channel": channel.rawValue, "promo": promo]))
    }

    public func quote(_ items: [CartItem], channel: Channel, promo: String?) async throws -> CartQuote {
        struct Body: Encodable { let items: [CartItem]; let channel: Channel; let promo: String? }
        return try await client.send(.post("cart", "quote", body: Body(items: items, channel: channel, promo: promo)))
    }

    /// Zero removes the line.
    public func setQuantity(variantID: String, to quantity: Int) async throws {
        try await client.perform(.put("cart", "items", variantID, body: ["qty": quantity]))
    }

    /// Safe to repeat: the server keeps the larger quantity.
    public func merge(_ items: [CartItem]) async throws {
        try await client.perform(.post("cart", "merge", body: ["items": items]))
    }

    // MARK: Wishlist

    public func wishlist() async throws -> [String] {
        struct Saved: Decodable { let productIds: [String] }
        return try await client.send(.get("wishlist"), as: Saved.self).productIds
    }
    public func save(productID: String) async throws { try await client.perform(.put("wishlist", productID)) }
    public func unsave(productID: String) async throws { try await client.perform(.delete("wishlist", productID)) }

    // MARK: Checkout and orders

    public func checkout(_ request: CheckoutRequest, idempotencyKey: String) async throws -> CheckoutResult {
        try await client.send(.post("checkout", body: request).header("Idempotency-Key", idempotencyKey))
    }

    public func orders(offset: Int = 0) async throws -> Fetched<Page<OrderSummary>> {
        try await reader.get(.get("orders", query: ["offset": String(offset)]))
    }
    public func order(_ idOrNumber: String) async throws -> Fetched<Order> { try await reader.get(.get("orders", idOrNumber)) }

    public func cancel(orderID: String, reason: String) async throws -> Order {
        try await client.send(.post("orders", orderID, "cancel", body: ["reason": reason]))
    }
    public func requestReturn(itemID: String, _ draft: ReturnDraft) async throws {
        try await client.perform(.post("orders", "items", itemID, "return", body: draft))
    }
}
