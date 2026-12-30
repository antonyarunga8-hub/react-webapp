import Foundation

/// Places inside the app that a universal link, an `apse://` link or a notification can open.
public enum DeepLink: Hashable, Sendable {
    case home
    case product(String)
    case category(String)
    case service(String)
    case services
    case orders
    case order(String)
    case bookings
    case payment(String)
    case rfq(String)
    case ticket(String)
    case cart
    case wishlist
    case search(String)

    public static let scheme = "apse"

    /// - Parameter hosts: web hosts this app is associated with. Links to any other host are refused.
    public init?(url: URL, hosts: Set<String>) {
        guard let parts = URLComponents(url: url, resolvingAgainstBaseURL: true) else { return nil }
        var segments = parts.path.split(separator: "/").map(String.init)
        switch parts.scheme?.lowercased() {
        case Self.scheme:
            // apse://order/1 puts the first segment in the host position.
            if let host = parts.host, !host.isEmpty { segments.insert(host, at: 0) }
        case "https":
            guard let host = parts.host?.lowercased(), hosts.contains(host) else { return nil }
        default:
            return nil
        }
        self.init(segments: segments, query: parts.queryItems ?? [])
    }

    /// Reads a site-relative link, as stored on notifications and banners.
    public init?(path: String) {
        guard path.hasPrefix("/"), !path.hasPrefix("//"), let parts = URLComponents(string: path), parts.host == nil else { return nil }
        self.init(segments: parts.path.split(separator: "/").map(String.init), query: parts.queryItems ?? [])
    }

    private init?(segments: [String], query: [URLQueryItem]) {
        func value(_ name: String) -> String? { query.first { $0.name == name }?.value }
        func identifier(_ index: Int) -> String? { segments.indices.contains(index) ? Self.identifier(segments[index]) : nil }

        switch (segments.first, segments.count) {
        case (nil, _): self = .home
        case ("product-info", 2):
            guard let id = identifier(1) else { return nil }
            self = .product(id)
        case ("category", 2):
            guard let slug = identifier(1) else { return nil }
            self = .category(slug)
        case ("services", 1): self = .services
        case ("services", 2):
            guard let slug = identifier(1) else { return nil }
            self = .service(slug)
        case ("my-orders", 1):
            if let order = value("order").flatMap(Self.identifier) { self = .order(order) }
            else if value("tab") == "bookings" { self = .bookings }
            else { self = .orders }
        case ("payment", 3) where segments[1] == "return":
            guard let id = identifier(2), UUID(uuidString: id) != nil else { return nil }
            self = .payment(id)
        case ("rfq", 2):
            guard let id = identifier(1) else { return nil }
            self = .rfq(id)
        case ("support", 2):
            guard let id = identifier(1) else { return nil }
            self = .ticket(id)
        case ("view-cart", 1): self = .cart
        case ("wishlist", 1): self = .wishlist
        case ("search", 1): self = .search(String((value("q") ?? "").prefix(100)))
        default: return nil
        }
    }

    /// Link content is untrusted, so only plain identifiers are passed on to the API.
    private static func identifier(_ text: String) -> String? {
        let allowed = text.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") }
        return allowed && (1...120).contains(text.count) ? text : nil
    }

    /// Whether the destination needs an account.
    public var requiresSignIn: Bool {
        switch self {
        case .orders, .order, .bookings, .payment, .rfq, .ticket, .wishlist: true
        default: false
        }
    }
}
