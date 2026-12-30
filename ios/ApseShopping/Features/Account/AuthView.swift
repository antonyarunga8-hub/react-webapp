import ApseCore
import SwiftUI

struct AuthView: View {
    @State private var model: AuthViewModel
    @FocusState private var isCodeFocused: Bool
    @Environment(\.dismiss) private var dismiss

    init(session: SessionModel, account: AccountRepository) { _model = State(initialValue: AuthViewModel(session: session, account: account)) }

    var body: some View {
        @Bindable var model = model
        NavigationStack {
            Form {
                Picker("Account", selection: $model.mode) {
                    Text("Sign in").tag(AuthViewModel.Mode.signIn)
                    Text("New account").tag(AuthViewModel.Mode.register)
                }
                .pickerStyle(.segmented)
                .plainRow()
                if let message = model.errorMessage { MessageBanner(text: message).plainRow() }
                if let notice = model.notice { MessageBanner(text: notice, kind: .info).plainRow() }
                fields
                Button(action: submit) {
                    if model.isWorking { ProgressView().tint(.white).accessibilityLabel("Please wait") } else { Text(action) }
                }
                .buttonStyle(.primary)
                .disabled(!model.canSubmit)
                .plainRow()
                if model.mode == .signIn { Button("Forgot your password?") { model.mode = .forgotPassword } }
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
            .onChange(of: model.needsCode) { _, needed in isCodeFocused = needed }
        }
    }

    @ViewBuilder private var fields: some View {
        @Bindable var model = model
        Section {
            if model.mode == .register {
                TextField("Name", text: $model.name).textContentType(.name)
                FieldError(model.fields["name"])
            }
            TextField("Email", text: $model.email)
                .textContentType(.username).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
            FieldError(model.fields["email"])
            if model.mode == .register {
                TextField("Phone (optional)", text: $model.phone).textContentType(.telephoneNumber).keyboardType(.phonePad)
                FieldError(model.fields["phone"])
            }
            if model.mode != .forgotPassword {
                SecureField("Password", text: $model.password).textContentType(model.mode == .register ? .newPassword : .password)
                FieldError(model.fields["password"])
            }
            if model.mode == .signIn, model.needsCode {
                TextField("6-digit code", text: $model.code).textContentType(.oneTimeCode).keyboardType(.numberPad).focused($isCodeFocused)
            }
        } footer: {
            if model.mode == .register { Text("Use at least 10 characters for your password.") }
        }
    }

    private var title: String {
        switch model.mode {
        case .signIn: "Sign in"
        case .register: "New account"
        case .forgotPassword: "Reset password"
        }
    }
    private var action: String {
        switch model.mode {
        case .signIn: "Sign in"
        case .register: "Create account"
        case .forgotPassword: "Send reset link"
        }
    }

    private func submit() { Task { if await model.submit() { dismiss() } } }
}
