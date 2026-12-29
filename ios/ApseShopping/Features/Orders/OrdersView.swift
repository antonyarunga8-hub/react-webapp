import ApseCore
import SwiftUI

struct OrdersView: View {
    @State private var model: OrdersViewModel
    init(shop: ShopRepository) { _model = State(initialValue: OrdersViewModel(shop: shop)) }

    var body: some View {
        List {
            if model.savedAt != nil { SavedNotice(savedAt: model.savedAt).plainRow() }
            if let message = model.errorMessage {
                MessageBanner(text: message).plainRow()
                Button("Try again") { Task { await model.load() } }
            }
            ForEach(model.orders) { order in
                NavigationLink(value: Route.order(order.id)) { row(order) }
            }
            if model.hasMore { Button("Show older orders") { Task { await model.loadMore() } }.disabled(model.isLoading) }
            if model.hasLoaded, model.orders.isEmpty { EmptyRow(title: "No orders yet", icon: "shippingbox", message: "Orders you place will appear here.") }
            if !model.hasLoaded, model.isLoading { ProgressView("Loading") }
        }
        .navigationTitle("Orders")
        .task { await model.load() }
        .refreshable { await model.load() }
    }

    private func row(_ order: OrderSummary) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack { Text(order.number).font(.headline); Spacer(); StatusBadge(status: order.status) }
            HStack {
                Text(order.createdAt, format: .dateTime.day().month().year())
                Text(order.itemCount == 1 ? "1 item" : "\(order.itemCount ?? 0) items")
                Spacer()
                Price(order.totalMinor, currency: order.currency)
            }
            .font(.subheadline).foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }
}
