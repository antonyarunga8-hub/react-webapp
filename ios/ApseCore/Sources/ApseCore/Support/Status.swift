import Foundation

/// A workflow status from the server. Unknown values still decode and display, so a new
/// server status never breaks an installed app.
public struct Status: RawRepresentable, Codable, Hashable, Sendable, ExpressibleByStringLiteral {
    public enum Tone: Sendable { case neutral, progress, positive, warning, negative }

    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(stringLiteral value: String) { rawValue = value }

    public var label: String {
        switch rawValue {
        case "pending_payment": "Waiting for payment"
        case "no_show": "Missed"
        case "pending_customer": "Waiting for your reply"
        case "partially_refunded": "Partly refunded"
        case "out_for_delivery": "Out for delivery"
        default: rawValue.prefix(1).uppercased() + rawValue.dropFirst().replacingOccurrences(of: "_", with: " ")
        }
    }

    public var tone: Tone {
        switch rawValue {
        case "delivered", "paid", "succeeded", "completed", "accepted", "verified", "resolved", "received": .positive
        case "pending_payment", "pending", "unpaid", "requested", "pending_customer", "partially_refunded": .warning
        case "cancelled", "failed", "declined", "rejected", "no_show", "void": .negative
        case "confirmed", "processing", "packed", "shipped", "dispatched", "in_transit", "out_for_delivery",
             "quoted", "negotiating", "invoiced", "approved", "submitted": .progress
        default: .neutral
        }
    }
}
