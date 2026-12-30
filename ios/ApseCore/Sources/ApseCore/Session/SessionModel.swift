import Foundation
import Observation

/// Who is signed in. The only place that writes or clears the token.
@MainActor @Observable
public final class SessionModel {
    public enum State: Equatable, Sendable {
        case restoring
        case guest
        case signedIn(User)
    }

    public private(set) var state: State = .restoring
    /// Shown once after the server ended the session.
    public var endedNotice: String?

    private let account: AccountRepository
    private let tokens: any TokenStore
    private let cache: OfflineCache
    @ObservationIgnored var onSignedIn: (@MainActor () async -> Void)?
    @ObservationIgnored var onSignedOut: (@MainActor () -> Void)?

    public init(services: Services) {
        (account, tokens, cache) = (services.account, services.tokens, services.cache)
    }

    public var user: User? {
        if case .signedIn(let user) = state { return user }
        return nil
    }
    public var isSignedIn: Bool { user != nil }

    /// Works offline: the last known profile is used until the server can be asked.
    public func restore() async {
        guard let token = tokens.token() else { state = .guest; return }
        do {
            if let user = try await account.me().value {
                state = .signedIn(user)
                await onSignedIn?()
            } else {
                await expire(rejectedToken: token)
            }
        } catch {
            // The token is kept: a failed request says nothing about whether it is still valid.
            if state == .restoring { state = .guest }
        }
    }

    /// A token is stored but the profile could not be loaded yet, for example after a cold start offline.
    public var needsRestore: Bool { state == .guest && tokens.token() != nil }

    public func signIn(email: String, password: String, code: String? = nil) async throws {
        try await adopt(try await account.signIn(email: email, password: password, code: code))
    }

    public func register(_ registration: Registration) async throws {
        try await adopt(try await account.register(registration))
    }

    private func adopt(_ result: SignInResult) async throws {
        await cache.erase(.account)
        try tokens.save(result.token)
        do {
            guard let user = try await account.me().value else { throw APIError.unreadableResponse("No user after sign-in") }
            endedNotice = nil
            state = .signedIn(user)
        } catch {
            tokens.clear()
            throw error
        }
        await onSignedIn?()
    }

    public func refreshUser() async throws {
        if let user = try await account.me().value { state = .signedIn(user) }
    }

    /// Always succeeds on this device, even when the server cannot be told.
    public func signOut() async {
        try? await account.signOut()
        await forget()
    }

    /// The server rejected `rejectedToken`. Ignored when a newer sign-in has already replaced it.
    func expire(rejectedToken: String) async {
        guard tokens.token() == rejectedToken else { return }
        await forget()
        endedNotice = "Your session has ended. Sign in again to continue."
    }

    private func forget() async {
        tokens.clear()
        state = .guest
        onSignedOut?()
        await cache.erase(.account)
    }
}
