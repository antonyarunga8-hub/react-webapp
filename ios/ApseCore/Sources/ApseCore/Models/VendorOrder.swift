import Foundation

/// A seller's part of an order, as listed by `/vendor/r/fulfilment`.
public struct VendorOrder: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let number: String
    public let orderNumber: String
    public let status: Status
    public let paymentStatus: Status
    public let paymentMethod: String
    public let currency: String
    public let totalMinor: Int
    public let commissionMinor: Int
    public let payableMinor: Int
    public let vendorName: String
    public let customerName: String?
    public let address: Address
    /// A readable list such as "Camera × 1, Cable × 2".
    public let items: String?
    public let createdAt: Date

    public var nextAction: FulfilmentAction? {
        switch status.rawValue {
        case "confirmed": .pack
        case "packed": .ship
        case "shipped": .deliver
        default: nil
        }
    }
}

public enum FulfilmentAction: String, Sendable, Identifiable {
    case pack, ship, deliver
    public var id: String { rawValue }
    public var label: String {
        switch self {
        case .pack: "Mark packed"
        case .ship: "Mark shipped"
        case .deliver: "Mark delivered"
        }
    }
}

public struct ShipmentDraft: Encodable, Hashable, Sendable {
    public var carrier: String
    public var trackingNumber: String?
    public var trackingUrl: String?
    public init(carrier: String = "", trackingNumber: String? = nil, trackingUrl: String? = nil) {
        (self.carrier, self.trackingNumber, self.trackingUrl) = (carrier, trackingNumber, trackingUrl)
    }

    /// Blank optional fields are left out: the server refuses an empty tracking link.
    public var cleaned: ShipmentDraft {
        func trim(_ text: String?) -> String? { text?.trimmingCharacters(in: .whitespacesAndNewlines) }
        func optional(_ text: String?) -> String? { trim(text).flatMap { $0.isEmpty ? nil : $0 } }
        return ShipmentDraft(carrier: trim(carrier) ?? "", trackingNumber: optional(trackingNumber), trackingUrl: optional(trackingUrl))
    }
}
