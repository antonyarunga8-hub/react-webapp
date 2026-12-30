import Foundation

/// One API call, described as data.
public struct Endpoint: Sendable {
    public var method: String
    public var path: [String]
    public var query: [String: String]
    public var body: (any Encodable & Sendable)?
    public var headers: [String: String] = [:]
    /// Sign-in and registration never carry an old token.
    public var sendsToken = true

    private init(_ method: String, _ path: [String], query: [String: String?] = [:], body: (any Encodable & Sendable)? = nil) {
        self.method = method
        self.path = path
        self.query = query.compactMapValues { $0 }
        self.body = body
    }

    public static func get(_ path: String..., query: [String: String?] = [:]) -> Endpoint { Endpoint("GET", path, query: query) }
    public static func post(_ path: String..., body: (any Encodable & Sendable)? = nil) -> Endpoint { Endpoint("POST", path, body: body) }
    public static func put(_ path: String..., body: (any Encodable & Sendable)? = nil) -> Endpoint { Endpoint("PUT", path, body: body) }
    public static func patch(_ path: String..., body: (any Encodable & Sendable)? = nil) -> Endpoint { Endpoint("PATCH", path, body: body) }
    public static func delete(_ path: String...) -> Endpoint { Endpoint("DELETE", path) }

    public func header(_ name: String, _ value: String) -> Endpoint {
        var copy = self
        copy.headers[name] = value
        return copy
    }

    public func withoutToken() -> Endpoint {
        var copy = self
        copy.sendsToken = false
        return copy
    }

    /// Path and query, encoded and in a stable order. Also used as the offline cache key.
    public var relativeURL: String {
        let encodedPath = path.map(Self.encode).joined(separator: "/")
        guard !query.isEmpty else { return encodedPath }
        return encodedPath + "?" + query.sorted { $0.key < $1.key }.map { "\(Self.encode($0.key))=\(Self.encode($0.value))" }.joined(separator: "&")
    }

    /// Encodes everything outside RFC 3986 "unreserved", including `+`, which servers read as a space.
    private static func encode(_ text: String) -> String {
        text.addingPercentEncoding(withAllowedCharacters: unreserved) ?? ""
    }

    private static let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
}
