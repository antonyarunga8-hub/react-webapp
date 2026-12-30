import ApseCore
import SwiftUI

struct BusinessAccountView: View {
    let config: AppConfig
    @State private var model: BusinessAccountViewModel
    @Environment(AppModel.self) private var app

    init(account: AccountRepository, config: AppConfig) {
        self.config = config
        _model = State(initialValue: BusinessAccountViewModel(account: account))
    }

    var body: some View {
        LoaderView(loader: model.loader) { account in
            ActionMessages(actions: model.actions).plainRow()
            if let account { status(account) }
            if app.canUseWholesale {
                Section("Prices") {
                    ChannelMenu()
                    Text("Wholesale prices have a minimum quantity for each product.").font(.footnote)
                }
            }
            if model.canApply { application }
        }
        .navigationTitle("Wholesale")
        // Approval happens on the server, so the profile is read again here.
        .task { try? await app.session.refreshUser() }
    }

    private func status(_ account: BusinessAccount) -> some View {
        Section("Your application") {
            LabeledContent("Company", value: account.company)
            LabeledContent("Status") { StatusBadge(status: account.status) }
            if let note = account.reviewNote, !note.isEmpty { Text(note) }
            if account.status == "pending" { Text("The shop's team is checking your details.").font(.footnote) }
        }
    }

    private var application: some View {
        @Bindable var model = model
        return Section {
            TextField("Company name", text: $model.application.company).textContentType(.organizationName)
            TextField("Tax number (optional)", text: $model.application.taxId.orEmpty).autocorrectionDisabled()
            TextField("Website, with https:// (optional)", text: $model.application.website.orEmpty).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
            FieldError(model.actions.fields["website"])
            TextField("City (optional)", text: $model.application.city.orEmpty)
            TextField("State or region (optional)", text: $model.application.region.orEmpty)
            Button("Apply") { Task { await model.apply() } }
                .buttonStyle(.primary)
                .disabled(model.application.company.trimmingCharacters(in: .whitespaces).count < 2 || model.actions.isRunning)
                .plainRow()
        } header: {
            Text("Apply for wholesale prices")
        } footer: {
            Text("The shop's team checks each business before wholesale prices are shown.")
        }
    }
}

/// Invoices for bookings and quotations can be paid here; order invoices are paid through the order.
struct InvoicesView: View {
    let payments: PaymentRepository
    let config: AppConfig
    @State private var loader: Loader<[Invoice]>
    @State private var paying: Invoice?

    init(payments: PaymentRepository, config: AppConfig) {
        (self.payments, self.config) = (payments, config)
        _loader = State(initialValue: Loader(live: { try await payments.invoices() }))
    }

    var body: some View {
        LoaderView(loader: loader) { invoices in
            if invoices.isEmpty { EmptyRow(title: "No invoices", icon: "doc.plaintext", message: "Invoices for your orders and bookings will appear here.") }
            ForEach(invoices) { invoice in
                VStack(alignment: .leading, spacing: 6) {
                    HStack { Text(invoice.number).font(.headline); Spacer(); StatusBadge(status: invoice.status) }
                    HStack {
                        Text(invoice.issuedAt, format: .dateTime.day().month().year())
                        Spacer()
                        Price(invoice.totalMinor, currency: invoice.currency)
                    }
                    .font(.subheadline)
                    if invoice.isPayable { Button("Pay") { paying = invoice }.buttonStyle(.bordered) }
                }
            }
        }
        .navigationTitle("Invoices")
        .sheet(item: $paying, onDismiss: { Task { await loader.load() } }) { invoice in
            InvoicePaymentSheet(invoice: invoice, payments: payments, config: config)
        }
    }
}

private struct InvoicePaymentSheet: View {
    let invoice: Invoice
    let config: AppConfig
    @State private var model: PaymentModel
    @Environment(\.dismiss) private var dismiss

    init(invoice: Invoice, payments: PaymentRepository, config: AppConfig) {
        (self.invoice, self.config) = (invoice, config)
        _model = State(initialValue: PaymentModel(subject: .invoice(invoice.id), payments: payments))
    }

    var body: some View {
        NavigationStack {
            List {
                LabeledContent(invoice.number) { Price(invoice.totalMinor, currency: invoice.currency) }
                PaymentSection(model: model, config: config)
            }
            .handlesPayment(model)
            .navigationTitle("Pay invoice")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
    }
}
