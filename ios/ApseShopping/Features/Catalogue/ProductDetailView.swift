import Accessibility
import ApseCore
import SwiftUI

struct ProductDetailView: View {
    @State private var model: ProductDetailViewModel
    @State private var isAdding = false
    @State private var wasAdded = false
    @Environment(AppModel.self) private var app
    @Environment(Navigator.self) private var navigator

    init(slug: String, catalogue: CatalogueRepository) {
        _model = State(initialValue: ProductDetailViewModel(slug: slug, catalogue: catalogue))
    }

    var body: some View {
        ZStack {
            if let product = model.product {
                ScrollView { details(product).padding() }
                    .safeAreaInset(edge: .bottom) { purchaseBar }
                    .toolbar { toolbar(product) }
            } else if let message = model.loader.errorMessage {
                FailureView(message: message) { await model.load(channel: app.channel) }
            } else {
                ProgressView("Loading")
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .task(id: app.channel) { await model.load(channel: app.channel) }
        .refreshable { await model.load(channel: app.channel) }
    }

    @ViewBuilder private func details(_ product: ProductDetail) -> some View {
        VStack(alignment: .leading, spacing: 20) {
            SavedNotice(savedAt: model.loader.savedAt)
            ProductGallery(images: product.images, emoji: product.emoji)
            VStack(alignment: .leading, spacing: 6) {
                if let brand = product.brandName { Text(brand).font(.subheadline).foregroundStyle(.secondary) }
                Text(product.name).font(.title2.bold()).accessibilityAddTraits(.isHeader)
                Rating(average: product.ratingAvg, count: product.ratingCount)
                if product.isDemo { MessageBanner(text: "This is a sample listing, not a product for sale.", kind: .info) }
                priceBlock
                Text("Sold by \([product.vendorName, product.vendorCity].compactMap { $0 }.joined(separator: ", "))").font(.subheadline)
                Text(product.returnable ? "Returns accepted within the shop's return window." : "This item cannot be returned.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            if product.variants.count > 1 { variantPicker(product) }
            if let tiers = model.offer?.tiers, app.channel == .wholesale, !tiers.isEmpty { tierTable(tiers) }
            if !product.description.isEmpty { block("About this item") { Text(product.description) } }
            if !product.specifications.isEmpty { block("Specifications") { specifications(product.specifications) } }
            block("Reviews") { ReviewList(reviews: product.reviews) }
            if !product.related.isEmpty { block("Related products") { ProductGrid(products: product.related) } }
        }
    }

    @ViewBuilder private var priceBlock: some View {
        if let price = model.unitPrice(app.channel) {
            HStack(alignment: .firstTextBaseline) {
                Price(price).font(.title.bold())
                if app.channel == .retail { ComparePrice(price: price, compareAt: model.variant?.compareAtMinor) }
            }
            if app.channel == .wholesale { Text("Wholesale price per unit. Minimum \(model.minimum(.wholesale)).").font(.footnote) }
            if let tax = app.config.value?.tax, tax.inclusive, tax.defaultBps != nil { Text("Includes \(tax.label)").font(.footnote).foregroundStyle(.secondary) }
        }
        if let variant = model.variant, variant.available > 0 {
            Text(variant.available <= 5 ? "Only \(variant.available) left" : "In stock").font(.subheadline.weight(.semibold))
        }
    }

    private func variantPicker(_ product: ProductDetail) -> some View {
        Picker("Option", selection: Binding(get: { model.selectedVariantID ?? "" }, set: { model.select($0, channel: app.channel) })) {
            ForEach(product.variants) { variant in
                Text(variant.available > 0 ? variant.name : "\(variant.name) (out of stock)").tag(variant.id)
            }
        }
        .pickerStyle(.menu)
    }

    private func tierTable(_ tiers: [WholesaleOffer.Tier]) -> some View {
        block("Quantity prices") {
            ForEach(tiers, id: \.self) { tier in
                HStack { Text("\(tier.minQty) or more"); Spacer(); Price(tier.priceMinor) }.accessibilityElement(children: .combine)
            }
        }
    }

    private func specifications(_ specs: [ProductDetail.Spec]) -> some View {
        ForEach(specs, id: \.self) { spec in
            LabeledContent(spec.name, value: spec.value)
        }
    }

    private func block(_ title: String, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.title3.bold()).accessibilityAddTraits(.isHeader)
            content()
        }
    }

    // MARK: Buying

    private var purchaseBar: some View {
        VStack(spacing: 8) {
            if let message = app.cart.errorMessage, wasAdded == false, !isAdding { Text(message).font(.footnote).foregroundStyle(.red) }
            if let reason = model.blockedReason(app.channel) {
                Text(reason).font(.headline).frame(maxWidth: .infinity, minHeight: 48)
            } else {
                HStack {
                    Stepper(value: Binding(get: { model.quantity }, set: { model.setQuantity($0, channel: app.channel) }), in: 1...100_000) {
                        Text("Quantity \(model.quantity)")
                    }
                    .fixedSize()
                    Button(wasAdded ? "View cart" : "Add to cart") { wasAdded ? navigator.show(.cart) : add() }
                        .buttonStyle(.primary)
                        .disabled(isAdding || model.loader.savedAt != nil)
                }
            }
        }
        .padding()
        .background(.bar)
        .onChange(of: model.selectedVariantID) { wasAdded = false }
        .onChange(of: model.quantity) { wasAdded = false }
    }

    private func add() {
        guard let id = model.selectedVariantID else { return }
        isAdding = true
        Task {
            wasAdded = await app.cart.add(id, quantity: model.quantity)
            isAdding = false
            if wasAdded { AccessibilityNotification.Announcement("Added to cart").post() }
        }
    }

    @ToolbarContentBuilder private func toolbar(_ product: ProductDetail) -> some ToolbarContent {
        ToolbarItemGroup(placement: .topBarTrailing) {
            let isSaved = app.wishlist.contains(product.id)
            Button {
                guard app.session.isSignedIn else { navigator.isShowingSignIn = true; return }
                Task { await app.wishlist.toggle(product.id) }
            } label: {
                Label(isSaved ? "Remove from wishlist" : "Save to wishlist", systemImage: isSaved ? "heart.fill" : "heart")
            }
            ShareLink(item: app.configuration.productURL(slug: product.slug))
        }
    }
}

private struct ProductGallery: View {
    let images: [ProductImage]
    let emoji: String?

    var body: some View {
        if images.isEmpty {
            RemoteImage(reference: nil, emoji: emoji).frame(height: 240).clipShape(RoundedRectangle(cornerRadius: 12))
        } else {
            TabView {
                ForEach(images, id: \.self) { image in
                    VStack(spacing: 6) {
                        RemoteImage(reference: image.url, emoji: emoji)
                        // Customers must be able to tell a drawing from a photo of the item.
                        if let label = image.originLabel { Label(label, systemImage: "paintbrush").font(.caption) }
                    }
                    .padding(.bottom, images.count > 1 ? 44 : 0)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel([image.alt, image.originLabel].compactMap { $0 }.joined(separator: ". "))
                    .accessibilityAddTraits(.isImage)
                }
            }
            .tabViewStyle(.page)
            .indexViewStyle(.page(backgroundDisplayMode: .always))
            .frame(height: 320)
        }
    }
}

struct ReviewList: View {
    let reviews: [Review]

    var body: some View {
        if reviews.isEmpty { Text("No reviews yet.").foregroundStyle(.secondary) }
        ForEach(reviews, id: \.self) { review in
            VStack(alignment: .leading, spacing: 4) {
                Text(String(repeating: "★", count: review.rating) + String(repeating: "☆", count: max(0, 5 - review.rating)))
                    .accessibilityLabel("\(review.rating) out of 5")
                if let title = review.title, !title.isEmpty { Text(title).font(.headline) }
                if !review.body.isEmpty { Text(review.body) }
                Text("\(review.author), \(review.createdAt.formatted(date: .abbreviated, time: .omitted))").font(.caption).foregroundStyle(.secondary)
                if let reply = review.vendorReply { Text("Seller: \(reply)").font(.subheadline).padding(.leading) }
            }
            .accessibilityElement(children: .combine)
        }
    }
}
