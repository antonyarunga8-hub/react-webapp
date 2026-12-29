import Foundation

/// What a payment is for.
public enum PaymentSubject: Hashable, Sendable {
    case order(String)
    case invoice(String)
}

public struct PaymentRepository: Sendable {
    let client: APIClient
    public init(client: APIClient) { self.client = client }

    /// Starts a payment, or returns the one already open. The server prevents paying twice.
    public func start(_ subject: PaymentSubject, provider: String, phone: String?) async throws -> Payment {
        struct Body: Encodable { let provider: String; let phone: String?; let client = "ios" }
        let body = Body(provider: provider, phone: phone)
        switch subject {
        case .order(let id): return try await client.send(.post("orders", id, "pay", body: body))
        case .invoice(let id): return try await client.send(.post("invoices", id, "pay", body: body))
        }
    }

    /// The server asks the provider before answering. This is the only proof of payment the app accepts.
    public func status(_ paymentID: String) async throws -> Payment { try await client.send(.get("payments", paymentID)) }

    public func invoices() async throws -> [Invoice] { try await client.send(.get("me", "invoices"), as: Page<Invoice>.self).items }
}
