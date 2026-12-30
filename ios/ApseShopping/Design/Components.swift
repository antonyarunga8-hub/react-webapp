import ApseCore
import SwiftUI

/// Money in the shop's currency and locale.
struct Price: View {
    let minor: Int
    var currency: String?
    @Environment(AppModel.self) private var app

    init(_ minor: Int, currency: String? = nil) { (self.minor, self.currency) = (minor, currency) }

    var body: some View { Text(app.money?.string(minor, currency: currency) ?? "") }
}

/// The word carries the meaning; the colour only supports it.
struct StatusBadge: View {
    let status: Status

    var body: some View {
        Text(status.label)
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(status.tone.color.opacity(0.16), in: Capsule())
            .overlay(Capsule().strokeBorder(status.tone.color.opacity(0.5)))
            .accessibilityLabel("Status: \(status.label)")
    }
}

struct Rating: View {
    let average: Double?
    let count: Int

    /// Nothing is shown until there are real reviews.
    var body: some View {
        if let average, count > 0 {
            Label("\(average.formatted(.number.precision(.fractionLength(1)))) (\(count))", systemImage: "star.fill")
                .font(.caption)
                .foregroundStyle(.secondary)
                .accessibilityLabel("Rated \(average.formatted(.number.precision(.fractionLength(1)))) out of 5 from \(count) reviews")
        }
    }
}

struct MessageBanner: View {
    enum Kind { case error, info }
    let text: String
    var kind: Kind = .error

    var body: some View {
        Label(text, systemImage: kind == .error ? "exclamationmark.triangle.fill" : "info.circle.fill")
            .font(.subheadline)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(12)
            .background((kind == .error ? Color.red : Color.accentColor).opacity(0.12), in: RoundedRectangle(cornerRadius: 10))
            .accessibilityElement(children: .combine)
    }
}

/// Shown whenever a screen is reading from the device.
struct SavedNotice: View {
    let savedAt: Date?

    var body: some View {
        if let savedAt {
            MessageBanner(text: "You are offline. This was saved \(savedAt.formatted(date: .abbreviated, time: .shortened)); prices and stock may have changed. Buying needs a connection.", kind: .info)
        }
    }
}

struct ActionMessages: View {
    let actions: ActionRunner

    var body: some View {
        if let error = actions.errorMessage { MessageBanner(text: error) }
        if let notice = actions.notice { MessageBanner(text: notice, kind: .info) }
    }
}

struct FieldError: View {
    let message: String?
    init(_ message: String?) { self.message = message }

    var body: some View {
        if let message { Text(message).font(.caption).foregroundStyle(.red) }
    }
}

/// Handles waiting, failure, saved copies and pull-to-refresh, so screens only describe their content.
struct LoaderView<Value: Sendable, Content: View>: View {
    let loader: Loader<Value>
    @ViewBuilder let content: (Value) -> Content

    var body: some View {
        // A ZStack, not a Group: a Group would hand `.task` to each branch and load again on every change.
        ZStack {
            if let value = loader.value {
                List {
                    if loader.savedAt != nil { SavedNotice(savedAt: loader.savedAt).plainRow() }
                    if let message = loader.errorMessage { MessageBanner(text: message).plainRow() }
                    content(value)
                }
            } else if let message = loader.errorMessage {
                FailureView(message: message) { await loader.load() }
            } else {
                ProgressView("Loading").frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .task { await loader.load() }
        .refreshable { await loader.load() }
    }
}

struct FailureView: View {
    let message: String
    let retry: () async -> Void

    var body: some View {
        ContentUnavailableView {
            Label("Could not load this", systemImage: "exclamationmark.arrow.triangle.2.circlepath")
        } description: {
            Text(message)
        } actions: {
            Button("Try again") { Task { await retry() } }.buttonStyle(.borderedProminent)
        }
    }
}

/// An empty list inside a List.
struct EmptyRow: View {
    let title: String
    let icon: String
    let message: String

    var body: some View {
        ContentUnavailableView(title, systemImage: icon, description: Text(message)).plainRow()
    }
}

/// Shows account pages to signed-in people and an invitation to everyone else.
struct RequiresSignIn<Content: View>: View {
    @ViewBuilder let content: () -> Content
    @Environment(AppModel.self) private var app
    @Environment(Navigator.self) private var navigator

    var body: some View {
        if app.session.isSignedIn {
            content()
        } else if app.session.state == .restoring {
            ProgressView("Loading")
        } else {
            ContentUnavailableView {
                Label("Sign in to continue", systemImage: "person.crop.circle")
            } description: {
                Text("This page belongs to your account.")
            } actions: {
                Button("Sign in or create an account") { navigator.isShowingSignIn = true }.buttonStyle(.borderedProminent)
            }
        }
    }
}

/// Text box and send button used for tickets, bookings and quotations.
struct MessageComposer: View {
    var prompt = "Write a message"
    let isSending: Bool
    let send: (String) async -> Bool
    @State private var text = ""

    private var trimmed: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        HStack(alignment: .bottom) {
            TextField(prompt, text: $text, axis: .vertical).lineLimit(1...6)
            Button {
                Task { if await send(trimmed) { text = "" } }
            } label: {
                Image(systemName: "paperplane.fill").frame(minWidth: 44, minHeight: 44)
            }
            .buttonStyle(.borderless)
            .disabled(trimmed.isEmpty || isSending)
            .accessibilityLabel("Send message")
        }
    }
}

struct MessageRow: View {
    let sender: String
    let text: String
    let at: Date

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(sender).font(.subheadline.weight(.semibold))
                Spacer()
                Text(at, format: .dateTime.day().month().hour().minute()).font(.caption).foregroundStyle(.secondary)
            }
            Text(text)
        }
        .accessibilityElement(children: .combine)
    }
}

extension View {
    /// A list row without a background or separator, for banners and headings.
    func plainRow() -> some View {
        listRowBackground(Color.clear).listRowSeparator(.hidden).listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
    }
}

extension CalendarDay {
    var displayText: String { date().formatted(date: .abbreviated, time: .omitted) }
}

/// Lets an optional text value be edited; clearing the field stores nil.
extension Binding where Value == String? {
    var orEmpty: Binding<String> {
        Binding<String>(get: { wrappedValue ?? "" }, set: { wrappedValue = $0.isEmpty ? nil : $0 })
    }
}
