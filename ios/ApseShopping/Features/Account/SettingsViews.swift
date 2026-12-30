import ApseCore
import SwiftUI

struct NotificationsView: View {
    @State private var model: NotificationsViewModel
    @Environment(Navigator.self) private var navigator
    init(account: AccountRepository) { _model = State(initialValue: NotificationsViewModel(account: account)) }

    var body: some View {
        LoaderView(loader: model.loader) { list in
            if list.items.isEmpty { EmptyRow(title: "No notifications", icon: "bell", message: "News about your orders will appear here.") }
            ForEach(list.items) { item in
                Button { open(item) } label: { row(item) }.buttonStyle(.plain)
            }
        }
        .navigationTitle("Notifications")
        .toolbar {
            if (model.loader.value?.unread ?? 0) > 0 { Button("Mark all read") { Task { await model.markAllRead() } }.disabled(model.actions.isRunning) }
        }
    }

    private func row(_ item: AppNotification) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(item.title).font(item.readAt == nil ? .headline : .body)
            Text(item.body).font(.subheadline).foregroundStyle(.secondary)
            Text(item.createdAt, format: .relative(presentation: .named)).font(.caption).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityValue(item.readAt == nil ? "Unread" : "")
    }

    private func open(_ item: AppNotification) {
        Task { await model.markRead(item) }
        if let destination = item.destination { navigator.follow(destination) }
    }
}

struct PreferencesView: View {
    @State private var model: PreferencesViewModel
    @Environment(PushRegistrar.self) private var push
    init(account: AccountRepository) { _model = State(initialValue: PreferencesViewModel(account: account)) }

    var body: some View {
        LoaderView(loader: model.loader) { preferences in
            ActionMessages(actions: model.actions).plainRow()
            topic("Orders and account", .transactional, preferences)
            topic("Offers and news", .marketing, preferences)
            Section("This device") { deviceStatus }
        }
        .navigationTitle("Notification settings")
    }

    private func topic(_ title: String, _ topic: NotificationPreferences.Topic, _ preferences: NotificationPreferences) -> some View {
        Section(title) {
            ForEach(NotificationPreferences.Channel.allCases) { channel in
                Toggle(isOn: Binding(get: { preferences.isOn(channel, topic) }, set: { on in Task { await model.set(channel, topic, on) } })) {
                    Text(channel.label)
                    if !preferences.isAvailable(channel) { Text("The shop has not set this up yet, so nothing is sent.").font(.caption) }
                }
                .disabled(model.actions.isRunning)
            }
        }
    }

    @ViewBuilder private var deviceStatus: some View {
        switch push.state {
        case .notConfigured: Text("Push notifications are not available in this version of the app.")
        case .off: Button("Turn on push notifications") { Task { await push.enable() } }
        case .denied: Text("Push notifications are turned off for this app in the Settings app.")
        case .registering: ProgressView("Turning on")
        case .registered: Label("Push notifications are on", systemImage: "checkmark")
        case .failed(let message): MessageBanner(text: message)
        }
    }
}

struct PrivacyView: View {
    let config: AppConfig
    @State private var model: PrivacyViewModel
    @State private var isDeleting = false

    init(account: AccountRepository, config: AppConfig) {
        self.config = config
        _model = State(initialValue: PrivacyViewModel(account: account))
    }

    var body: some View {
        List {
            ActionMessages(actions: model.actions).plainRow()
            Section {
                Button("Prepare my data") { Task { await model.export() } }.disabled(model.actions.isRunning)
                if let file = model.exportFile { ShareLink("Save or share the file", item: file) }
            } header: {
                Text("Your data")
            } footer: {
                Text("A JSON file with your profile, addresses, orders, bookings, requests and messages. Keep it somewhere safe.")
            }
            Section {
                if model.deletionRequested { Label("Your request was received", systemImage: "checkmark.circle") }
                else { Button("Ask to delete my account", role: .destructive) { isDeleting = true } }
            } header: {
                Text("Delete account")
            } footer: {
                Text("The shop's team handles each request once open orders are finished. Financial records are kept without your personal details. Questions: \(config.contact.email)")
            }
        }
        .navigationTitle("Privacy")
        .sheet(isPresented: $isDeleting) { DeletionSheet(model: model) }
        .onDisappear { model.discardExport() }
    }
}

private struct DeletionSheet: View {
    let model: PrivacyViewModel
    @State private var password = ""
    @State private var reason = ""

    var body: some View {
        FormSheet(title: "Delete account", action: "Send request", isReady: !password.isEmpty, runner: model.actions, submit: {
            await model.requestDeletion(password: password, reason: reason)
            return model.deletionRequested
        }) {
            Text("This asks for your account and personal details to be deleted. It cannot be undone once completed.")
            SecureField("Your password", text: $password).textContentType(.password)
            TextField("Reason (optional)", text: $reason, axis: .vertical)
        }
    }
}
