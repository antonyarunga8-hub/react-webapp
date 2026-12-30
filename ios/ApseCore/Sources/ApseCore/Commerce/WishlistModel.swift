import Foundation
import Observation

@MainActor @Observable
public final class WishlistModel {
    public private(set) var productIDs: [String] = []
    public private(set) var products: [ProductCard] = []
    public private(set) var isLoading = false
    public private(set) var hasLoaded = false
    public var errorMessage: String?

    private let shop: ShopRepository
    private let catalogue: CatalogueRepository
    private var generation = 0

    public init(services: Services) { (shop, catalogue) = (services.shop, services.catalogue) }

    public func contains(_ productID: String) -> Bool { productIDs.contains(productID) }

    public func loadIDs() async {
        let current = generation
        if let ids = try? await shop.wishlist(), current == generation { productIDs = ids }
    }

    public func load() async {
        let current = generation
        isLoading = true
        defer { if current == generation { isLoading = false } }
        do {
            let ids = try await shop.wishlist()
            let found = try await catalogue.products(ids: ids).value
            guard current == generation else { return }
            (productIDs, products, errorMessage, hasLoaded) = (ids, found, nil, true)
        } catch {
            if current == generation { errorMessage = error.userMessage }
        }
    }

    /// Changes the heart at once and puts it back if the server refuses.
    public func toggle(_ productID: String) async {
        let wasSaved = contains(productID), current = generation
        set(productID, saved: !wasSaved)
        do {
            if wasSaved { try await shop.unsave(productID: productID) } else { try await shop.save(productID: productID) }
            if wasSaved, current == generation { products.removeAll { $0.id == productID } }
        } catch {
            guard current == generation else { return }
            set(productID, saved: wasSaved)
            errorMessage = error.userMessage
        }
    }

    private func set(_ productID: String, saved: Bool) {
        productIDs.removeAll { $0 == productID }
        if saved { productIDs.insert(productID, at: 0) }
    }

    func reset() {
        generation += 1
        (productIDs, products, isLoading, hasLoaded, errorMessage) = ([], [], false, false, nil)
    }
}
