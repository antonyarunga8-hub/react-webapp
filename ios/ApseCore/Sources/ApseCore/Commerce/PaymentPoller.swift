import Foundation

/// Asks the server about a payment until it is settled or patience runs out.
/// Only the server's answer counts; coming back from the provider's page proves nothing.
public struct PaymentPoller: Sendable {
    public enum Outcome: Equatable, Sendable {
        case succeeded(Payment)
        case failed(Payment)
        /// The provider has not confirmed yet. The payment may still go through.
        case stillPending(Payment)
        case unreachable(String)
    }

    /// Seconds to wait before each check. About two minutes in total.
    public static let standardDelays: [Double] = [0, 2, 2, 3, 3, 5, 5, 8, 10, 15, 15, 20, 30]

    private let status: @Sendable (String) async throws -> Payment
    private let delays: [Double]
    private let sleep: @Sendable (Double) async throws -> Void

    public init(status: @escaping @Sendable (String) async throws -> Payment, delays: [Double] = standardDelays,
                sleep: @escaping @Sendable (Double) async throws -> Void = { try await Task.sleep(for: .seconds($0)) }) {
        (self.status, self.delays, self.sleep) = (status, delays, sleep)
    }

    public func settle(_ paymentID: String) async throws -> Outcome {
        var last: Payment?
        var lastError = APIError.offline.message
        for delay in delays {
            if delay > 0 { try await sleep(delay) }
            do {
                let payment = try await status(paymentID)
                switch payment.status.rawValue {
                case "succeeded": return .succeeded(payment)
                case "failed", "cancelled": return .failed(payment)
                default: last = payment
                }
            } catch let error as APIError {
                // A dropped connection or provider hiccup is worth another try; a refusal is not.
                guard error.leavesOutcomeUnknown else { throw error }
                lastError = error.message
            }
        }
        return last.map(Outcome.stillPending) ?? .unreachable(lastError)
    }
}
