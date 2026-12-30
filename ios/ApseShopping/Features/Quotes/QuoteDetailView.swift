import ApseCore
import SwiftUI

struct QuoteDetailView: View {
    let config: AppConfig
    @State private var model: RFQDetailViewModel
    @State private var payment: PaymentModel?
    @State private var countering: Quotation?
    @State private var accepting: Quotation?
    @State private var isWithdrawing = false
    @State private var recipient: String?
    @Environment(AppModel.self) private var app

    init(id: String, trade: TradeRepository, config: AppConfig) {
        self.config = config
        _model = State(initialValue: RFQDetailViewModel(id: id, trade: trade, money: config.money))
    }

    var body: some View {
        LoaderView(loader: model.loader) { request in
            ActionMessages(actions: model.actions).plainRow()
            summary(request)
            if let invoice = request.invoice { invoiceSection(invoice, request) }
            offers(request)
            messages(request)
            Section {
                if request.canConfirmDelivery { Button("I have received the goods") { Task { await model.confirmDelivery() } } }
                if request.canWithdraw { Button("Withdraw request", role: .destructive) { isWithdrawing = true } }
            }
            .disabled(model.actions.isRunning)
        }
        .navigationTitle(model.loader.value?.number ?? "Request")
        .navigationBarTitleDisplayMode(.inline)
        .handlesPayment(payment) { await model.loader.load() }
        .sheet(item: $countering) { quote in
            CounterOfferSheet(quote: quote, config: config, runner: model.actions) { price, quantity, notes, day in
                await model.counter(quote, unitPrice: price, quantity: quantity, notes: notes, validUntil: day)
            }
        }
        .confirmationDialog("Accept this offer?", isPresented: Binding(get: { accepting != nil }, set: { if !$0 { accepting = nil } }), titleVisibility: .visible, presenting: accepting) { quote in
            Button("Accept") { Task { await model.accept(quote) } }
            Button("Not yet", role: .cancel) {}
        } message: { quote in
            Text("An invoice for \(config.money.string(quote.totalMinor)) will be issued and other offers will be declined.")
        }
        .confirmationDialog("Withdraw this request?", isPresented: $isWithdrawing, titleVisibility: .visible) {
            Button("Withdraw", role: .destructive) { Task { await model.withdraw() } }
            Button("Keep it open", role: .cancel) {}
        }
    }

    private func summary(_ request: RFQDetail) -> some View {
        Section {
            Text(request.title).font(.title3.bold())
            LabeledContent("Status") { StatusBadge(status: request.status) }
            LabeledContent("Quantity", value: "\(request.qty) \(request.unit)")
            if let target = request.targetUnitMinor { LabeledContent("Target per unit") { Price(target, currency: request.currency) } }
            if let day = request.neededBy { LabeledContent("Needed by", value: day.displayText) }
            if request.sampleRequired { Text("Sample needed first") }
            Text(request.description)
        }
    }

    @ViewBuilder private func invoiceSection(_ invoice: RFQDetail.InvoiceSummary, _ request: RFQDetail) -> some View {
        Section("Invoice") {
            LabeledContent(invoice.number) { StatusBadge(status: invoice.status) }
            LabeledContent("Total") { Price(invoice.totalMinor, currency: request.currency) }
            if invoice.status == "issued", payment == nil {
                Button("Pay invoice") { payment = PaymentModel(subject: .invoice(invoice.id), payments: app.services.payments) }
            }
        }
        if let payment { PaymentSection(model: payment, config: config) }
    }

    private func offers(_ request: RFQDetail) -> some View {
        Section("Offers") {
            if request.quotations.isEmpty { Text("No offers yet. The shop's team invites suitable sellers to quote.").foregroundStyle(.secondary) }
            ForEach(request.quotations) { quote in
                QuotationRow(quote: quote, currency: request.currency)
                HStack {
                    if request.canAccept(quote, today: CalendarDay(Date())) { Button("Accept") { accepting = quote } }
                    if request.canCounter(quote) { Button(quote.isFromBuyer ? "Change my offer" : "Counter-offer") { countering = quote } }
                }
                .buttonStyle(.bordered)
                .disabled(model.actions.isRunning)
            }
        }
    }

    private func messages(_ request: RFQDetail) -> some View {
        Section("Messages") {
            ForEach(request.messages) { message in
                MessageRow(sender: message.senderSide == "buyer" ? "You to \(message.vendorName ?? "seller")" : message.vendorName ?? "Shop team", text: message.body, at: message.at)
            }
            if request.vendors.isEmpty {
                Text("You can write to sellers once they have been invited.").foregroundStyle(.secondary)
            } else {
                if request.vendors.count > 1 {
                    Picker("Write to", selection: $recipient) {
                        ForEach(request.vendors) { Text($0.name).tag(String?.some($0.id)) }
                    }
                }
                if let vendor = recipient ?? request.vendors.first?.id {
                    MessageComposer(isSending: model.actions.isRunning) { await model.send($0, to: vendor) }
                }
            }
        }
        .onAppear { if recipient == nil { recipient = request.vendors.first?.id } }
    }
}

private struct QuotationRow: View {
    let quote: Quotation
    let currency: String

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(quote.isFromBuyer ? "Your offer to \(quote.vendorName ?? "seller")" : quote.vendorName ?? "Seller").font(.headline)
                Spacer()
                StatusBadge(status: quote.status)
            }
            HStack { Price(quote.unitMinor, currency: currency); Text("× \(quote.qty)") }
            HStack { Text("Delivery"); Price(quote.shippingMinor, currency: currency) }.font(.subheadline)
            HStack { Text("Total"); Price(quote.totalMinor, currency: currency) }.font(.subheadline.bold())
            if let days = quote.leadTimeDays { Text("Ready in \(days) days").font(.subheadline) }
            if let terms = quote.shippingTerms { Text(terms).font(.subheadline) }
            if let notes = quote.notes { Text(notes).font(.subheadline) }
            Text("Valid until \(quote.validUntil.displayText)").font(.caption).foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }
}

private struct CounterOfferSheet: View {
    let quote: Quotation
    let config: AppConfig
    let runner: ActionRunner
    let submit: (String, Int, String, CalendarDay) async -> Bool
    @State private var price: String
    @State private var quantity: Int
    @State private var notes = ""
    @State private var validUntil = Calendar.current.date(byAdding: .day, value: 7, to: Date()) ?? Date()

    init(quote: Quotation, config: AppConfig, runner: ActionRunner, submit: @escaping (String, Int, String, CalendarDay) async -> Bool) {
        (self.quote, self.config, self.runner, self.submit) = (quote, config, runner, submit)
        _price = State(initialValue: config.money.editable(quote.unitMinor))
        _quantity = State(initialValue: quote.qty)
    }

    var body: some View {
        FormSheet(title: "Counter-offer", action: "Send", isReady: quantity > 0, runner: runner, submit: { await submit(price, quantity, notes, CalendarDay(validUntil)) }) {
            LabeledContent("Price per unit (\(config.market.currency))") { TextField("Price", text: $price).keyboardType(.decimalPad).multilineTextAlignment(.trailing) }
            LabeledContent("Quantity") { TextField("Quantity", value: $quantity, format: .number).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
            LabeledContent("Delivery, as quoted") { Price(quote.shippingMinor) }
            DatePicker("Valid until", selection: $validUntil, in: Date()..., displayedComponents: .date)
            TextField("Notes (optional)", text: $notes, axis: .vertical)
        }
    }
}
