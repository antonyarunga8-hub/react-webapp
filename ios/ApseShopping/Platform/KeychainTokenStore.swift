import ApseCore
import Foundation
import Security

/// Keeps the bearer token in the Keychain. It never leaves this device: not in backups, not through iCloud.
struct KeychainTokenStore: TokenStore {
    struct Failure: LocalizedError {
        let status: OSStatus
        var errorDescription: String? { "Your sign-in could not be stored securely on this device (error \(status))." }
    }

    var service = Bundle.main.bundleIdentifier ?? "ApseShopping"
    private let account = "session-token"

    init(service: String? = nil) {
        if let service { self.service = service }
    }

    private var query: [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: account]
    }

    func token() -> String? {
        var search = query
        search[kSecReturnData] = true
        search[kSecMatchLimit] = kSecMatchLimitOne
        var found: CFTypeRef?
        guard SecItemCopyMatching(search as CFDictionary, &found) == errSecSuccess, let data = found as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    func save(_ token: String) throws {
        let values: [CFString: Any] = [
            kSecValueData: Data(token.utf8),
            kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        var status = SecItemUpdate(query as CFDictionary, values as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(query.merging(values) { $1 } as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw Failure(status: status) }
    }

    func clear() { SecItemDelete(query as CFDictionary) }

    /// Keychain items outlive the app. A marker file does not, so its absence means a fresh install,
    /// and a token left by an earlier one (perhaps another owner's) is removed.
    static func clearedAfterReinstall(storage: URL) -> KeychainTokenStore {
        let store = KeychainTokenStore(), marker = storage.appendingPathComponent("installed")
        if !FileManager.default.fileExists(atPath: marker.path) {
            store.clear()
            FileManager.default.createFile(atPath: marker.path, contents: nil)
        }
        return store
    }
}
