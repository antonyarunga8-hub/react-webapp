import ApseCore
import Observation
import UIKit
@preconcurrency import UserNotifications

/// Turns an APNs device token into the token the server can send to. The server sends through
/// Firebase Cloud Messaging, so this needs the owner's Firebase project. See ios/README.md, "Push notifications".
protocol PushTokenProvider: Sendable {
    func serverToken(forAPNsToken token: Data) async throws -> String
}

/// Registers this device for push, or says plainly that this build cannot.
@MainActor @Observable
final class PushRegistrar {
    enum State: Equatable {
        /// No Firebase provider in this build. Nothing is asked of the customer.
        case notConfigured
        case off
        case denied
        case registering
        case registered
        case failed(String)
    }

    private(set) var state: State = .notConfigured

    private let provider: (any PushTokenProvider)?
    private var account: AccountRepository?
    private var openLink: (@MainActor (DeepLink) -> Void)?
    private var waitingLink: DeepLink?
    private var isSignedIn = false
    private var serverToken: String?
    @ObservationIgnored private let responder = NotificationResponder()

    /// Pass a provider here once Firebase has been set up.
    init(provider: (any PushTokenProvider)? = nil) {
        self.provider = provider
        if provider != nil { state = .off }
    }

    func start() {
        guard provider != nil else { return }
        responder.onOpen = { [weak self] link in self?.open(link) }
        UNUserNotificationCenter.current().delegate = responder
    }

    func connect(account: AccountRepository, openLink: @escaping @MainActor (DeepLink) -> Void) {
        (self.account, self.openLink) = (account, openLink)
        if let waitingLink { openLink(waitingLink) }
        waitingLink = nil
    }

    /// A tap can launch the app before its first screen exists.
    private func open(_ link: DeepLink) {
        if let openLink { openLink(link) } else { waitingLink = link }
    }

    /// Follows the session. Permission is only ever requested by `enable()`, from a button.
    func sync(isSignedIn: Bool) async {
        self.isSignedIn = isSignedIn
        guard provider != nil else { return }
        guard isSignedIn else {
            // The server has no way to forget a device, so stop delivery on this side.
            UIApplication.shared.unregisterForRemoteNotifications()
            (serverToken, state) = (nil, .off)
            return
        }
        switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
        case .authorized, .provisional, .ephemeral: register()
        case .denied: state = .denied
        default: state = .off
        }
    }

    func enable() async {
        guard provider != nil else { return }
        do {
            if try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound]) { register() }
            else { state = .denied }
        } catch {
            state = .failed(error.localizedDescription)
        }
    }

    private func register() {
        state = .registering
        UIApplication.shared.registerForRemoteNotifications()
    }

    func received(apnsToken: Data) async {
        guard let provider, let account, isSignedIn else { return }
        do {
            let token = try await provider.serverToken(forAPNsToken: apnsToken)
            if token != serverToken { try await account.registerDevice(pushToken: token) }
            (serverToken, state) = (token, .registered)
        } catch {
            state = .failed(error.userMessage ?? "Push notifications could not be turned on.")
        }
    }

    func registrationFailed(_ error: any Error) {
        if provider != nil { state = .failed(error.localizedDescription) }
    }
}

/// Completion handlers rather than `async`: UIKit expects them to be called on the main thread it used.
private final class NotificationResponder: NSObject, UNUserNotificationCenterDelegate, @unchecked Sendable {
    // Set once on the main actor before the delegate is installed.
    @MainActor var onOpen: (@MainActor (DeepLink) -> Void)?

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list, .sound])
    }

    /// Opens the linked page. The server does not send a link yet, so this usually opens the orders list.
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let path = response.notification.request.content.userInfo["link"] as? String
        let link = path.flatMap(DeepLink.init(path:)) ?? .orders
        Task { @MainActor in onOpen?(link) }
        completionHandler()
    }
}
