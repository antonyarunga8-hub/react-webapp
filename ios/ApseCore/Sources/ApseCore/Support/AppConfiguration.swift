import Foundation

/// Build-time settings, read from Info.plist (which is filled from the xcconfig files).
public struct AppConfiguration: Sendable, Equatable {
    public let apiBaseURL: URL
    /// The website, used for shared links and for images stored with the site.
    public let webBaseURL: URL
    public let linkHosts: Set<String>

    public enum Problem: Error, Equatable, LocalizedError {
        case missing(String)
        case invalid(String, String)
        case insecure(String)

        public var errorDescription: String? {
            switch self {
            case .missing(let key): "\(key) is not set. Set it in the xcconfig for this build configuration."
            case .invalid(let key, let value): "\(key) is not a valid URL: \(value)"
            case .insecure(let key): "\(key) must use https in release builds."
            }
        }
    }

    public init(values: [String: String], allowsLocalHTTP: Bool) throws {
        func url(_ key: String) throws -> URL {
            let text = (values[key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            // An xcconfig variable that was never defined arrives as an empty string or as "$(NAME)".
            guard !text.isEmpty, !text.hasPrefix("$(") else { throw Problem.missing(key) }
            guard let url = URL(string: text), let scheme = url.scheme?.lowercased(), let host = url.host, !host.isEmpty,
                  ["http", "https"].contains(scheme) else { throw Problem.invalid(key, text) }
            if scheme == "http", !(allowsLocalHTTP && ["localhost", "127.0.0.1"].contains(host)) { throw Problem.insecure(key) }
            return url
        }
        apiBaseURL = try url("APSE_API_URL")
        webBaseURL = try url("APSE_WEB_URL")
        let hosts = [values["APSE_LINK_HOST"], webBaseURL.host].compactMap { $0?.lowercased() }
        linkHosts = Set(hosts.filter { !$0.isEmpty && !$0.hasPrefix("$(") })
    }

    /// Uploaded media lives with the API; older catalogue images live with the website.
    public func assetURL(_ reference: String?) -> URL? {
        guard let reference, !reference.isEmpty else { return nil }
        if reference.hasPrefix("/"), !reference.hasPrefix("//") {
            return URL(string: reference, relativeTo: reference.hasPrefix("/api/") ? apiBaseURL : webBaseURL)?.absoluteURL
        }
        guard let url = URL(string: reference), url.scheme?.lowercased() == "https" else { return nil }
        return url
    }

    public func productURL(slug: String) -> URL { webBaseURL.appendingPathComponent("product-info").appendingPathComponent(slug) }
}
