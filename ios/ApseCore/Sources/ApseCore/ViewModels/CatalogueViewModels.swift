import Foundation
import Observation

@MainActor @Observable
public final class HomeViewModel {
    public private(set) var featured: [ProductCard] = []
    public private(set) var newest: [ProductCard] = []
    public private(set) var categories: [Category] = []
    public private(set) var banners: [ContentItem] = []
    public private(set) var announcements: [ContentItem] = []
    public private(set) var savedAt: Date?
    public private(set) var isLoading = false
    public private(set) var hasLoaded = false
    public private(set) var errorMessage: String?

    private let catalogue: CatalogueRepository
    private var generation = 0
    public init(catalogue: CatalogueRepository) { self.catalogue = catalogue }

    /// The server answered and there is nothing for sale.
    public var isEmpty: Bool { hasLoaded && featured.isEmpty && newest.isEmpty && categories.isEmpty }

    public func load(channel: Channel) async {
        generation += 1
        let current = generation
        isLoading = true
        defer { if current == generation { isLoading = false } }
        async let featured = catalogue.products(ProductQuery(featuredOnly: true), channel: channel, limit: 12)
        async let newest = catalogue.products(ProductQuery(sort: .newest), channel: channel, limit: 12)
        async let categories = catalogue.categories()
        // Banners are decoration: the shop still works when they cannot be loaded.
        async let content = try? catalogue.content(type: "banner,announcement")
        do {
            let (f, n, c, extra) = (try await featured, try await newest, try await categories, await content)
            guard current == generation else { return }
            (self.featured, self.newest) = (f.value.items, n.value.items)
            self.categories = c.value.filter { $0.products > 0 }
            banners = extra?.value.filter { $0.type == "banner" } ?? []
            announcements = extra?.value.filter { $0.type == "announcement" } ?? []
            savedAt = [f.savedAt, n.savedAt, c.savedAt].compactMap { $0 }.min()
            (errorMessage, hasLoaded) = (nil, true)
        } catch {
            if current == generation { errorMessage = error.userMessage }
        }
    }
}

@MainActor @Observable
public final class ProductListViewModel {
    public var query: ProductQuery
    public private(set) var items: [ProductCard] = []
    public private(set) var total = 0
    public private(set) var facets: ProductPage.Facets?
    public private(set) var savedAt: Date?
    public private(set) var isLoading = false
    public private(set) var isLoadingMore = false
    public private(set) var hasLoaded = false
    public private(set) var errorMessage: String?

    private let catalogue: CatalogueRepository
    private var loadedQuery: ProductQuery
    private var loadedChannel = Channel.retail
    private var generation = 0

    public init(catalogue: CatalogueRepository, query: ProductQuery) {
        (self.catalogue, self.query, loadedQuery) = (catalogue, query, query)
    }

    public var hasMore: Bool { items.count < total }

    /// Loads the first page for `query`. A slower answer to an older search is ignored.
    public func load(channel: Channel) async {
        generation += 1
        let current = generation, query = query
        (isLoading, isLoadingMore) = (true, false)
        defer { if current == generation { isLoading = false } }
        do {
            let page = try await catalogue.products(query, channel: channel)
            guard current == generation else { return }
            (items, total, facets, savedAt) = (page.value.items, page.value.total, page.value.facets, page.savedAt)
            (loadedQuery, loadedChannel, errorMessage, hasLoaded) = (query, channel, nil, true)
        } catch {
            if current == generation { errorMessage = error.userMessage }
        }
    }

    public func loadMore() async {
        guard hasMore, !isLoading, !isLoadingMore else { return }
        let current = generation
        isLoadingMore = true
        defer { if current == generation { isLoadingMore = false } }
        do {
            let page = try await catalogue.products(loadedQuery, channel: loadedChannel, offset: items.count)
            guard current == generation else { return }
            let known = Set(items.map(\.id))
            items += page.value.items.filter { !known.contains($0.id) }
            // An empty page means the list shrank; stop asking.
            total = page.value.items.isEmpty ? items.count : page.value.total
            errorMessage = nil
        } catch {
            if current == generation { errorMessage = error.userMessage }
        }
    }
}

@MainActor @Observable
public final class SearchSuggestionsModel {
    public private(set) var suggestions: Suggestions?
    private let catalogue: CatalogueRepository
    private let pause: @Sendable () async throws -> Void

    public init(catalogue: CatalogueRepository, pause: @escaping @Sendable () async throws -> Void = { try await Task.sleep(for: .milliseconds(250)) }) {
        (self.catalogue, self.pause) = (catalogue, pause)
    }

    /// Run from a task tied to the search text, so typing cancels the previous lookup.
    public func update(for text: String) async {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count >= 2 else { suggestions = nil; return }
        do {
            try await pause()
            let found = try await catalogue.suggestions(trimmed)
            try Task.checkCancellation()
            suggestions = found
        } catch is CancellationError {
        } catch {
            suggestions = nil // Suggestions are a shortcut; searching still works without them.
        }
    }
}

@MainActor @Observable
public final class ProductDetailViewModel {
    public let loader: Loader<ProductDetail>
    public private(set) var selectedVariantID: String?
    public private(set) var quantity = 1
    public var product: ProductDetail? { loader.value }

    public init(slug: String, catalogue: CatalogueRepository) {
        loader = Loader { try await catalogue.product(slug) }
    }

    public func load(channel: Channel) async {
        await loader.load()
        guard let product else { return }
        if selectedVariantID == nil || variant == nil {
            let first = product.variants.first { $0.available > 0 } ?? product.variants.first
            selectedVariantID = first?.id
        }
        setQuantity(quantity, channel: channel)
    }

    public var variant: ProductVariant? { product?.variants.first { $0.id == selectedVariantID } }
    public var offer: WholesaleOffer? { product?.wholesale?.first { $0.variantId == selectedVariantID } }

    public func select(_ variantID: String, channel: Channel) {
        selectedVariantID = variantID
        setQuantity(minimum(channel), channel: channel)
    }

    public func minimum(_ channel: Channel) -> Int { channel == .wholesale ? offer?.moq ?? 1 : 1 }

    public func setQuantity(_ value: Int, channel: Channel) {
        let low = minimum(channel)
        quantity = max(low, min(value, max(variant?.available ?? low, low)))
    }

    /// Unit price for display. The cart is priced again by the server.
    public func unitPrice(_ channel: Channel) -> Int? {
        channel == .wholesale ? offer?.unitPrice(quantity: quantity) : variant?.priceMinor
    }

    /// Why the item cannot be added, or nil when it can.
    public func blockedReason(_ channel: Channel) -> String? {
        guard let product, let variant else { return "This product cannot be bought at the moment." }
        if channel == .retail, !product.retailEnabled { return "Sold to business accounts only." }
        if channel == .wholesale, offer == nil { return "Not available at wholesale prices." }
        if variant.available <= 0 { return "Out of stock" }
        if variant.available < minimum(channel) { return "Only \(variant.available) in stock, below the minimum of \(minimum(channel))." }
        return nil
    }
}
