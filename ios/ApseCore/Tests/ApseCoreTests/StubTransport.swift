import Foundation
import Testing
@testable import ApseCore
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Answers requests from a script instead of the network and records what was sent.
final class StubTransport: HTTPTransport, @unchecked Sendable {
    typealias Reply = @Sendable (URLRequest) async throws -> HTTPResponse
    private let lock = NSLock()
    private var replies: [String: [Reply]] = [:]
    private var log: [URLRequest] = []

    /// Queues an answer for "METHOD path". The last answer queued for a route repeats.
    func on(_ route: String, _ reply: @escaping Reply) { lock.withLock { replies[route, default: []].append(reply) } }
    func on(_ route: String, status: Int = 200, json: String) { on(route) { _ in HTTPResponse(status: status, data: Data(json.utf8)) } }
    func on(_ route: String, status: Int = 200, fixture: String) throws {
        let data = try Fixture.data(fixture)
        on(route) { _ in HTTPResponse(status: status, data: data) }
    }
    func on(_ route: String, fails error: any Error & Sendable) { on(route) { _ in throw error } }
    func on(_ route: String, status: Int, code: String, message: String = "Refused.") {
        on(route, status: status, json: #"{"error":{"code":"\#(code)","message":"\#(message)"}}"#)
    }
    func reset(_ route: String) { lock.withLock { replies[route] = nil } }

    var requests: [URLRequest] { lock.withLock { log } }
    func requests(_ route: String) -> [URLRequest] { requests.filter { Self.route($0) == route } }
    func bodies(_ route: String) throws -> [NSDictionary] {
        try requests(route).map { try JSONSerialization.jsonObject(with: $0.httpBody ?? Data()) as! NSDictionary }
    }

    func send(_ request: URLRequest) async throws -> HTTPResponse {
        let route = Self.route(request)
        let reply: Reply? = lock.withLock {
            log.append(request)
            guard let queue = replies[route], let first = queue.first else { return nil }
            if queue.count > 1 { replies[route] = Array(queue.dropFirst()) }
            return first
        }
        guard let reply else { return HTTPResponse(status: 599, data: Data("no stub for \(route)".utf8)) }
        return try await reply(request)
    }

    static func route(_ request: URLRequest) -> String {
        "\(request.httpMethod ?? "GET") \(request.url!.path.replacingOccurrences(of: "/api/v1", with: ""))"
    }
}

enum Fixture {
    static func data(_ name: String) throws -> Data {
        try Data(contentsOf: Bundle.module.url(forResource: "Fixtures", withExtension: nil)!.appendingPathComponent(name + ".json"))
    }
    static func decode<T: Decodable>(_ name: String, as type: T.Type = T.self) throws -> T { try APIClient.decode(try data(name)) }
}

/// A complete set of services on a stub transport and a private temporary folder.
struct TestBench {
    let transport = StubTransport()
    let tokens: MemoryTokenStore
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent("apse-tests-\(UUID().uuidString)")
    let services: Services
    let cache: OfflineCache

    init(token: String? = nil) {
        tokens = MemoryTokenStore(token)
        cache = OfflineCache(directory: folder.appendingPathComponent("OfflineCache"))
        services = Services(baseURL: URL(string: "http://localhost:4000/api/v1")!, transport: transport, tokens: tokens, cache: cache)
    }

    @MainActor func app() throws -> AppModel {
        let configuration = try AppConfiguration(values: ["APSE_API_URL": "http://localhost:4000/api/v1", "APSE_WEB_URL": "http://localhost:4000", "APSE_LINK_HOST": "shop.example"], allowsLocalHTTP: true)
        return AppModel(configuration: configuration, transport: transport, tokens: tokens, storage: folder)
    }

    @MainActor func cart(signedIn: Bool) -> CartModel {
        CartModel(shop: services.shop, store: GuestCartStore(file: folder.appendingPathComponent("guest-cart.json")), isSignedIn: { signedIn })
    }

    /// Everything the app asks for when an account is opened.
    func stubAccount(user: String = "me_buyer") throws {
        try transport.on("GET /me", fixture: user)
        try transport.on("GET /cart", fixture: "cart")
        transport.on("GET /wishlist", json: #"{"product_ids":[]}"#)
        transport.on("POST /cart/merge", status: 204, json: "")
    }
}

/// The API error thrown by `work`, or nil (with a recorded issue) when it threw something else or nothing.
func apiError<T>(_ work: () async throws -> T) async -> APIError? {
    do { _ = try await work() } catch let error as APIError { return error } catch { Issue.record(error); return nil }
    Issue.record("Expected an APIError")
    return nil
}
