import ApseCore
import SwiftUI

struct QuoteListView: View {
    @State private var loader: Loader<[RFQSummary]>
    init(trade: TradeRepository) { _loader = State(initialValue: Loader { try await trade.requests() }) }

    var body: some View {
        LoaderView(loader: loader) { requests in
            if requests.isEmpty { EmptyRow(title: "No quotation requests", icon: "doc.text", message: "Ask sellers to quote for larger quantities.") }
            ForEach(requests) { request in
                NavigationLink(value: Route.quote(request.id)) {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack { Text(request.title).font(.headline); Spacer(); StatusBadge(status: request.status) }
                        Text("\(request.number), \(request.qty) \(request.unit)").font(.subheadline).foregroundStyle(.secondary)
                        if let open = request.openQuotes, open > 0 { Text(open == 1 ? "1 open offer" : "\(open) open offers").font(.subheadline.bold()) }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .navigationTitle("Quotation requests")
        .toolbar { NavigationLink(value: Route.newQuote) { Label("New request", systemImage: "plus") } }
    }
}

struct QuoteFormView: View {
    @State private var model: RFQFormViewModel
    @State private var hasDeadline = false
    @State private var deadline = Date()
    let config: AppConfig
    @Environment(Navigator.self) private var navigator

    init(trade: TradeRepository, config: AppConfig, user: User?) {
        self.config = config
        _model = State(initialValue: RFQFormViewModel(trade: trade, money: config.money, user: user))
    }

    var body: some View {
        @Bindable var model = model
        Form {
            ActionMessages(actions: model.actions).plainRow()
            Section("What do you need?") {
                TextField("Title", text: $model.draft.title)
                TextField("Describe the goods, sizes and materials", text: $model.draft.description, axis: .vertical).lineLimit(4...12)
                TextField("Quality requirements (optional)", text: $model.draft.qualityRequirements.orEmpty, axis: .vertical)
            }
            Section("Quantity and price") {
                LabeledContent("Quantity") { TextField("Quantity", value: $model.draft.qty, format: .number).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
                LabeledContent("Unit") { TextField("Unit", text: $model.draft.unit).multilineTextAlignment(.trailing) }
                TextField("Target price per unit in \(config.market.currency) (optional)", text: $model.targetPrice).keyboardType(.decimalPad)
                Toggle("I need a sample first", isOn: $model.draft.sampleRequired)
            }
            Section("Delivery") {
                Toggle("Needed by a date", isOn: $hasDeadline)
                if hasDeadline { DatePicker("Date", selection: $deadline, in: Date()..., displayedComponents: .date) }
                TextField("City (optional)", text: $model.draft.city.orEmpty)
                TextField("Postal code (optional)", text: $model.draft.postalCode.orEmpty)
            }
            Section("Contact") {
                TextField("Name", text: $model.draft.contact.name).textContentType(.name)
                TextField("Phone", text: $model.draft.contact.phone).textContentType(.telephoneNumber).keyboardType(.phonePad)
                TextField("Company (optional)", text: $model.draft.contact.company.orEmpty).textContentType(.organizationName)
            }
            Button("Send request", action: submit).buttonStyle(.primary).disabled(!model.canSubmit).plainRow()
        }
        .navigationTitle("New request")
    }

    private func submit() {
        model.draft.neededBy = hasDeadline ? CalendarDay(deadline) : nil
        Task {
            if await model.submit(), let id = model.createdID { navigator.show(.account, [.quotes, .quote(id)]) }
        }
    }
}
