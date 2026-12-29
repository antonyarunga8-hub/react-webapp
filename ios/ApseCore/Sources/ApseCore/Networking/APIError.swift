import Foundation

public struct ServerError: Error, Equatable, Sendable {
    public let status: Int
    public let code: String
    public let message: String
    /// Messages keyed by the request field they belong to, for example `address.postal_code`.
    public let fields: [String: String]

    public init(status: Int, code: String, message: String, fields: [String: String] = [:]) {
        (self.status, self.code, self.message, self.fields) = (status, code, message, fields)
    }
}

public enum APIError: Error, Equatable, Sendable {
    case offline
    case timedOut
    /// TLS or other transport trouble that is not simply being offline.
    case transport(String)
    case server(ServerError)
    case unreadableResponse(String)

    /// The device could not reach the server, so saved content may be shown instead.
    public var isConnectivity: Bool {
        switch self {
        case .offline, .timedOut, .transport: true
        case .server(let error): [502, 503, 504].contains(error.status)
        case .unreadableResponse: false
        }
    }

    /// The server may have acted on the request even though no clear answer arrived.
    /// Only a client error (4xx) proves that nothing happened.
    public var leavesOutcomeUnknown: Bool {
        if case .server(let error) = self { return error.status >= 500 }
        return true
    }

    public var serverError: ServerError? {
        if case .server(let error) = self { return error }
        return nil
    }

    public var code: String? { serverError?.code }

    public var message: String {
        switch self {
        case .offline: "You appear to be offline. Check your connection and try again."
        case .timedOut: "The server took too long to answer. Try again."
        case .transport: "We could not make a secure connection to the server. Try again."
        case .server(let error): error.message
        case .unreadableResponse: "We could not read the server's answer. Update the app if this keeps happening."
        }
    }
}

extension Error {
    /// Text for the person using the app; nil when the work was simply cancelled.
    public var userMessage: String? {
        if self is CancellationError { return nil }
        if let error = self as? APIError { return error.message }
        return (self as? LocalizedError)?.errorDescription ?? "Something went wrong. Try again."
    }

    public var apiCode: String? { (self as? APIError)?.code }
}
