import ApseCore
import SwiftUI

struct HomeView: View {
    @State private var model: HomeViewModel
    @Environment(AppModel.self) private var app
    @Environment(Navigator.self) private var navigator

    init(catalogue: CatalogueRepository) { _model = State(initialValue: HomeViewModel(catalogue: catalogue)) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                SavedNotice(savedAt: model.savedAt)
                if app.channel == .wholesale { MessageBanner(text: "You are seeing wholesale prices.", kind: .info) }
                ForEach(model.announcements) { AnnouncementView(item: $0) }
                ForEach(model.banners) { BannerView(item: $0) }
                content
            }
            .padding()
        }
        .toolbar { ToolbarItem(placement: .principal) { Image("Logo").resizable().scaledToFit().frame(height: 34).accessibilityLabel("ApseShopping") } }
        .toolbarBackground(Color.brandDark, for: .navigationBar)
        .toolbarBackground(.visible, for: .navigationBar)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .navigationBarTitleDisplayMode(.inline)
        .task(id: app.channel) { await model.load(channel: app.channel) }
        .refreshable { await model.load(channel: app.channel) }
    }

    @ViewBuilder private var content: some View {
        if let message = model.errorMessage { MessageBanner(text: message) }
        if model.isEmpty {
            ContentUnavailableView("Nothing for sale yet", systemImage: "bag", description: Text("Products will appear here once sellers list them."))
        } else if model.hasLoaded {
            if !model.categories.isEmpty { categories }
            section("Featured", model.featured, ProductQuery(featuredOnly: true))
            section("New", model.newest, ProductQuery(sort: .newest))
        } else if model.isLoading {
            ProgressView("Loading").frame(maxWidth: .infinity, minHeight: 200)
        } else {
            Button("Try again") { Task { await model.load(channel: app.channel) } }.buttonStyle(.borderedProminent)
        }
    }

    private var categories: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Categories").font(.title2.bold()).accessibilityAddTraits(.isHeader)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack {
                    ForEach(model.categories) { category in
                        NavigationLink(value: Route.products(title: category.name, query: ProductQuery(category: category.slug))) {
                            Text([category.icon, category.name].compactMap { $0 }.joined(separator: " ")).padding(.vertical, 6)
                        }
                        .buttonStyle(.bordered)
                    }
                }
            }
        }
    }

    @ViewBuilder private func section(_ title: String, _ products: [ProductCard], _ query: ProductQuery) -> some View {
        if !products.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Text(title).font(.title2.bold()).accessibilityAddTraits(.isHeader)
                    Spacer()
                    NavigationLink("See all", value: Route.products(title: title, query: query))
                        .accessibilityLabel("See all: \(title)")
                }
                ProductGrid(products: products)
            }
        }
    }
}

private struct AnnouncementView: View {
    let item: ContentItem

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(item.title).font(.headline)
            if let body = item.body, !body.isEmpty { Text(body).font(.subheadline) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(Color.accentColor.opacity(0.12), in: RoundedRectangle(cornerRadius: 10))
        .accessibilityElement(children: .combine)
    }
}

/// A banner written by the shop's staff. It is only a button when its link opens something in the app.
private struct BannerView: View {
    let item: ContentItem
    @Environment(Navigator.self) private var navigator

    var body: some View {
        if let link = item.link.flatMap(DeepLink.init(path:)) {
            Button { navigator.follow(link) } label: { card }.buttonStyle(.plain)
        } else {
            card
        }
    }

    private var card: some View {
        VStack(alignment: .leading, spacing: 8) {
            if item.image != nil { RemoteImage(reference: item.image).frame(maxHeight: 180) }
            Text(item.title).font(.title3.bold())
            if let body = item.body, !body.isEmpty { Text(body).font(.subheadline) }
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding()
        .background(Color.brandNavy, in: RoundedRectangle(cornerRadius: 14))
        .accessibilityElement(children: .combine)
    }
}
