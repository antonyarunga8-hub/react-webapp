import ApseCore
import SwiftUI

struct CheckoutView: View {
    @Bindable var model: CheckoutViewModel
    @State private var payment: PaymentModel?
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Group {
                if let result = model.result {
                    OrderPlacedView(result: result, notice: model.notice, payment: payment, config: model.config) { dismiss() }
                } else {
                    form
                }
            }
            .navigationTitle(model.result == nil ? "Checkout" : "Your order")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if model.result == nil { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(model.isPlacing) } }
            }
        }
        // Leaving while an answer is outstanding would lose the key that makes a retry safe.
        .interactiveDismissDisabled(model.isPlacing || model.outcomeUnknown)
        .task { await model.load() }
    }

    private var form: some View {
        Form {
            if let message = model.errorMessage { MessageBanner(text: message).plainRow() }
            if let notice = model.notice { MessageBanner(text: notice, kind: .info).plainRow() }
            Group {
                addressSection
                paymentSection
                if app.channel == .wholesale {
                    Section("Purchase order reference") { TextField("Optional", text: $model.poReference) }
                }
            }
            .disabled(model.outcomeUnknown || model.isPlacing)
            if let quote = model.quote {
                Section("Summary") { TotalsRows(quote: quote) }
            } else if model.isLoading {
                ProgressView("Loading")
            } else {
                Button("Try again") { Task { await model.load() } }
            }
            Section {
                Button {
                    Task { await place() }
                } label: {
                    if model.isPlacing { ProgressView().tint(.white).accessibilityLabel("Placing your order") }
                    else { Text(model.outcomeUnknown ? "Try again" : "Place order") }
                }
                .buttonStyle(.primary)
                .disabled(!model.canPlace)
                .plainRow()
            }
        }
    }

    private func place() async {
        await model.placeOrder()
        guard let result = model.result, result.order.status == "pending_payment" else { return }
        let payment = PaymentModel(subject: .order(result.order.id), payments: app.services.payments)
        self.payment = payment
        if let started = result.payment { await payment.follow(started) }
        else { payment.errorMessage = result.paymentError }
    }

    @ViewBuilder private var addressSection: some View {
        Section("Deliver to") {
            if !model.addresses.isEmpty {
                Picker("Address", selection: $model.selectedAddressID) {
                    ForEach(model.addresses, id: \.id) { address in
                        Text(address.lines.prefix(3).joined(separator: ", ")).tag(address.id)
                    }
                    Text("Another address").tag(String?.none)
                }
                .pickerStyle(.inline)
                .labelsHidden()
            }
            if model.usesNewAddress {
                AddressFields(draft: $model.draft, fields: model.fields)
                Toggle("Save this address", isOn: $model.savesAddress)
            } else if !model.fields.isEmpty {
                ForEach(model.fields.sorted { $0.key < $1.key }, id: \.key) { FieldError($0.value) }
            }
        }
    }

    @ViewBuilder private var paymentSection: some View {
        Section("Pay with") {
            if model.methods.isEmpty { Text("No payment method is available for this order.") }
            MethodPicker(methods: model.methods, selection: $model.methodKey, phone: $model.phone)
            FieldError(model.fields["phone_payment"])
        }
    }
}

struct MethodPicker: View {
    let methods: [PaymentMethod]
    @Binding var selection: String?
    @Binding var phone: String

    var body: some View {
        Picker("Payment method", selection: $selection) {
            ForEach(methods) { Text($0.label).tag(String?.some($0.key)) }
        }
        .pickerStyle(.inline)
        .labelsHidden()
        if methods.first(where: { $0.key == selection })?.needsPhone == true {
            TextField("Phone number that will approve the payment", text: $phone).keyboardType(.phonePad).textContentType(.telephoneNumber)
        }
    }
}

private struct OrderPlacedView: View {
    let result: CheckoutResult
    let notice: String?
    let payment: PaymentModel?
    let config: AppConfig
    let close: () -> Void
    @Environment(Navigator.self) private var navigator

    var body: some View {
        List {
            if let notice { MessageBanner(text: notice, kind: .info).plainRow() }
            Section {
                if payment == nil {
                    Label("Order confirmed", systemImage: "checkmark.circle.fill").font(.title3.bold()).foregroundStyle(.green)
                } else {
                    Text("Order received").font(.title3.bold())
                }
                LabeledContent("Order number", value: result.order.number)
                LabeledContent("Total") { Price(result.order.totalMinor, currency: result.order.currency) }
                ForEach(result.order.address.lines, id: \.self) { Text($0).font(.subheadline) }
            }
            if let payment { PaymentSection(model: payment, config: config, heldUntil: result.order.holdExpiresAt) }
            Button("View order") {
                close()
                navigator.show(.account, [.orders, .order(result.order.id)])
            }
            Button("Continue shopping", action: close)
        }
        .handlesPayment(payment)
    }
}
