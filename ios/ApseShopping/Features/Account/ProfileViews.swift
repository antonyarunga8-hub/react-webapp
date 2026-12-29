import ApseCore
import SwiftUI

struct ProfileView: View {
    @State private var model: ProfileViewModel
    @Environment(AppModel.self) private var app

    init(session: SessionModel, account: AccountRepository) { _model = State(initialValue: ProfileViewModel(session: session, account: account)) }

    var body: some View {
        @Bindable var model = model
        Form {
            ActionMessages(actions: model.actions).plainRow()
            Section("Profile") {
                TextField("Name", text: $model.name).textContentType(.name)
                TextField("Phone", text: $model.phone).textContentType(.telephoneNumber).keyboardType(.phonePad)
                FieldError(model.actions.fields["phone"])
                Button("Save") { Task { await model.saveProfile() } }.disabled(model.actions.isRunning || model.name.isEmpty)
            }
            if app.session.user?.emailVerified == false {
                Section { Button("Send the confirmation email again") { Task { await model.resendVerification() } }.disabled(model.actions.isRunning) }
            }
            Section {
                SecureField("Current password", text: $model.currentPassword).textContentType(.password)
                SecureField("New password", text: $model.newPassword).textContentType(.newPassword)
                FieldError(model.actions.fields["password"])
                Button("Change password") { Task { await model.changePassword() } }.disabled(!model.canChangePassword)
            } header: {
                Text("Password")
            } footer: {
                Text("Use at least 10 characters. Your other devices will be signed out.")
            }
        }
        .navigationTitle("Profile")
    }
}

struct DevicesView: View {
    @State private var model: SessionsViewModel
    init(account: AccountRepository) { _model = State(initialValue: SessionsViewModel(account: account)) }

    var body: some View {
        LoaderView(loader: model.loader) { sessions in
            ActionMessages(actions: model.actions).plainRow()
            ForEach(sessions) { session in
                HStack {
                    VStack(alignment: .leading) {
                        Text(session.kindLabel).font(.headline)
                        Text(session.current ? "This device" : "Last used \(session.lastSeenAt.formatted(date: .abbreviated, time: .shortened))")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                    .accessibilityElement(children: .combine)
                    Spacer()
                    if !session.current {
                        Button("Sign out", role: .destructive) { Task { await model.end(session) } }
                            .buttonStyle(.borderless).disabled(model.actions.isRunning)
                    }
                }
            }
        }
        .navigationTitle("Signed-in devices")
    }
}

struct AddressesView: View {
    let config: AppConfig
    @State private var model: AddressesViewModel
    @State private var isAdding = false

    init(account: AccountRepository, config: AppConfig) {
        self.config = config
        _model = State(initialValue: AddressesViewModel(account: account))
    }

    var body: some View {
        LoaderView(loader: model.loader) { addresses in
            ActionMessages(actions: model.actions).plainRow()
            if addresses.isEmpty { EmptyRow(title: "No saved addresses", icon: "house", message: "Save one to check out faster.") }
            ForEach(addresses, id: \.id) { address in
                VStack(alignment: .leading) {
                    if address.isDefault == true { Text("Default").font(.caption.bold()) }
                    ForEach(address.lines, id: \.self) { Text($0) }
                }
                .accessibilityElement(children: .combine)
                .swipeActions { Button("Delete", role: .destructive) { Task { await model.delete(address) } } }
                .accessibilityAction(named: "Delete") { Task { await model.delete(address) } }
            }
        }
        .navigationTitle("Addresses")
        .toolbar { Button("Add address", systemImage: "plus") { isAdding = true } }
        .sheet(isPresented: $isAdding) { NewAddressSheet(model: model, config: config) }
    }
}

private struct NewAddressSheet: View {
    let model: AddressesViewModel
    let config: AppConfig
    @State private var draft: AddressDraft
    @State private var isDefault = false

    init(model: AddressesViewModel, config: AppConfig) {
        (self.model, self.config) = (model, config)
        _draft = State(initialValue: AddressDraft(country: config.market.country))
    }

    var body: some View {
        FormSheet(title: "New address", action: "Save", runner: model.actions, submit: { await model.add(draft, isDefault: isDefault, market: config.market) }) {
            AddressFields(draft: $draft, fields: model.fields)
            Toggle("Use as my default", isOn: $isDefault)
        }
        .onAppear { model.fields = [:] }
    }
}
