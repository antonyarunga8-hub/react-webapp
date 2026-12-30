import Foundation

public struct User: Codable, Hashable, Sendable, Identifiable {
    public struct VendorMembership: Codable, Hashable, Sendable, Identifiable {
        public let id: String
        public let name: String
        public let role: String
        public let status: Status
    }
    public let id: String
    public let email: String
    public let name: String
    public let phone: String?
    public let emailVerified: Bool
    public let vendors: [VendorMembership]
    public let wholesale: Bool
    public let businessStatus: Status?
}

public struct SignInResult: Decodable, Sendable { public let token: String }

public struct Address: Codable, Hashable, Sendable {
    // Every part except city and country is missing once an account has been deleted.
    public let id: String?
    public let label: String?
    public let name: String?
    public let phone: String?
    public let line1: String?
    public let line2: String?
    public let city: String?
    public let region: String?
    public let postalCode: String?
    public let country: String?
    public let isDefault: Bool?

    public var lines: [String] {
        let town = [city, region, postalCode].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
        return [name, line1, line2, town, country, phone].compactMap { $0 }.filter { !$0.isEmpty }
    }
}

/// An address being typed. Field names match the server's validation errors.
public struct AddressDraft: Encodable, Hashable, Sendable {
    public var label: String?
    public var name: String
    public var phone: String
    public var line1: String
    public var line2: String?
    public var city: String
    public var region: String?
    public var postalCode: String
    public var country: String

    public init(label: String? = nil, name: String = "", phone: String = "", line1: String = "", line2: String? = nil,
                city: String = "", region: String? = nil, postalCode: String = "", country: String) {
        (self.label, self.name, self.phone, self.line1, self.line2) = (label, name, phone, line1, line2)
        (self.city, self.region, self.postalCode, self.country) = (city, region, postalCode, country)
    }

    public init(_ address: Address) {
        self.init(label: address.label, name: address.name ?? "", phone: address.phone ?? "", line1: address.line1 ?? "", line2: address.line2,
                  city: address.city ?? "", region: address.region, postalCode: address.postalCode ?? "", country: address.country ?? "")
    }

    /// Empty optional fields are left out rather than sent as blank text.
    public var cleaned: AddressDraft {
        func trim(_ text: String) -> String { text.trimmingCharacters(in: .whitespacesAndNewlines) }
        func optional(_ text: String?) -> String? { text.map(trim).flatMap { $0.isEmpty ? nil : $0 } }
        return AddressDraft(label: optional(label), name: trim(name), phone: trim(phone), line1: trim(line1), line2: optional(line2),
                            city: trim(city), region: optional(region), postalCode: trim(postalCode), country: trim(country).uppercased())
    }

    /// Messages keyed by server field name. Mirrors the server's rules so mistakes show before sending.
    public func problems(market: AppConfig.Market) -> [String: String] {
        let draft = cleaned
        var found: [String: String] = [:]
        if draft.name.isEmpty { found["name"] = "Enter the recipient's name." }
        let digits = draft.phone.filter(\.isNumber).count
        let phoneShape = draft.phone.range(of: #"^\+?[0-9 ()-]{7,20}$"#, options: .regularExpression) != nil
        if digits < market.phoneMinDigits || !phoneShape { found["phone"] = "Enter a phone number with at least \(market.phoneMinDigits) digits." }
        if draft.line1.count < 3 { found["line1"] = "Enter the street address." }
        if draft.city.isEmpty { found["city"] = "Enter the city." }
        if draft.country.count != 2 { found["country"] = "Enter a two-letter country code." }
        let pattern = draft.country == market.country ? market.postalCodePattern : nil
        let postalMatches = pattern.map { draft.postalCode.range(of: $0, options: .regularExpression) != nil } ?? true
        if !(2...12).contains(draft.postalCode.count) || !postalMatches { found["postal_code"] = "Enter a valid postal code." }
        return found
    }
}

public struct DeviceSession: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let kind: String
    public let userAgent: String?
    public let createdAt: Date
    public let lastSeenAt: Date
    public let current: Bool

    public var kindLabel: String {
        switch kind {
        case "ios": "iPhone or iPad app"
        case "android": "Android app"
        default: "Web browser"
        }
    }
}

public struct NotificationPreferences: Decodable, Sendable, Equatable {
    public enum Channel: String, Encodable, CaseIterable, Sendable, Identifiable {
        case email, sms, whatsapp, push
        public var id: String { rawValue }
        public var label: String {
            switch self {
            case .email: "Email"
            case .sms: "SMS"
            case .whatsapp: "WhatsApp"
            case .push: "Push notifications"
            }
        }
    }
    public enum Topic: String, Encodable, CaseIterable, Sendable { case transactional, marketing }

    public var transactional: [String: Bool]
    public var marketing: [String: Bool]
    /// Channels the server is able to send on. Others can be chosen but nothing is delivered yet.
    public let available: [String: Bool]

    public func isOn(_ channel: Channel, _ topic: Topic) -> Bool {
        (topic == .transactional ? transactional : marketing)[channel.rawValue] ?? false
    }
    public func isAvailable(_ channel: Channel) -> Bool { available[channel.rawValue] ?? false }

    mutating func set(_ channel: Channel, _ topic: Topic, _ enabled: Bool) {
        if topic == .transactional { transactional[channel.rawValue] = enabled } else { marketing[channel.rawValue] = enabled }
    }
}

public struct AppNotification: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let title: String
    public let body: String
    public let link: String?
    public let readAt: Date?
    public let createdAt: Date
    public var destination: DeepLink? { link.flatMap(DeepLink.init(path:)) }
}

public struct NotificationList: Decodable, Sendable {
    public let unread: Int
    public let items: [AppNotification]
}

public struct BusinessAccount: Decodable, Hashable, Sendable {
    public let company: String
    public let taxId: String?
    public let status: Status
    public let reviewNote: String?
    public let createdAt: Date
}

public struct BusinessApplication: Encodable, Hashable, Sendable {
    public var company = ""
    public var taxId: String?
    public var website: String?
    public var city: String?
    public var region: String?
    public var country: String?
    public init() {}
}
