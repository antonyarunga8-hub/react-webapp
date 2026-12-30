import Foundation
import Observation

@MainActor @Observable
public final class ProfileViewModel {
    public var name: String
    public var phone: String
    public var currentPassword = ""
    public var newPassword = ""
    public let actions = ActionRunner()
    private let session: SessionModel
    private let account: AccountRepository

    public init(session: SessionModel, account: AccountRepository) {
        (self.session, self.account) = (session, account)
        (name, phone) = (session.user?.name ?? "", session.user?.phone ?? "")
    }

    public var canChangePassword: Bool { !currentPassword.isEmpty && newPassword.count >= 10 && !actions.isRunning }

    public func saveProfile() async {
        await actions.run {
            let phone = phone.trimmingCharacters(in: .whitespacesAndNewlines)
            try await account.updateProfile(name: name.trimmingCharacters(in: .whitespacesAndNewlines), phone: phone.isEmpty ? nil : phone)
            try await session.refreshUser()
            actions.notice = "Your profile was saved."
        }
    }

    public func changePassword() async {
        await actions.run {
            try await account.changePassword(current: currentPassword, new: newPassword)
            (currentPassword, newPassword) = ("", "")
            actions.notice = "Your password was changed. Other devices were signed out."
        }
    }

    public func resendVerification() async {
        await actions.run {
            try await account.resendVerification()
            actions.notice = "If email is set up for this shop, a confirmation link is on its way."
        }
    }
}

@MainActor @Observable
public final class SessionsViewModel {
    public let loader: Loader<[DeviceSession]>
    public let actions = ActionRunner()
    private let account: AccountRepository

    public init(account: AccountRepository) {
        self.account = account
        loader = Loader(live: { try await account.sessions() })
    }

    public func end(_ session: DeviceSession) async {
        if await actions.run({ try await account.endSession(session.id) }) { await loader.load() }
    }
}

@MainActor @Observable
public final class AddressesViewModel {
    public let loader: Loader<[Address]>
    public let actions = ActionRunner()
    public var fields: [String: String] = [:]
    private let account: AccountRepository

    public init(account: AccountRepository) {
        self.account = account
        loader = Loader(live: { try await account.addresses() })
    }

    public func add(_ draft: AddressDraft, isDefault: Bool, market: AppConfig.Market) async -> Bool {
        fields = draft.problems(market: market)
        guard fields.isEmpty else { return false }
        let done = await actions.run { _ = try await account.addAddress(draft, isDefault: isDefault) }
        fields = actions.fields
        if done { await loader.load() }
        return done
    }

    public func delete(_ address: Address) async {
        guard let id = address.id else { return }
        if await actions.run({ try await account.deleteAddress(id) }) { await loader.load() }
    }
}

@MainActor @Observable
public final class NotificationsViewModel {
    public let loader: Loader<NotificationList>
    public let actions = ActionRunner()
    private let account: AccountRepository

    public init(account: AccountRepository) {
        self.account = account
        loader = Loader { try await account.notifications() }
    }

    public func markRead(_ notification: AppNotification) async {
        guard notification.readAt == nil else { return }
        if await actions.run({ try await account.markRead(notification.id) }) { await loader.load() }
    }
    public func markAllRead() async {
        if await actions.run({ try await account.markRead(nil) }) { await loader.load() }
    }
}

@MainActor @Observable
public final class PreferencesViewModel {
    public let loader: Loader<NotificationPreferences>
    public let actions = ActionRunner()
    private let account: AccountRepository

    public init(account: AccountRepository) {
        self.account = account
        loader = Loader(live: { try await account.preferences() })
    }

    /// The switch moves at once and moves back if the server refuses.
    public func set(_ channel: NotificationPreferences.Channel, _ topic: NotificationPreferences.Topic, _ enabled: Bool) async {
        guard let before = loader.value, !actions.isRunning else { return }
        var after = before
        after.set(channel, topic, enabled)
        loader.replace(after)
        if await !actions.run({ try await account.setPreference(channel, topic, enabled: enabled) }) { loader.replace(before) }
    }
}

@MainActor @Observable
public final class PrivacyViewModel {
    public let actions = ActionRunner()
    public private(set) var exportFile: URL?
    public private(set) var deletionRequested = false
    private let account: AccountRepository
    private let directory: URL

    public init(account: AccountRepository, directory: URL = FileManager.default.temporaryDirectory) {
        (self.account, self.directory) = (account, directory)
    }

    /// Writes the export where it can be shared from. Call `discardExport()` when the screen closes.
    public func export() async {
        await actions.run {
            let data = try await account.exportData()
            let file = directory.appendingPathComponent("apseshopping-my-data.json")
            #if os(iOS)
            try data.write(to: file, options: [.atomic, .completeFileProtection])
            #else
            try data.write(to: file, options: .atomic)
            #endif
            exportFile = file
        }
    }

    public func discardExport() {
        if let exportFile { try? FileManager.default.removeItem(at: exportFile) }
        exportFile = nil
    }

    public func requestDeletion(password: String, reason: String) async {
        deletionRequested = await actions.run {
            try await account.requestDeletion(password: password, reason: reason.isEmpty ? nil : reason)
        }
    }
}

@MainActor @Observable
public final class BusinessAccountViewModel {
    public let loader: Loader<BusinessAccount?>
    public let actions = ActionRunner()
    public var application = BusinessApplication()
    private let account: AccountRepository

    public init(account: AccountRepository) {
        self.account = account
        loader = Loader(live: { try await account.businessAccount() })
    }

    /// `value` is itself optional: nil outside means "not loaded", nil inside means "never applied".
    public var current: BusinessAccount? { loader.value ?? nil }
    public var hasLoaded: Bool { loader.value != nil }
    public var canApply: Bool { hasLoaded && (current == nil || current?.status == "rejected") }

    public func apply() async {
        let done = await actions.run {
            var request = application
            request.company = request.company.trimmingCharacters(in: .whitespacesAndNewlines)
            func optional(_ text: String?) -> String? {
                text.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.flatMap { $0.isEmpty ? nil : $0 }
            }
            (request.taxId, request.website) = (optional(request.taxId), optional(request.website))
            (request.city, request.region, request.country) = (optional(request.city), optional(request.region), optional(request.country))
            try await account.applyForWholesale(request)
        }
        if done { await loader.load() }
    }
}
