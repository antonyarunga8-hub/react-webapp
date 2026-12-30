import ApseCore
import SwiftUI

struct WishlistView: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        let wishlist = app.wishlist
        ScrollView {
            VStack(spacing: 16) {
                if let message = wishlist.errorMessage { MessageBanner(text: message) }
                if wishlist.hasLoaded, wishlist.products.isEmpty {
                    ContentUnavailableView("Nothing saved", systemImage: "heart", description: Text("Tap the heart on a product to keep it here."))
                } else if !wishlist.hasLoaded, wishlist.isLoading {
                    ProgressView("Loading")
                }
                if wishlist.productIDs.count > wishlist.products.count, wishlist.hasLoaded, !wishlist.isLoading {
                    Text("Some saved products are no longer sold.").font(.footnote).foregroundStyle(.secondary)
                }
                ProductGrid(products: wishlist.products)
            }
            .padding()
        }
        .navigationTitle("Wishlist")
        .task { await wishlist.load() }
        .refreshable { await wishlist.load() }
    }
}
