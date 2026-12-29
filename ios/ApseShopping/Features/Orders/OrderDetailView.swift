import ApseCore
import SwiftUI

struct OrderDetailView: View {
    let services: Services
    let config: AppConfig
    @State private var model: OrderDetailViewModel
    @State private var payment: PaymentModel?
    @State private var sheet: Sheet?

    private enum Sheet: Identifiable {
        case cancel, returnItem(Order.Item, max: Int), review(Order.Item), help
        var id: String {
            switch self {
            case .cancel: "cancel"
            case .returnItem(let item, _): "return-\(item.id)"
            case .review(let item): "review-\(item.id)"
            case .help: "help"
            }
        }
    }

    init(orderID: String, services: Services, config: AppConfig) {
        (self.services, self.config) = (services, config)
        _model = State(initialValue: OrderDetailViewModel(orderID: orderID, services: services))
    }

    var body: some View {
        LoaderView(loader: model.loader) { order in
            ActionMessages(actions: model.actions).plainRow()
            summary(order)
            if order.canPay() || payment != nil { paymentSection(order) }
            ForEach(order.vendorOrders) { parcel in
                ParcelSection(parcel: parcel, currency: order.currency) { item in itemActions(item, parcel: parcel, order: order) }
            }
            if !order.returns.isEmpty { returns(order) }
            if !order.refunds.isEmpty { refunds(order) }
            totals(order)
            Section("Delivered to") { ForEach(order.address.lines, id: \.self) { Text($0) } }
            Section {
                Button("Get help with this order") { sheet = .help }
                if order.canCancel { Button("Cancel order", role: .destructive) { sheet = .cancel }.disabled(model.actions.isRunning) }
            }
        }
        .navigationTitle(model.order?.number ?? "Order")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(item: $sheet) { sheetContent($0) }
        .handlesPayment(payment) { await model.loader.load() }
    }

    private func summary(_ order: Order) -> some View {
        Section {
            LabeledContent("Status") { StatusBadge(status: order.status) }
            LabeledContent("Payment") { StatusBadge(status: order.paymentStatus) }
            LabeledContent("Placed", value: order.createdAt.formatted(date: .abbreviated, time: .shortened))
            if let reason = order.cancelledReason { LabeledContent("Cancelled", value: reason) }
        }
    }

    private func paymentSection(_ order: Order) -> some View {
        Group {
            if let payment {
                PaymentSection(model: payment, config: config, heldUntil: order.holdExpiresAt)
            } else {
                Section("Payment") {
                    Text("This order is not paid yet.")
                    Button("Pay for this order") { payment = PaymentModel(subject: .order(order.id), payments: services.payments) }
                }
            }
        }
    }

    @ViewBuilder private func itemActions(_ item: Order.Item, parcel: Order.Parcel, order: Order) -> some View {
        let returnable = order.returnableQuantity(of: item, windowDays: config.returns.windowDays)
        if returnable > 0 { Button("Return this item") { sheet = .returnItem(item, max: returnable) } }
        if parcel.status == "delivered" { Button("Write a review") { sheet = .review(item) } }
    }

    private func returns(_ order: Order) -> some View {
        Section("Returns") {
            ForEach(order.returns) { request in
                VStack(alignment: .leading, spacing: 4) {
                    HStack { Text(request.number).font(.headline); Spacer(); StatusBadge(status: request.status) }
                    Text("\(request.qty) × \(request.reason.label), \(request.resolution)").font(.subheadline)
                    if let note = request.note, !note.isEmpty { Text("Seller: \(note)").font(.subheadline) }
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    private func refunds(_ order: Order) -> some View {
        Section("Refunds") {
            ForEach(order.refunds) { refund in
                LabeledContent { Price(refund.amountMinor, currency: order.currency) } label: {
                    Text(refund.number)
                    StatusBadge(status: refund.status)
                }
            }
        }
    }

    private func totals(_ order: Order) -> some View {
        Section("Total") {
            LabeledContent("Items") { Price(order.subtotalMinor, currency: order.currency) }
            if order.discountMinor > 0 { LabeledContent("Discount") { Price(-order.discountMinor, currency: order.currency) } }
            LabeledContent("Delivery") { Price(order.shippingMinor, currency: order.currency) }
            if order.taxMinor > 0 { LabeledContent("Includes \(config.tax.label)") { Price(order.taxMinor, currency: order.currency) } }
            LabeledContent("Total") { Price(order.totalMinor, currency: order.currency) }.font(.headline)
        }
    }

    @ViewBuilder private func sheetContent(_ sheet: Sheet) -> some View {
        switch sheet {
        case .cancel:
            ReasonSheet(title: "Cancel order", prompt: "Why are you cancelling?", action: "Cancel order", runner: model.actions) { await model.cancel(reason: $0) }
        case .returnItem(let item, let max):
            ReturnSheet(item: item, maximum: max, runner: model.actions) { await model.requestReturn(item, $0) }
        case .review(let item):
            ReviewSheet(subject: item.name, runner: model.actions) { await model.review(item, rating: $0, title: $1, body: $2) }
        case .help:
            NewTicketSheet(draft: TicketDraft(category: .order, orderId: model.order?.id), model: TicketsViewModel(support: services.support))
        }
    }
}

/// One seller's part of the order, with its tracking.
private struct ParcelSection<Actions: View>: View {
    let parcel: Order.Parcel
    let currency: String
    @ViewBuilder let actions: (Order.Item) -> Actions
    @Environment(Navigator.self) private var navigator

    var body: some View {
        Section {
            LabeledContent(parcel.number) { StatusBadge(status: parcel.status) }
            ForEach(parcel.lines) { item in
                VStack(alignment: .leading, spacing: 6) {
                    Button(item.name) { navigator.open(.product(item.productId)) }.buttonStyle(.borderless).font(.subheadline.weight(.semibold))
                    HStack { Text("Quantity \(item.qty)"); Spacer(); Price(item.lineMinor, currency: currency) }.font(.subheadline)
                    if item.returnedQty > 0 { Text("\(item.returnedQty) returned").font(.caption) }
                    HStack { actions(item) }.buttonStyle(.bordered).font(.subheadline)
                }
            }
            ForEach(parcel.shipments) { TrackingView(shipment: $0) }
        } header: {
            Text("From \(parcel.vendorName)")
        }
    }
}

private struct TrackingView: View {
    let shipment: Order.Shipment

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text([shipment.carrier, shipment.trackingNumber].compactMap { $0 }.joined(separator: ", ")).font(.subheadline.weight(.semibold))
            ForEach(shipment.history, id: \.self) { event in
                VStack(alignment: .leading, spacing: 2) {
                    Text(event.status.label)
                    Text([event.at.formatted(date: .abbreviated, time: .shortened), event.location, event.note].compactMap { $0 }.joined(separator: " · "))
                        .font(.caption).foregroundStyle(.secondary)
                }
                .accessibilityElement(children: .combine)
            }
            if let page = shipment.trackingPage { Link("Track with \(shipment.carrier)", destination: page).buttonStyle(.borderless) }
        }
    }
}
