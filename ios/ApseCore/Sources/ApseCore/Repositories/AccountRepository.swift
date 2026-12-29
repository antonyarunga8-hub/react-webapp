import Foundation

public struct Registration: Encodable, Hashable, Sendable {
    public var name = ""
    public var email = ""
    public var phone: String?
    public var password = ""
    public let client = "ios"
    public init() {}
}

public struct AccountRepository: Sendable {
    let reader: CachedReader
    private var client: APIClient { reader.client }
    public init(reader: CachedReader) { self.reader = reader }

    // MARK: Sign-in

    public func signIn(email: String, password: String, code: String?) async throws -> SignInResult {
        struct Body: Encodable { let email: String; let password: String; let otp: String?; let client = "ios" }
        return try await client.send(.post("auth", "login", body: Body(email: email, password: password, otp: code)).withoutToken())
    }
    public func register(_ registration: Registration) async throws -> SignInResult {
        try await client.send(.post("auth", "register", body: registration).withoutToken())
    }
    public func forgotPassword(email: String) async throws -> String {
        struct Answer: Decodable { let message: String }
        return try await client.send(.post("auth", "forgot-password", body: ["email": email]).withoutToken(), as: Answer.self).message
    }
    public func signOut() async throws { try await client.perform(.post("auth", "logout")) }

    /// Nil when the token is no longer valid: the server answers 200 with no user.
    public func me() async throws -> Fetched<User?> {
        struct Me: Decodable { let user: User? }
        return try await reader.get(.get("me"), as: Me.self).map(\.user)
    }

    // MARK: Profile and security

    public func updateProfile(name: String, phone: String?) async throws {
        // An explicit null removes the phone number, so nil must be written out.
        struct Body: Encodable {
            let name: String; let phone: String?
            enum CodingKeys: CodingKey { case name, phone }
            func encode(to encoder: Encoder) throws {
                var container = encoder.container(keyedBy: CodingKeys.self)
                try container.encode(name, forKey: .name)
                try container.encode(phone, forKey: .phone)
            }
        }
        try await client.perform(.patch("me", body: Body(name: name, phone: phone)))
    }
    public func resendVerification() async throws { try await client.perform(.post("auth", "resend-verification")) }
    public func changePassword(current: String, new: String) async throws {
        try await client.perform(.post("auth", "change-password", body: ["current": current, "password": new]))
    }
    public func sessions() async throws -> [DeviceSession] { try await client.send(.get("me", "sessions"), as: Page<DeviceSession>.self).items }
    public func endSession(_ id: String) async throws { try await client.perform(.delete("me", "sessions", id)) }

    // MARK: Addresses

    public func addresses() async throws -> [Address] { try await client.send(.get("me", "addresses"), as: Page<Address>.self).items }
    public func addAddress(_ draft: AddressDraft, isDefault: Bool) async throws -> Address {
        try await client.send(.post("me", "addresses", body: NewAddress(draft: draft.cleaned, isDefault: isDefault)))
    }
    public func deleteAddress(_ id: String) async throws { try await client.perform(.delete("me", "addresses", id)) }

    // MARK: Notifications

    public func notifications(offset: Int = 0) async throws -> Fetched<NotificationList> {
        try await reader.get(.get("me", "notifications", query: ["offset": String(offset)]))
    }
    public func markRead(_ id: String?) async throws {
        try await client.perform(.post("me", "notifications", "read", body: id.map { ["id": $0] } ?? [:]))
    }
    public func preferences() async throws -> NotificationPreferences { try await client.send(.get("me", "notification-preferences")) }
    public func setPreference(_ channel: NotificationPreferences.Channel, _ topic: NotificationPreferences.Topic, enabled: Bool) async throws {
        struct Body: Encodable { let channel: NotificationPreferences.Channel; let topic: NotificationPreferences.Topic; let enabled: Bool }
        try await client.perform(.put("me", "notification-preferences", body: Body(channel: channel, topic: topic, enabled: enabled)))
    }
    public func registerDevice(pushToken: String) async throws {
        try await client.perform(.post("me", "devices", body: ["token": pushToken, "platform": "ios"]))
    }

    // MARK: Privacy

    public func exportData() async throws -> Data { try await client.data(for: .get("me", "data-export")) }
    public func requestDeletion(password: String, reason: String?) async throws {
        struct Body: Encodable { let password: String; let reason: String? }
        try await client.perform(.post("me", "deletion-request", body: Body(password: password, reason: reason)))
    }

    // MARK: Business account

    public func businessAccount() async throws -> BusinessAccount? {
        struct Answer: Decodable { let account: BusinessAccount? }
        return try await client.send(.get("business-account"), as: Answer.self).account
    }
    public func applyForWholesale(_ application: BusinessApplication) async throws {
        try await client.perform(.post("business-account", body: application))
    }
}

/// The address fields and the default flag sit side by side in one JSON object.
private struct NewAddress: Encodable, Sendable {
    let draft: AddressDraft
    let isDefault: Bool
    private enum Keys: CodingKey { case isDefault }
    func encode(to encoder: Encoder) throws {
        try draft.encode(to: encoder)
        var container = encoder.container(keyedBy: Keys.self)
        try container.encode(isDefault, forKey: .isDefault)
    }
}
