import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Sends requests with the bearer token, decodes answers and reports an ended session.
public actor APIClient {
    public nonisolated let baseURL: URL
    private let transport: any HTTPTransport
    private let tokens: any TokenStore
    private var onUnauthorized: (@Sendable (_ rejectedToken: String) async -> Void)?

    public init(baseURL: URL, transport: any HTTPTransport, tokens: any TokenStore) {
        (self.baseURL, self.transport, self.tokens) = (baseURL, transport, tokens)
    }

    /// Called when the server no longer accepts the stored token.
    public func setUnauthorizedHandler(_ handler: @escaping @Sendable (String) async -> Void) { onUnauthorized = handler }

    public nonisolated var hasToken: Bool { tokens.token() != nil }

    public func send<Response: Decodable & Sendable>(_ endpoint: Endpoint, as type: Response.Type = Response.self) async throws -> Response {
        try Self.decode(try await data(for: endpoint))
    }

    /// For calls whose answer is empty or not needed.
    public func perform(_ endpoint: Endpoint) async throws { _ = try await data(for: endpoint) }

    public func data(for endpoint: Endpoint) async throws -> Data {
        let token = endpoint.sendsToken ? tokens.token() : nil
        let response = try await transport.send(try request(for: endpoint, token: token))
        guard !(200..<300).contains(response.status) else { return response.data }
        let error = Self.serverError(response)
        // A wrong password is also a 401, so the code decides whether the session itself has ended.
        if response.status == 401, error.code == "unauthenticated", let token { await onUnauthorized?(token) }
        throw APIError.server(error)
    }

    private func request(for endpoint: Endpoint, token: String?) throws -> URLRequest {
        let base = baseURL.absoluteString
        guard let url = URL(string: (base.hasSuffix("/") ? base : base + "/") + endpoint.relativeURL) else {
            throw APIError.unreadableResponse("Bad URL for \(endpoint.path)")
        }
        var request = URLRequest(url: url)
        request.httpMethod = endpoint.method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body = endpoint.body {
            request.httpBody = try JSONCoding.encoder().encode(body)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        for (name, value) in endpoint.headers { request.setValue(value, forHTTPHeaderField: name) }
        return request
    }

    static func decode<Response: Decodable>(_ data: Data) throws -> Response {
        do { return try JSONCoding.decoder().decode(Response.self, from: data) }
        catch { throw APIError.unreadableResponse(String(describing: error)) }
    }

    private static func serverError(_ response: HTTPResponse) -> ServerError {
        struct Envelope: Decodable {
            struct Body: Decodable { let code: String; let message: String; let fields: [String: String]? }
            let error: Body
        }
        if let body = try? JSONCoding.decoder().decode(Envelope.self, from: response.data).error {
            return ServerError(status: response.status, code: body.code, message: body.message, fields: body.fields ?? [:])
        }
        return ServerError(status: response.status, code: "http_\(response.status)", message: "The service is not available right now. Try again in a moment.")
    }
}

public enum JSONCoding {
    public static func decoder() -> JSONDecoder {
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        decoder.dateDecodingStrategy = .custom { decoder in
            let container = try decoder.singleValueContainer()
            let text = try container.decode(String.self)
            guard let date = APIDate.parse(text) else {
                throw DecodingError.dataCorruptedError(in: container, debugDescription: "Not a timestamp: \(text)")
            }
            return date
        }
        return decoder
    }

    public static func encoder() -> JSONEncoder {
        let encoder = JSONEncoder()
        encoder.keyEncodingStrategy = .convertToSnakeCase
        encoder.outputFormatting = .sortedKeys
        encoder.dateEncodingStrategy = .custom { date, encoder in
            var container = encoder.singleValueContainer()
            try container.encode(APIDate.string(from: date))
        }
        return encoder
    }
}
