import Foundation

/// Formats integer minor units using the currency and locale from `GET /config`.
/// Nothing here assumes a particular currency.
public struct MoneyFormatter: Sendable, Hashable {
    public let currency: String
    public let locale: Locale

    public init(currency: String, localeIdentifier: String) {
        self.currency = currency
        self.locale = Locale(identifier: localeIdentifier)
    }

    public init(market: AppConfig.Market) {
        self.init(currency: market.currency, localeIdentifier: market.locale)
    }

    /// How many decimal digits the currency has: 2 for most, 0 for JPY, 3 for KWD.
    public static func fractionDigits(for currency: String) -> Int {
        // NumberFormatter does not report this reliably on every platform, so read it off a formatted amount.
        let sample = Decimal(1).formatted(Decimal.FormatStyle.Currency(code: currency, locale: Locale(identifier: "en_US")))
        return sample.split(separator: ".").dropFirst().first?.filter(\.isNumber).count ?? 0
    }

    /// Whole amounts are shown without a fraction; anything else keeps every digit.
    public func string(_ minor: Int, currency other: String? = nil) -> String {
        let code = other ?? currency
        let digits = Self.fractionDigits(for: code)
        let scale = Self.scale(digits)
        let amount = Decimal(minor) / Decimal(scale)
        let style = Decimal.FormatStyle.Currency(code: code, locale: locale)
        return amount.formatted(style.precision(.fractionLength(minor % scale == 0 ? 0 : digits)))
    }

    /// Reads an amount typed by a person into minor units. Returns nil unless the text is
    /// a plain positive number with no more decimals than the currency allows.
    public func minorUnits(from text: String) -> Int? {
        let digits = Self.fractionDigits(for: currency)
        let decimalSeparator = locale.decimalSeparator ?? "."
        var cleaned = text.filter { !$0.isWhitespace }
        if let grouping = locale.groupingSeparator, !grouping.isEmpty {
            cleaned = cleaned.replacingOccurrences(of: grouping, with: "")
        }
        let parts = cleaned.components(separatedBy: decimalSeparator)
        guard (1...2).contains(parts.count), !parts[0].isEmpty else { return nil }
        let fraction = parts.count == 2 ? parts[1] : ""
        guard fraction.count <= digits, (parts[0] + fraction).allSatisfy({ $0.isASCII && $0.isNumber }) else { return nil }
        guard let value = Int(parts[0] + fraction.padding(toLength: digits, withPad: "0", startingAt: 0)), value > 0 else { return nil }
        return value
    }

    /// The amount as plain text for a text field; `minorUnits(from:)` reads it back.
    public func editable(_ minor: Int) -> String {
        let digits = Self.fractionDigits(for: currency)
        let amount = Decimal(minor) / Decimal(Self.scale(digits))
        return amount.formatted(Decimal.FormatStyle(locale: locale).grouping(.never).precision(.fractionLength(minor % Self.scale(digits) == 0 ? 0 : digits)))
    }

    private static func scale(_ digits: Int) -> Int { (0..<digits).reduce(1) { value, _ in value * 10 } }
}
