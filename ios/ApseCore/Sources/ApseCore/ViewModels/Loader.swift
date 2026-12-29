import Foundation
import Observation

/// Loads one value for a screen and remembers whether it is fresh, saved or missing.
/// Most screens need nothing more than this.
@MainActor @Observable
public final class Loader<Value: Sendable> {
    public private(set) var value: Value?
    /// Set when the value was read from the device because the server could not be reached.
    public private(set) var savedAt: Date?
    public private(set) var isLoading = false
    public var errorMessage: String?

    private let fetch: @Sendable () async throws -> Fetched<Value>
    private var generation = 0

    public init(_ fetch: @escaping @Sendable () async throws -> Fetched<Value>) { self.fetch = fetch }
    public convenience init(live fetch: @escaping @Sendable () async throws -> Value) { self.init { Fetched(try await fetch()) } }

    /// Refreshing keeps the current value on screen until a new one arrives.
    public func load() async {
        generation += 1
        let current = generation
        isLoading = true
        defer { if current == generation { isLoading = false } }
        do {
            let result = try await fetch()
            guard current == generation else { return }
            (value, savedAt, errorMessage) = (result.value, result.savedAt, nil)
        } catch {
            guard current == generation else { return }
            errorMessage = error.userMessage
        }
    }

    public func loadIfNeeded() async { if value == nil { await load() } }

    /// Shows a value the server has just returned from an action.
    public func replace(_ newValue: Value) {
        generation += 1
        (value, savedAt, errorMessage, isLoading) = (newValue, nil, nil, false)
    }
}

/// Runs the buttons on a screen: one at a time, with the server's message when something is refused.
@MainActor @Observable
public final class ActionRunner {
    public private(set) var isRunning = false
    public var errorMessage: String?
    public var fields: [String: String] = [:]
    public var notice: String?
    public init() {}

    @discardableResult
    public func run(_ work: @MainActor () async throws -> Void) async -> Bool {
        guard !isRunning else { return false }
        (isRunning, errorMessage, fields, notice) = (true, nil, [:], nil)
        defer { isRunning = false }
        do {
            try await work()
            return true
        } catch {
            errorMessage = error.userMessage
            fields = (error as? APIError)?.serverError?.fields ?? [:]
            return false
        }
    }
}
