import ApseCore
import SwiftUI

@main
struct ApseShoppingApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @State private var launch = Launch.prepare()

    var body: some Scene {
        WindowGroup {
            switch launch {
            case .ready(let app):
                RootView(app: app, push: delegate.push)
            case .misconfigured(let message):
                ConfigurationProblemView(message: message)
            }
        }
    }
}

/// Builds the app model, or explains exactly which setting is missing.
@MainActor
enum Launch {
    case ready(AppModel)
    case misconfigured(String)

    static func prepare() -> Launch {
        do {
            let storage = try storageDirectory()
            let app = AppModel(configuration: try configuration(), transport: URLSessionTransport(),
                               tokens: KeychainTokenStore.clearedAfterReinstall(storage: storage), storage: storage)
            return .ready(app)
        } catch {
            return .misconfigured(error.localizedDescription)
        }
    }

    static func configuration(bundle: Bundle = .main) throws -> AppConfiguration {
        var values: [String: String] = [:]
        for key in ["APSE_API_URL", "APSE_WEB_URL", "APSE_LINK_HOST"] { values[key] = bundle.object(forInfoDictionaryKey: key) as? String }
        #if DEBUG
        return try AppConfiguration(values: values, allowsLocalHTTP: true)
        #else
        return try AppConfiguration(values: values, allowsLocalHTTP: false)
        #endif
    }

    /// Private to the app and left out of backups: everything here can be fetched again.
    private static func storageDirectory() throws -> URL {
        var folder = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            .appendingPathComponent("ApseShopping", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try folder.setResourceValues(values)
        return folder
    }
}

struct ConfigurationProblemView: View {
    let message: String

    var body: some View {
        ContentUnavailableView {
            Label("This build is not configured", systemImage: "wrench.and.screwdriver")
        } description: {
            Text(message)
        }
    }
}
