import ApseCore
import SwiftUI

struct CartView: View {
    @State private var checkout: CheckoutViewModel?
    @Environment(AppModel.self) private var app
    @Environment(Navigator.self) private var navigator

    private var cart: CartModel { app.cart }

    var body: some View {
        List {
            if let message = cart.errorMessage { MessageBanner(text: message).plainRow() }
            if let quote = cart.quote, !quote.isEmpty {
                problems(quote)
                ForEach(quote.groups) { group in
                    Section("Sold by \(group.vendorName)") {
                        ForEach(group.lines) { CartLineRow(line: $0) }
                        LabeledContent("Delivery") { Price(group.shippingMinor, currency: quote.currency) }
                    }
                }
                PromoSection()
                Section { TotalsRows(quote: quote) }
                checkoutSection(quote)
            } else if cart.isWorking {
                ProgressView("Loading").frame(maxWidth: .infinity).plainRow()
            } else if cart.count > 0 {
                // Items are safe on the device, but only the server can price them.
                EmptyRow(title: "\(cart.count) items waiting", icon: "cart", message: "Connect to the internet to see prices and check out.")
            } else if cart.errorMessage == nil {
                EmptyRow(title: "Your cart is empty", icon: "cart", message: "Products you add will appear here.")
            }
        }
        .navigationTitle("Cart")
        .toolbar { if app.canUseWholesale { ToolbarItem(placement: .topBarTrailing) { ChannelMenu() } } }
        .task { await cart.refresh() }
        .refreshable { await cart.refresh() }
        .sheet(item: $checkout, onDismiss: { Task { await cart.refresh() } }) { CheckoutView(model: $0) }
    }

    @ViewBuilder private func problems(_ quote: CartQuote) -> some View {
        if !quote.problems.isEmpty {
            Section("Needs your attention") {
                ForEach(quote.problems) { problem in
                    VStack(alignment: .leading, spacing: 8) {
                        Label(problem.message, systemImage: "exclamationmark.triangle.fill")
                        HStack {
                            if let available = problem.available, available > 0 {
                                Button("Change to \(available)") { set(problem.variantId, available) }
                            }
                            if let moq = problem.moq { Button("Change to \(moq)") { set(problem.variantId, moq) } }
                            Button("Remove", role: .destructive) { set(problem.variantId, 0) }
                        }
                        .buttonStyle(.bordered)
                        .disabled(cart.isWorking)
                    }
                }
            }
        }
    }

    private func set(_ variantID: String, _ quantity: Int) { Task { await cart.setQuantity(of: variantID, to: quantity) } }

    private func checkoutSection(_ quote: CartQuote) -> some View {
        Section {
            Button(app.session.isSignedIn ? "Check out" : "Sign in to check out") {
                if !app.session.isSignedIn { navigator.isShowingSignIn = true }
                else if let config = app.config.value {
                    checkout = CheckoutViewModel(config: config, services: app.services, cart: cart, user: app.session.user)
                }
            }
            .buttonStyle(.primary)
            .disabled(!quote.canCheckOut || cart.isWorking)
            .plainRow()
        } footer: {
            Text("Prices and stock are checked again when you place the order.")
        }
    }
}

struct CartLineRow: View {
    let line: CartQuote.Line
    @Environment(AppModel.self) private var app
    @Environment(Navigator.self) private var navigator

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            RemoteImage(reference: line.imageUrl, emoji: line.emoji).frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 8))
            VStack(alignment: .leading, spacing: 6) {
                Button(line.name) { navigator.open(.product(line.slug)) }.buttonStyle(.borderless).font(.subheadline.weight(.semibold))
                if let variant = line.variant, variant != "Standard" { Text(variant).font(.caption).foregroundStyle(.secondary) }
                HStack { Price(line.unitMinor); Text("each") }.font(.caption).foregroundStyle(.secondary)
                Stepper("Quantity \(line.qty)", value: Binding(get: { line.qty }, set: { change(to: $0) }), in: 0...100_000)
                    .font(.subheadline)
                    .disabled(app.cart.isWorking)
                Price(line.lineMinor).font(.headline)
            }
        }
        .swipeActions { Button("Remove", role: .destructive) { change(to: 0) } }
    }

    private func change(to quantity: Int) { Task { await app.cart.setQuantity(of: line.variantId, to: quantity) } }
}

private struct PromoSection: View {
    @State private var code = ""
    @Environment(AppModel.self) private var app

    var body: some View {
        Section("Promotion code") {
            if let promotion = app.cart.quote?.promotion {
                HStack {
                    Label("\(promotion.code): \(promotion.name)", systemImage: "tag.fill")
                    Spacer()
                    Button("Remove") { Task { code = ""; await app.cart.applyPromo("") } }
                }
            } else {
                HStack {
                    TextField("Code", text: $code).textInputAutocapitalization(.characters).autocorrectionDisabled()
                    Button("Apply") { Task { await app.cart.applyPromo(code) } }.disabled(code.isEmpty || app.cart.isWorking)
                }
                FieldError(app.cart.promoError)
            }
        }
    }
}

struct TotalsRows: View {
    let quote: CartQuote

    var body: some View {
        LabeledContent("Items") { Price(quote.subtotalMinor, currency: quote.currency) }
        if quote.discountMinor > 0 { LabeledContent("Discount") { Price(-quote.discountMinor, currency: quote.currency) } }
        LabeledContent("Delivery") { Price(quote.shippingMinor, currency: quote.currency) }
        if quote.taxRateConfigured == true { LabeledContent("Includes \(quote.taxLabel ?? "tax")") { Price(quote.taxMinor, currency: quote.currency) } }
        LabeledContent { Price(quote.totalMinor, currency: quote.currency) } label: { Text("Total") }.font(.headline)
    }
}

/// Switches a verified business account between retail and wholesale.
struct ChannelMenu: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        Picker("Prices", selection: Binding(get: { app.channel }, set: { channel in Task { await app.use(channel) } })) {
            Text("Retail").tag(Channel.retail)
            Text("Wholesale").tag(Channel.wholesale)
        }
        .pickerStyle(.menu)
    }
}
