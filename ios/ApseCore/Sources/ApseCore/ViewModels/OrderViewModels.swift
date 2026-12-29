import Foundation
import Observation

@MainActor @Observable
public final class OrdersViewModel {
    public private(set) var orders: [OrderSummary] = []
    public private(set) var total = 0
    public private(set) var savedAt: Date?
    public private(set) var isLoading = false
    public private(set) var hasLoaded = false
    public private(set) var errorMessage: String?
    private let shop: ShopRepository
    public init(shop: ShopRepository) { self.shop = shop }

    public var hasMore: Bool { orders.count < total }

    public func load() async { await fetch(offset: 0) }
    public func loadMore() async { if hasMore { await fetch(offset: orders.count) } }

    private func fetch(offset: Int) async {
        guard !isLoading else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            let page = try await shop.orders(offset: offset)
            let known = offset == 0 ? [] : Set(orders.map(\.id))
            orders = (offset == 0 ? [] : orders) + page.value.items.filter { !known.contains($0.id) }
            total = page.value.items.isEmpty ? orders.count : page.value.total ?? orders.count
            (savedAt, errorMessage, hasLoaded) = (page.savedAt, nil, true)
        } catch {
            errorMessage = error.userMessage
        }
    }
}

@MainActor @Observable
public final class OrderDetailViewModel {
    public let loader: Loader<Order>
    public let actions = ActionRunner()
    public var order: Order? { loader.value }
    private let shop: ShopRepository
    private let catalogue: CatalogueRepository

    public init(orderID: String, services: Services) {
        (shop, catalogue) = (services.shop, services.catalogue)
        loader = Loader { [shop = services.shop] in try await shop.order(orderID) }
    }

    @discardableResult
    public func cancel(reason: String) async -> Bool {
        guard let order else { return false }
        return await actions.run {
            loader.replace(try await shop.cancel(orderID: order.id, reason: reason))
            actions.notice = "Your order was cancelled."
        }
    }

    @discardableResult
    public func requestReturn(_ item: Order.Item, _ draft: ReturnDraft) async -> Bool {
        let done = await actions.run {
            try await shop.requestReturn(itemID: item.id, draft)
            actions.notice = "Your return request was sent to the seller."
        }
        if done { await loader.load() }
        return done
    }

    @discardableResult
    public func review(_ item: Order.Item, rating: Int, title: String, body: String) async -> Bool {
        await actions.run {
            try await catalogue.addReview(productID: item.productId, rating: rating, title: title.isEmpty ? nil : title, body: body)
            actions.notice = "Thank you. Your review will appear once it has been checked."
        }
    }
}
