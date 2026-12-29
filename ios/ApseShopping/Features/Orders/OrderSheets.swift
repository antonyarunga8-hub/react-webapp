import ApseCore
import SwiftUI

/// The frame shared by every small form: a title, cancel, one action, and the server's message on refusal.
struct FormSheet<Content: View>: View {
    let title: String
    let action: String
    var isReady = true
    let runner: ActionRunner
    let submit: () async -> Bool
    @ViewBuilder let content: () -> Content
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                if let message = runner.errorMessage { MessageBanner(text: message).plainRow() }
                content()
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(action) { Task { if await submit() { dismiss() } } }.disabled(!isReady || runner.isRunning)
                }
            }
        }
        .interactiveDismissDisabled(runner.isRunning)
        .onAppear { runner.errorMessage = nil }
    }
}

struct ReasonSheet: View {
    let title: String
    let prompt: String
    let action: String
    let runner: ActionRunner
    let submit: (String) async -> Bool
    @State private var reason = ""

    private var trimmed: String { String(reason.trimmingCharacters(in: .whitespacesAndNewlines).prefix(300)) }

    var body: some View {
        FormSheet(title: title, action: action, isReady: !trimmed.isEmpty, runner: runner, submit: { await submit(trimmed) }) {
            TextField(prompt, text: $reason, axis: .vertical).lineLimit(3...8)
        }
    }
}

struct ReturnSheet: View {
    let item: Order.Item
    let maximum: Int
    let runner: ActionRunner
    let submit: (ReturnDraft) async -> Bool
    @State private var draft = ReturnDraft()

    var body: some View {
        FormSheet(title: "Return item", action: "Send request", runner: runner, submit: { await submit(draft) }) {
            Text(item.name).font(.headline)
            if maximum > 1 { Stepper("Quantity \(draft.qty)", value: $draft.qty, in: 1...maximum) }
            Picker("Reason", selection: $draft.reason) { ForEach(ReturnReason.allCases) { Text($0.label).tag($0) } }
            Picker("I would like", selection: $draft.resolution) {
                Text("A refund").tag(ReturnDraft.Resolution.refund)
                Text("An exchange").tag(ReturnDraft.Resolution.exchange)
            }
            TextField("Details (optional)", text: $draft.detail.orEmpty, axis: .vertical).lineLimit(3...8)
            Text("The seller reviews each request. Their answer will appear in this order.").font(.footnote).foregroundStyle(.secondary)
        }
    }
}

struct ReviewSheet: View {
    let subject: String
    let runner: ActionRunner
    let submit: (Int, String, String) async -> Bool
    @State private var rating = 0
    @State private var title = ""
    @State private var text = ""

    var body: some View {
        FormSheet(title: "Write a review", action: "Send", isReady: rating > 0, runner: runner, submit: { await submit(rating, title, text) }) {
            Text(subject).font(.headline)
            StarPicker(rating: $rating)
            TextField("Title (optional)", text: $title)
            TextField("What was it like? (optional)", text: $text, axis: .vertical).lineLimit(4...10)
            Text("Reviews are checked before they are published.").font(.footnote).foregroundStyle(.secondary)
        }
    }
}

struct StarPicker: View {
    @Binding var rating: Int

    var body: some View {
        HStack {
            ForEach(1...5, id: \.self) { star in
                Button { rating = star } label: {
                    Image(systemName: star <= rating ? "star.fill" : "star").font(.title2).frame(minWidth: 44, minHeight: 44)
                }
                .buttonStyle(.borderless)
            }
        }
        // VoiceOver hears one adjustable control instead of five buttons.
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Rating")
        .accessibilityValue(rating == 0 ? "Not chosen" : "\(rating) out of 5")
        .accessibilityAdjustableAction { direction in
            switch direction {
            case .increment: rating = min(5, rating + 1)
            case .decrement: rating = max(1, rating - 1)
            @unknown default: break
            }
        }
    }
}
