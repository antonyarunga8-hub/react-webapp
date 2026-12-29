import ApseCore
import SwiftUI

/// Packing, shipping and delivering for people who belong to a seller account.
struct VendorOrdersView: View {
    @State private var model: VendorOrdersViewModel
    @State private var shipping: VendorOrder?
    @State private var confirming: VendorOrder?
    init(vendor: VendorRepository) { _model = State(initialValue: VendorOrdersViewModel(vendor: vendor)) }

    private let filters: [Status] = ["confirmed", "packed", "shipped", "delivered", "cancelled"]

    var body: some View {
        List {
            Picker("Show", selection: Binding(get: { model.filter }, set: { model.filter = $0; Task { await model.load() } })) {
                Text("All orders").tag(Status?.none)
                ForEach(filters, id: \.self) { Text($0.label).tag(Status?.some($0)) }
            }
            ActionMessages(actions: model.actions).plainRow()
            if let message = model.errorMessage { MessageBanner(text: message).plainRow() }
            ForEach(model.orders) { row($0) }
            if model.hasMore { Button("Show more") { Task { await model.loadMore() } }.disabled(model.isLoading) }
            if model.hasLoaded, model.orders.isEmpty { EmptyRow(title: "No orders here", icon: "tray", message: "Orders for your products will appear here.") }
            if !model.hasLoaded, model.isLoading { ProgressView("Loading") }
        }
        .navigationTitle("Orders to fulfil")
        .task { await model.load() }
        .refreshable { await model.load() }
        .sheet(item: $shipping) { order in ShipSheet(order: order, model: model) }
        .confirmationDialog(confirming?.nextAction?.label ?? "", isPresented: Binding(get: { confirming != nil }, set: { if !$0 { confirming = nil } }), titleVisibility: .visible, presenting: confirming) { order in
            if let action = order.nextAction { Button(action.label) { Task { await model.run(action, on: order) } } }
            Button("Not yet", role: .cancel) {}
        } message: { order in
            Text("\(order.number). The customer is told, and this cannot be undone here.")
        }
    }

    private func row(_ order: VendorOrder) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            VStack(alignment: .leading, spacing: 4) {
                HStack { Text(order.number).font(.headline); Spacer(); StatusBadge(status: order.status) }
                if let items = order.items { Text(items) }
                Text(order.address.lines.joined(separator: ", ")).font(.subheadline)
                Text("Payment: \(order.paymentStatus.label), \(order.paymentMethod == "cod" ? "cash on delivery" : "online")").font(.subheadline)
                HStack { Text("Total"); Price(order.totalMinor, currency: order.currency); Text("You receive"); Price(order.payableMinor, currency: order.currency) }.font(.footnote)
            }
            .accessibilityElement(children: .combine)
            if let action = order.nextAction {
                Button(action.label) { if action == .ship { shipping = order } else { confirming = order } }
                    .buttonStyle(.bordered)
                    .disabled(model.actions.isRunning)
            }
        }
    }
}

private struct ShipSheet: View {
    let order: VendorOrder
    let model: VendorOrdersViewModel
    @State private var draft = ShipmentDraft()

    var body: some View {
        FormSheet(title: "Ship \(order.number)", action: "Mark shipped", isReady: !draft.cleaned.carrier.isEmpty, runner: model.actions,
                  submit: { await model.run(.ship, on: order, shipment: draft) }) {
            TextField("Carrier", text: $draft.carrier)
            TextField("Tracking number (optional)", text: $draft.trackingNumber.orEmpty).autocorrectionDisabled()
            TextField("Tracking link, with https:// (optional)", text: $draft.trackingUrl.orEmpty).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
        }
    }
}
