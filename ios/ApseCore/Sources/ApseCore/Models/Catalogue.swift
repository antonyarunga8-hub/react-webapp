import Foundation

public enum Channel: String, Codable, Sendable, CaseIterable { case retail, wholesale }

public struct ProductCard: Codable, Hashable, Sendable, Identifiable {
    public struct DefaultVariant: Codable, Hashable, Sendable {
        public let id: String
        public let priceMinor: Int
        public let compareAtMinor: Int?
        public let sku: String
    }
    public struct WholesaleFrom: Codable, Hashable, Sendable {
        public let priceMinor: Int
        public let moq: Int
    }

    public let id: String
    public let slug: String
    public let name: String
    public let emoji: String?
    public let featured: Bool
    /// The server marks sample listings; the app labels them instead of passing them off as real stock.
    public let isDemo: Bool
    public let ratingAvg: Double?
    public let ratingCount: Int
    public let categoryName: String?
    public let categorySlug: String?
    public let brandName: String?
    public let vendorName: String
    public let vendorSlug: String
    public let imageUrl: String?
    public let defaultVariant: DefaultVariant?
    public let variantCount: Int
    public let available: Int
    /// Present only for verified business accounts browsing wholesale.
    public let wholesale: WholesaleFrom?

    public var inStock: Bool { available > 0 }
}

public struct ProductPage: Decodable, Sendable {
    public struct Facets: Decodable, Sendable, Equatable {
        public let brands: [Facet]
        public let categories: [Facet]
    }
    public struct Facet: Decodable, Hashable, Sendable, Identifiable {
        public let slug: String
        public let name: String
        public let n: Int
        public var id: String { slug }
    }
    public let items: [ProductCard]
    public let total: Int
    public let facets: Facets?
}

public struct ProductVariant: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let sku: String
    public let name: String
    public let options: [String: JSONValue]?
    public let priceMinor: Int
    public let compareAtMinor: Int?
    public let available: Int
}

public struct ProductImage: Decodable, Hashable, Sendable {
    public let url: String
    public let alt: String
    public let origin: String

    /// Shown next to pictures that are not photographs of the item.
    public var originLabel: String? {
        switch origin {
        case "illustration": "Illustration, not a photo of the item"
        case "generated": "Computer-generated image, not a photo of the item"
        default: nil
        }
    }
}

public struct Review: Decodable, Hashable, Sendable {
    public let rating: Int
    public let title: String?
    public let body: String
    public let vendorReply: String?
    public let createdAt: Date
    public let author: String
}

public struct WholesaleOffer: Decodable, Hashable, Sendable {
    public struct Tier: Decodable, Hashable, Sendable {
        public let minQty: Int
        public let priceMinor: Int
    }
    public let variantId: String
    public let priceMinor: Int
    public let moq: Int
    public let tiers: [Tier]

    public func unitPrice(quantity: Int) -> Int {
        tiers.filter { quantity >= $0.minQty }.max { $0.minQty < $1.minQty }?.priceMinor ?? priceMinor
    }
}

public struct ProductDetail: Decodable, Sendable, Identifiable {
    public struct Spec: Hashable, Sendable { public let name: String; public let value: String }

    public let id: String
    public let slug: String
    public let name: String
    public let emoji: String?
    public let isDemo: Bool
    public let ratingAvg: Double?
    public let ratingCount: Int
    public let categoryName: String?
    public let categorySlug: String?
    public let brandName: String?
    public let vendorName: String
    public let vendorCity: String?
    public let returnable: Bool
    public let retailEnabled: Bool
    public let wholesaleEnabled: Bool
    public let description: String
    public let images: [ProductImage]
    public let variants: [ProductVariant]
    public let wholesale: [WholesaleOffer]?
    public let reviews: [Review]
    public let related: [ProductCard]
    private let specs: JSONValue?

    /// Specs are stored as free-form JSON. Pairs and objects are understood; anything else is left out.
    public var specifications: [Spec] {
        switch specs {
        case .array(let rows):
            rows.compactMap { row in
                guard case .array(let cells) = row, cells.count == 2, let name = cells[0].text, let value = cells[1].text else { return nil }
                return Spec(name: name, value: value)
            }
        case .object(let values):
            values.sorted { $0.key < $1.key }.compactMap { key, value in value.text.map { Spec(name: key, value: $0) } }
        default: []
        }
    }
}

public struct Category: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let parentId: String?
    public let slug: String
    public let name: String
    public let icon: String?
    public let description: String?
    public let products: Int
}

public struct Suggestions: Decodable, Sendable, Equatable {
    public struct Item: Decodable, Hashable, Sendable, Identifiable {
        public let slug: String
        public let name: String
        public var id: String { slug }
    }
    public let products: [Item]
    public let categories: [Item]
    public let services: [Item]
    public var isEmpty: Bool { products.isEmpty && categories.isEmpty && services.isEmpty }
}

public struct ContentItem: Decodable, Sendable, Identifiable {
    public let id: String
    public let type: String
    public let slug: String
    public let title: String
    public let body: String?
    public let data: JSONValue?

    public var image: String? { data?["image"]?.text }
    public var link: String? { data?["link"]?.text }
}

public struct ProductQuery: Hashable, Sendable {
    public enum Sort: String, CaseIterable, Sendable, Identifiable {
        case relevance, newest
        case priceAscending = "price_asc"
        case priceDescending = "price_desc"
        case rating
        public var id: String { rawValue }
        public var label: String {
            switch self {
            case .relevance: "Best match"
            case .newest: "Newest"
            case .priceAscending: "Price: low to high"
            case .priceDescending: "Price: high to low"
            case .rating: "Highest rated"
            }
        }
    }

    public var text = ""
    public var category: String?
    public var brand: String?
    public var vendor: String?
    public var minPriceMinor: Int?
    public var maxPriceMinor: Int?
    public var minRating: Int?
    public var inStockOnly = false
    public var featuredOnly = false
    public var sort: Sort = .relevance

    public init(text: String = "", category: String? = nil, vendor: String? = nil, featuredOnly: Bool = false, sort: Sort = .relevance) {
        (self.text, self.category, self.vendor, self.featuredOnly, self.sort) = (text, category, vendor, featuredOnly, sort)
    }

    /// Number of filters the person has switched on, for the badge on the filter button.
    public var activeFilterCount: Int {
        [brand != nil, minPriceMinor != nil || maxPriceMinor != nil, minRating != nil, inStockOnly].filter { $0 }.count
    }

    public mutating func clearFilters() {
        (brand, minPriceMinor, maxPriceMinor, minRating, inStockOnly) = (nil, nil, nil, nil, false)
    }

    func parameters(channel: Channel, limit: Int, offset: Int) -> [String: String?] {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return [
            "q": trimmed.isEmpty ? nil : String(trimmed.prefix(100)), "category": category, "brand": brand, "vendor": vendor,
            "min": minPriceMinor.map(String.init), "max": maxPriceMinor.map(String.init), "rating": minRating.map(String.init),
            "in_stock": inStockOnly ? "true" : nil, "featured": featuredOnly ? "true" : nil,
            "channel": channel == .wholesale ? channel.rawValue : nil, "sort": sort == .relevance ? nil : sort.rawValue,
            "limit": String(limit), "offset": String(offset),
        ]
    }
}
