import ApseCore
import SwiftUI

extension Color {
    /// #1A1A2E, behind the white logo.
    static let brandDark = Color("BrandDark")
    /// #0F3460
    static let brandNavy = Color("BrandNavy")
    /// #2E6DCE in light and dark mode, so white text on it always has enough contrast.
    static let brandFill = Color("BrandFill")
}

/// The main action on a screen.
struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .multilineTextAlignment(.center)
            .foregroundStyle(.white)
            .padding(.vertical, 14)
            .padding(.horizontal)
            .frame(maxWidth: .infinity, minHeight: 48)
            .background(isEnabled ? Color.brandFill : Color.gray, in: RoundedRectangle(cornerRadius: 12))
            .opacity(configuration.isPressed ? 0.8 : 1)
    }
}

extension ButtonStyle where Self == PrimaryButtonStyle {
    static var primary: PrimaryButtonStyle { PrimaryButtonStyle() }
}

extension Status.Tone {
    var color: Color {
        switch self {
        case .neutral: .secondary
        case .progress: .accentColor
        case .positive: .green
        case .warning: .orange
        case .negative: .red
        }
    }
}
