import Foundation
import Observation

@MainActor @Observable
public final class AuthViewModel {
    public enum Mode: Hashable, Sendable { case signIn, register, forgotPassword }

    public var mode: Mode = .signIn { didSet { clearMessages() } }
    public var name = ""
    public var email = ""
    public var phone = ""
    public var password = ""
    public var code = ""
    /// The account uses two-step verification, so the 6-digit code is needed too.
    public private(set) var needsCode = false
    public private(set) var isWorking = false
    public private(set) var errorMessage: String?
    public private(set) var notice: String?
    public private(set) var fields: [String: String] = [:]

    private let session: SessionModel
    private let account: AccountRepository

    public init(session: SessionModel, account: AccountRepository) { (self.session, self.account) = (session, account) }

    public var canSubmit: Bool {
        guard !isWorking, email.contains("@") else { return false }
        switch mode {
        case .signIn: return !password.isEmpty && (!needsCode || cleanCode.count == 6)
        case .register: return !trimmed(name).isEmpty && password.count >= 10
        case .forgotPassword: return true
        }
    }

    /// Returns true once the person is signed in.
    public func submit() async -> Bool {
        guard canSubmit else { return false }
        clearMessages()
        isWorking = true
        defer { isWorking = false }
        do {
            switch mode {
            case .signIn:
                try await session.signIn(email: trimmed(email), password: password, code: needsCode ? cleanCode : nil)
            case .register:
                var registration = Registration()
                (registration.name, registration.email, registration.password) = (trimmed(name), trimmed(email), password)
                registration.phone = trimmed(phone).isEmpty ? nil : trimmed(phone)
                try await session.register(registration)
            case .forgotPassword:
                notice = try await account.forgotPassword(email: trimmed(email))
                return false
            }
            (password, code, needsCode) = ("", "", false)
            return true
        } catch {
            if error.apiCode == "otp_required" { (needsCode, notice) = (true, error.userMessage) }
            else {
                errorMessage = error.userMessage
                fields = (error as? APIError)?.serverError?.fields ?? [:]
            }
            if error.apiCode == "bad_otp" { code = "" }
            return false
        }
    }

    private var cleanCode: String { code.filter { $0.isASCII && $0.isNumber } }
    private func trimmed(_ text: String) -> String { text.trimmingCharacters(in: .whitespacesAndNewlines) }
    private func clearMessages() { (errorMessage, notice, fields) = (nil, nil, [:]) }
}
