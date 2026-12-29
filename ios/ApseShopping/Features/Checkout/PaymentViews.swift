import ApseCore
import SwiftUI

/// One online payment: choosing a method and what the server says about it.
/// The screen that shows this must also use `.handlesPayment`.
struct PaymentSection: View {
    let model: PaymentModel
    let config: AppConfig
    var heldUntil: Date?
    @State private var methodKey: String?
    @State private var phone = ""

    private var method: PaymentMethod? { config.onlineMethods.first { $0.key == methodKey } }

    var body: some View {
        Section("Payment") {
            status
            if let message = model.errorMessage { MessageBanner(text: message) }
            if model.canChooseMethod { chooser }
        }
    }

    @ViewBuilder private var status: some View {
        switch model.state {
        case .choosing:
            EmptyView()
        case .starting, .providerPage:
            ProgressView("Opening the payment page")
        case .checking:
            ProgressView("Checking your payment with the provider")
            Text("If you were asked to approve the payment on your phone, do that now.").font(.footnote).foregroundStyle(.secondary)
        case .succeeded:
            Label("Payment received", systemImage: "checkmark.circle.fill").foregroundStyle(.green)
        case .stillPending:
            Label("Not confirmed yet", systemImage: "clock")
            Text("The provider has not confirmed this payment. If you have paid, it can take a few minutes to show here. You do not need to pay again.").font(.footnote)
            Button("Check again") { Task { await model.check() } }
            if model.payment?.redirectUrl != nil { Button("Open the payment page again") { model.reopenProviderPage() } }
        case .failed(let reason):
            Label("Payment not completed", systemImage: "xmark.circle.fill").foregroundStyle(.red)
            Text(reason).font(.footnote)
        case .unknown(let reason):
            Label("We could not check this payment", systemImage: "questionmark.circle")
            Text(reason).font(.footnote)
            Button("Check again") { Task { await model.check() } }
        }
    }

    @ViewBuilder private var chooser: some View {
        if let heldUntil, heldUntil > .now {
            Text("Your items are held until \(heldUntil.formatted(date: .omitted, time: .shortened)).").font(.footnote)
        }
        if config.onlineMethods.isEmpty {
            Text("Online payment is not available at the moment.")
        } else {
            MethodPicker(methods: config.onlineMethods, selection: $methodKey, phone: $phone)
            Button("Pay now") {
                if let method { Task { await model.pay(with: method, phone: phone.filter(\.isNumber)) } }
            }
            .disabled(method == nil || (method?.needsPhone == true && phone.filter(\.isNumber).count < config.market.phoneMinDigits))
        }
    }
}

/// Opened by a payment return link. The link only says which payment to ask about.
struct PaymentReturnView: View {
    @State private var model: PaymentModel
    let config: AppConfig
    @Environment(Navigator.self) private var navigator

    init(paymentID: String, payments: PaymentRepository, config: AppConfig) {
        _model = State(initialValue: PaymentModel(paymentID: paymentID, payments: payments))
        self.config = config
    }

    var body: some View {
        List {
            PaymentSection(model: model, config: config)
            if case .order(let id) = model.subject { Button("View order") { navigator.open(.order(id)) } }
        }
        .navigationTitle("Payment")
        .handlesPayment(model)
        .task { if model.payment == nil { await model.check() } }
    }
}
