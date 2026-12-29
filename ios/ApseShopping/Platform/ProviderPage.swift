import Accessibility
import ApseCore
import AuthenticationServices
import SwiftUI

/// Opens the payment provider's own page in a system browser sheet whenever the payment asks for it,
/// then hands back to the model, which asks the server what happened.
///
/// However the sheet closes (a return link, "Cancel" or an error) the next step is the same:
/// nothing about closing it says whether money moved.
///
/// Attach it to a whole screen. On a list section SwiftUI would repeat it for every row.
private struct PaymentHandler: ViewModifier {
    let model: PaymentModel?
    let onSettled: () async -> Void
    @Environment(\.webAuthenticationSession) private var webSession

    func body(content: Content) -> some View {
        content.task(id: pageURL) {
            guard let model, let url = pageURL else { return }
            _ = try? await webSession.authenticate(using: url, callbackURLScheme: DeepLink.scheme, preferredBrowserSession: .ephemeral)
            // A separate task: this one is cancelled as soon as the model leaves the provider page.
            Task { await model.providerPageClosed() }
        }
        .onChange(of: model?.state) { _, state in
            switch state {
            case .succeeded:
                announce("Payment received")
                Task { await onSettled() }
            case .failed: announce("Payment not completed")
            case .stillPending: announce("Payment not confirmed yet")
            default: break
            }
        }
    }

    private var pageURL: URL? {
        if case .providerPage(let url) = model?.state { return url }
        return nil
    }

    private func announce(_ text: String) { AccessibilityNotification.Announcement(text).post() }
}

extension View {
    func handlesPayment(_ model: PaymentModel?, onSettled: @escaping () async -> Void = {}) -> some View {
        modifier(PaymentHandler(model: model, onSettled: onSettled))
    }
}
