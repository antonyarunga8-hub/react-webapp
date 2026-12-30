import ApseCore
import Observation
import SwiftUI

enum AppTab: Hashable { case home, search, services, cart, account }

enum Route: Hashable {
    case product(String)
    case products(title: String, query: ProductQuery)
    case service(String)
    case wishlist
    case orders
    case order(String)
    case payment(String)
    case bookings
    case booking(String)
    case quotes
    case quote(String)
    case newQuote
    case tickets
    case ticket(String)
    case notifications
    case invoices
    case business
    case profile
    case addresses
    case devices
    case preferences
    case privacy
    case vendorOrders
}

/// Which tab is showing and what is open in each.
@MainActor @Observable
final class Navigator {
    var tab: AppTab = .home
    var paths: [AppTab: [Route]] = [:]
    var isShowingSignIn = false
    var searchText = ""

    func path(for tab: AppTab) -> Binding<[Route]> {
        Binding(get: { self.paths[tab] ?? [] }, set: { self.paths[tab] = $0 })
    }

    func open(_ route: Route) { paths[tab, default: []].append(route) }

    func show(_ newTab: AppTab, _ routes: [Route] = []) {
        tab = newTab
        paths[newTab] = routes
    }

    func follow(_ link: DeepLink) {
        switch link {
        case .home: show(.home)
        case .cart: show(.cart)
        case .services: show(.services)
        case .search(let text):
            searchText = text
            show(.search)
        case .product(let id): open(.product(id))
        case .category(let slug): open(.products(title: slug.replacingOccurrences(of: "-", with: " ").capitalized, query: ProductQuery(category: slug)))
        case .service(let slug): show(.services, [.service(slug)])
        case .wishlist: show(.account, [.wishlist])
        case .orders: show(.account, [.orders])
        case .order(let id): show(.account, [.orders, .order(id)])
        case .bookings: show(.account, [.bookings])
        case .payment(let id): show(.account, [.orders, .payment(id)])
        case .rfq(let id): show(.account, [.quotes, .quote(id)])
        case .ticket(let id): show(.account, [.tickets, .ticket(id)])
        }
    }

    /// Account pages must not stay open for the next person.
    func closeAccountPages() {
        for tab in [AppTab.account, .cart] { paths[tab] = [] }
    }
}
