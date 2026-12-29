import Foundation

/// Raw API answers saved on disk so the catalogue can be read without a connection.
/// Anything fetched with an account goes in the `account` scope, which sign-out erases.
public actor OfflineCache {
    public enum Scope: String, Sendable, CaseIterable { case shared, account }

    public struct Entry: Codable, Sendable {
        public let key: String
        public let savedAt: Date
        public let data: Data
    }

    /// Proof of when a request started. Answers that arrive after the scope was erased are dropped,
    /// so a slow response cannot bring back a signed-out person's data.
    public struct Ticket: Sendable { let scope: Scope; let generation: Int }

    private let directory: URL
    private let maxEntries: Int
    private var generation: [Scope: Int] = [:]
    private let now: @Sendable () -> Date

    public init(directory: URL, maxEntries: Int = 300, now: @escaping @Sendable () -> Date = { Date() }) {
        (self.directory, self.maxEntries, self.now) = (directory, maxEntries, now)
    }

    public func ticket(for scope: Scope) -> Ticket { Ticket(scope: scope, generation: generation[scope, default: 0]) }

    public func store(_ data: Data, key: String, ticket: Ticket) {
        guard ticket.generation == generation[ticket.scope, default: 0] else { return }
        let folder = folder(ticket.scope), files = FileManager.default
        let count = (try? files.contentsOfDirectory(atPath: folder.path).count) ?? 0
        if count >= maxEntries { try? files.removeItem(at: folder) }
        try? files.createDirectory(at: folder, withIntermediateDirectories: true)
        guard let encoded = try? JSONEncoder().encode(Entry(key: key, savedAt: now(), data: data)) else { return }
        // A cache that cannot be written is not an error the person needs to see.
        try? encoded.write(to: folder.appendingPathComponent(Self.fileName(key)), options: Self.writeOptions)
    }

    public func entry(key: String, scope: Scope) -> Entry? {
        guard let data = try? Data(contentsOf: folder(scope).appendingPathComponent(Self.fileName(key))),
              let entry = try? JSONDecoder().decode(Entry.self, from: data), entry.key == key else { return nil }
        return entry
    }

    public func erase(_ scope: Scope) {
        generation[scope, default: 0] += 1
        try? FileManager.default.removeItem(at: folder(scope))
    }

    private func folder(_ scope: Scope) -> URL { directory.appendingPathComponent(scope.rawValue, isDirectory: true) }

    private static var writeOptions: Data.WritingOptions {
        #if os(iOS)
        [.atomic, .completeFileProtectionUntilFirstUserAuthentication]
        #else
        [.atomic]
        #endif
    }

    /// FNV-1a. Collisions are harmless because the full key is stored and compared.
    private static func fileName(_ key: String) -> String {
        let hash = key.utf8.reduce(UInt64(0xcbf2_9ce4_8422_2325)) { ($0 ^ UInt64($1)) &* 0x100_0000_01b3 }
        return String(hash, radix: 16) + ".json"
    }
}

/// A value and, when it came from the device instead of the server, when it was saved.
public struct Fetched<Value: Sendable>: Sendable {
    public let value: Value
    public let savedAt: Date?
    public init(_ value: Value, savedAt: Date? = nil) { (self.value, self.savedAt) = (value, savedAt) }
    public func map<Other: Sendable>(_ transform: (Value) throws -> Other) rethrows -> Fetched<Other> { Fetched<Other>(try transform(value), savedAt: savedAt) }
}

/// Reads through the network first and falls back to saved content only when the server cannot be reached.
public struct CachedReader: Sendable {
    public let client: APIClient
    public let cache: OfflineCache
    public init(client: APIClient, cache: OfflineCache) { (self.client, self.cache) = (client, cache) }

    public func get<Value: Decodable & Sendable>(_ endpoint: Endpoint, as type: Value.Type = Value.self) async throws -> Fetched<Value> {
        let key = endpoint.relativeURL, scope: OfflineCache.Scope = client.hasToken ? .account : .shared
        let ticket = await cache.ticket(for: scope)
        do {
            let data = try await client.data(for: endpoint)
            let value: Value = try APIClient.decode(data)
            await cache.store(data, key: key, ticket: ticket)
            return Fetched(value)
        } catch let error as APIError where error.isConnectivity {
            for scope in scope == .account ? [OfflineCache.Scope.account, .shared] : [.shared] {
                if let entry = await cache.entry(key: key, scope: scope), let value: Value = try? APIClient.decode(entry.data) {
                    return Fetched(value, savedAt: entry.savedAt)
                }
            }
            throw error
        }
    }
}
