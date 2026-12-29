import Foundation

/// Where the bearer token lives. The app uses the Keychain; tests use memory.
public protocol TokenStore: Sendable {
    func token() -> String?
    func save(_ token: String) throws
    func clear()
}

public final class MemoryTokenStore: TokenStore, @unchecked Sendable {
    private let lock = NSLock()
    private var value: String?
    public init(_ value: String? = nil) { self.value = value }
    public func token() -> String? { lock.withLock { value } }
    public func save(_ token: String) { lock.withLock { value = token } }
    public func clear() { lock.withLock { value = nil } }
}
