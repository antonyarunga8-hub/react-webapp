import ApseCore
import SwiftUI

/// A picture from the catalogue, or the product's emoji when it has none.
struct RemoteImage: View {
    let reference: String?
    var emoji: String?
    @Environment(AppModel.self) private var app

    var body: some View {
        AsyncImage(url: app.configuration.assetURL(reference)) { phase in
            if let image = phase.image {
                image.resizable().scaledToFit()
            } else {
                ZStack {
                    Color.secondary.opacity(0.1)
                    if let emoji, !emoji.isEmpty { Text(emoji).font(.system(size: 44)) }
                    else { Image(systemName: "photo").font(.title).foregroundStyle(.secondary) }
                }
            }
        }
        .accessibilityHidden(true) // The name beside it says what it is.
    }
}

struct ProductCardView: View {
    let product: ProductCard
    @Environment(AppModel.self) private var app

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            RemoteImage(reference: product.imageUrl, emoji: product.emoji)
                .frame(maxWidth: .infinity)
                .aspectRatio(1, contentMode: .fit)
                .clipShape(RoundedRectangle(cornerRadius: 10))
            Text(product.name).font(.subheadline).lineLimit(3).multilineTextAlignment(.leading)
            price
            Rating(average: product.ratingAvg, count: product.ratingCount)
            if !product.inStock { Text("Out of stock").font(.caption).foregroundStyle(.secondary) }
            if product.isDemo { Text("Sample listing").font(.caption2).foregroundStyle(.secondary) }
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }

    @ViewBuilder private var price: some View {
        if app.channel == .wholesale, let offer = product.wholesale {
            Price(offer.priceMinor).font(.headline)
            Text("Minimum \(offer.moq)").font(.caption).foregroundStyle(.secondary)
        } else if let variant = product.defaultVariant {
            HStack(alignment: .firstTextBaseline) {
                Price(variant.priceMinor).font(.headline)
                ComparePrice(price: variant.priceMinor, compareAt: variant.compareAtMinor)
            }
            if product.variantCount > 1 { Text("\(product.variantCount) options").font(.caption).foregroundStyle(.secondary) }
        }
    }
}

/// The seller's earlier price, only when it really is higher.
struct ComparePrice: View {
    let price: Int
    let compareAt: Int?
    @Environment(AppModel.self) private var app

    var body: some View {
        if let compareAt, compareAt > price {
            Price(compareAt).strikethrough().font(.caption).foregroundStyle(.secondary)
                .accessibilityLabel("Was \(app.money?.string(compareAt) ?? "")")
        }
    }
}

struct ProductGrid: View {
    let products: [ProductCard]
    var onReachEnd: (() async -> Void)?
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        // Very large text gets one column, so names and prices are not cut off.
        LazyVGrid(columns: [GridItem(.adaptive(minimum: typeSize.isAccessibilitySize ? 280 : 155), spacing: 14, alignment: .top)], spacing: 20) {
            ForEach(products) { product in
                NavigationLink(value: Route.product(product.slug)) { ProductCardView(product: product) }
                    .buttonStyle(.plain)
                    .task { if product.id == products.last?.id { await onReachEnd?() } }
            }
        }
    }
}
