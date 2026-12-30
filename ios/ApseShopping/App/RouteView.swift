import ApseCore
import SwiftUI

/// Builds the screen for a route and asks for sign-in first where an account is needed.
struct RouteView: View {
    let route: Route
    let config: AppConfig
    @Environment(AppModel.self) private var app

    var body: some View {
        let services = app.services
        switch route {
        case .product(let slug): ProductDetailView(slug: slug, catalogue: services.catalogue)
        case .products(let title, let query): ProductListView(title: title, query: query, catalogue: services.catalogue)
        case .service(let slug): ServiceDetailView(slug: slug, trade: services.trade)
        default:
            RequiresSignIn { accountPage(services).id(app.accountGeneration) }
        }
    }

    @ViewBuilder private func accountPage(_ services: Services) -> some View {
        switch route {
        case .product, .products, .service: EmptyView()
        case .wishlist: WishlistView()
        case .orders: OrdersView(shop: services.shop)
        case .order(let id): OrderDetailView(orderID: id, services: services, config: config)
        case .payment(let id): PaymentReturnView(paymentID: id, payments: services.payments, config: config)
        case .bookings: BookingsView(trade: services.trade)
        case .booking(let id): BookingDetailView(id: id, trade: services.trade)
        case .quotes: QuoteListView(trade: services.trade)
        case .quote(let id): QuoteDetailView(id: id, trade: services.trade, config: config)
        case .newQuote: QuoteFormView(trade: services.trade, config: config, user: app.session.user)
        case .tickets: TicketsView(support: services.support)
        case .ticket(let id): TicketDetailView(id: id, support: services.support)
        case .notifications: NotificationsView(account: services.account)
        case .invoices: InvoicesView(payments: services.payments, config: config)
        case .business: BusinessAccountView(account: services.account, config: config)
        case .profile: ProfileView(session: app.session, account: services.account)
        case .addresses: AddressesView(account: services.account, config: config)
        case .devices: DevicesView(account: services.account)
        case .preferences: PreferencesView(account: services.account)
        case .privacy: PrivacyView(account: services.account, config: config)
        case .vendorOrders: VendorOrdersView(vendor: services.vendor)
        }
    }
}
