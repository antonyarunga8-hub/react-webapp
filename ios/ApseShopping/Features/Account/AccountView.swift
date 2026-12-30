import ApseCore
import SwiftUI

struct AccountView: View {
    @Environment(AppModel.self) private var app
    @Environment(Navigator.self) private var navigator
    @State private var isSigningOut = false

    var body: some View {
        List {
            if let user = app.session.user { signedIn(user) } else { guest }
            Section("Help") {
                link("Support", "questionmark.bubble", .tickets)
                if let contact = app.config.value?.contact {
                    if let mail = URL(string: "mailto:\(contact.email)") { Link(contact.email, destination: mail) }
                    if let phone = URL(string: "tel:\(contact.phone.filter { $0.isNumber || $0 == "+" })") { Link(contact.phone, destination: phone) }
                    Text(contact.address).font(.footnote)
                }
            }
        }
        .navigationTitle("Account")
    }

    private var guest: some View {
        Section {
            Text("Sign in to order, follow deliveries and save products.")
            Button("Sign in or create an account") { navigator.isShowingSignIn = true }.buttonStyle(.primary).plainRow()
        }
    }

    @ViewBuilder private func signedIn(_ user: User) -> some View {
        Section {
            VStack(alignment: .leading) {
                Text(user.name).font(.title3.bold())
                Text(user.email).font(.subheadline).foregroundStyle(.secondary)
            }
            .accessibilityElement(children: .combine)
            if !user.emailVerified { Text("Your email address is not confirmed yet.").font(.footnote) }
        }
        Section("Shopping") {
            link("Orders", "shippingbox", .orders)
            link("Wishlist", "heart", .wishlist)
            link("Bookings", "calendar", .bookings)
            link("Notifications", "bell", .notifications)
        }
        Section("Business") {
            link("Quotation requests", "doc.text", .quotes)
            link("Invoices", "doc.plaintext", .invoices)
            link("Wholesale", "building.2", .business)
            if app.canUseWholesale { ChannelMenu() }
        }
        if app.isVendor {
            Section("Selling") { link("Orders to fulfil", "tray.full", .vendorOrders) }
        }
        Section("Settings") {
            link("Profile and password", "person.text.rectangle", .profile)
            link("Addresses", "house", .addresses)
            link("Notification settings", "bell.badge", .preferences)
            link("Signed-in devices", "iphone", .devices)
            link("Privacy", "hand.raised", .privacy)
        }
        Section {
            Button("Sign out", role: .destructive) {
                isSigningOut = true
                Task { await app.session.signOut(); isSigningOut = false }
            }
            .disabled(isSigningOut)
        }
    }

    private func link(_ title: String, _ icon: String, _ route: Route) -> some View {
        NavigationLink(value: route) { Label(title, systemImage: icon) }
    }
}
