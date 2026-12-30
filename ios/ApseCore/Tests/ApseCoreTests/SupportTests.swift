import Foundation
import Testing
@testable import ApseCore

@Suite struct MoneyTests {
    /// Locale data puts a space after some symbols on some systems; the digits are what matters.
    private func compact(_ text: String) -> String { text.filter { !$0.isWhitespace } }

    @Test func groupsByLocale() {
        #expect(compact(MoneyFormatter(currency: "INR", localeIdentifier: "en-IN").string(1_499_900_00)) == "₹14,99,900")
        #expect(compact(MoneyFormatter(currency: "USD", localeIdentifier: "en-US").string(1_499_900_00)) == "$1,499,900")
    }

    @Test func keepsFractionsOnlyWhenPresent() {
        let money = MoneyFormatter(currency: "INR", localeIdentifier: "en-IN")
        #expect(compact(money.string(2_499_50)) == "₹2,499.50")
        #expect(compact(money.string(2_499_00)) == "₹2,499")
        #expect(compact(money.string(5)) == "₹0.05")
        #expect(compact(money.string(0)) == "₹0")
    }

    @Test func respectsCurrenciesWithoutTwoDecimals() {
        #expect(compact(MoneyFormatter(currency: "JPY", localeIdentifier: "en-US").string(2499)) == "¥2,499")
        #expect(compact(MoneyFormatter(currency: "KWD", localeIdentifier: "en-US").string(1_234)) == "KWD1.234")
    }

    @Test func orderCurrencyWinsOverMarketCurrency() {
        #expect(compact(MoneyFormatter(currency: "INR", localeIdentifier: "en-US").string(1050, currency: "USD")) == "$10.50")
    }

    @Test func readsTypedAmountsExactly() {
        let inr = MoneyFormatter(currency: "INR", localeIdentifier: "en-IN")
        #expect(inr.minorUnits(from: "250") == 25000)
        #expect(inr.minorUnits(from: " 1,250.5 ") == 125050)
        #expect(inr.minorUnits(from: "0.29") == 29)
        for bad in ["", "abc", "1.234", "-5", "0", "1.2.3", ".5", "99999999999999999999"] { #expect(inr.minorUnits(from: bad) == nil, "\(bad)") }
        #expect(MoneyFormatter(currency: "JPY", localeIdentifier: "en-US").minorUnits(from: "250") == 250)
        #expect(MoneyFormatter(currency: "EUR", localeIdentifier: "de-DE").minorUnits(from: "1.250,75") == 125075)
        for amount in [1, 25050, 1_250_000] { #expect(inr.minorUnits(from: inr.editable(amount)) == amount) }
    }
}

@Suite struct DateTests {
    @Test func readsBothServerFormats() throws {
        let millis = try #require(APIDate.parse("2027-01-03T04:30:00.250Z"))
        let micros = try #require(APIDate.parse("2027-01-03T04:30:00.250000+00:00"))
        #expect(abs(millis.timeIntervalSince(micros)) < 0.001)
        #expect(APIDate.parse("2027-01-03T04:30:00Z") != nil)
        #expect(APIDate.parse("yesterday") == nil)
    }

    @Test func slotTimesSurviveARoundTrip() throws {
        let date = try #require(APIDate.parse("2027-01-03T04:30:00.000Z"))
        #expect(APIDate.string(from: date) == "2027-01-03T04:30:00.000Z")
    }

    @Test func calendarDaysIgnoreTimeZones() throws {
        let day = try #require(CalendarDay("2027-01-03"))
        for zone in ["Pacific/Auckland", "America/Los_Angeles", "Asia/Kolkata"].compactMap(TimeZone.init(identifier:)) {
            var calendar = Calendar(identifier: .gregorian)
            calendar.timeZone = zone
            #expect(CalendarDay(day.date(timeZone: zone), calendar: calendar) == day)
        }
        #expect(CalendarDay("2027-13-03") == nil)
        #expect(CalendarDay("2027-1-3") == nil)
        #expect(try #require(CalendarDay("2026-12-31")) < day)
    }
}

@Suite struct DeepLinkTests {
    private let hosts: Set<String> = ["shop.example"]
    private func link(_ text: String) -> DeepLink? { DeepLink(url: URL(string: text)!, hosts: hosts) }

    @Test func universalLinks() {
        let payment = "a48b0e35-a0b9-49d1-9fc9-0e592ea341a6"
        #expect(link("https://shop.example/product-info/DEMO002") == .product("DEMO002"))
        #expect(link("https://shop.example/category/cameras") == .category("cameras"))
        #expect(link("https://shop.example/my-orders") == .orders)
        #expect(link("https://shop.example/payment/return/\(payment)?app=1") == .payment(payment))
        #expect(link("https://SHOP.example/") == .home)
    }

    @Test func customScheme() {
        #expect(link("apse://product-info/DEMO002") == .product("DEMO002"))
        #expect(link("apse:///category/cameras") == .category("cameras"))
        #expect(link("apse://my-orders?order=abc-1") == .order("abc-1"))
        #expect(link("apse://payment/return/a48b0e35-a0b9-49d1-9fc9-0e592ea341a6") == .payment("a48b0e35-a0b9-49d1-9fc9-0e592ea341a6"))
    }

    @Test func refusesOtherHostsAndOddIdentifiers() {
        for bad in ["https://evil.example/product-info/1", "http://shop.example/product-info/1", "javascript:alert(1)",
                    "https://shop.example/product-info/..%2Fadmin", "https://shop.example/payment/return/not-a-uuid", "https://shop.example/admin"] {
            #expect(link(bad) == nil, "\(bad)")
        }
    }

    @Test func notificationLinks() {
        #expect(DeepLink(path: "/my-orders?order=201000b6") == .order("201000b6"))
        #expect(DeepLink(path: "/my-orders?tab=bookings") == .bookings)
        #expect(DeepLink(path: "/rfq/1") == .rfq("1"))
        #expect(DeepLink(path: "/support/9") == .ticket("9"))
        #expect(DeepLink(path: "//evil.example/rfq/1") == nil)
        #expect(DeepLink(path: "https://shop.example/rfq/1") == nil)
    }
}

@Suite struct ConfigurationTests {
    private func make(_ api: String?, web: String? = "https://shop.example", local: Bool = false) throws -> AppConfiguration {
        var values: [String: String] = [:]
        values["APSE_API_URL"] = api
        values["APSE_WEB_URL"] = web
        return try AppConfiguration(values: values, allowsLocalHTTP: local)
    }

    @Test func missingAddressFailsClearly() {
        for value in [nil, "", "  ", "$(APSE_API_URL)"] as [String?] {
            #expect(throws: AppConfiguration.Problem.missing("APSE_API_URL")) { try make(value) }
        }
    }

    @Test func plainHTTPIsLocalAndDebugOnly() throws {
        #expect(throws: AppConfiguration.Problem.insecure("APSE_API_URL")) { try make("http://localhost:4000/api/v1") }
        #expect(throws: AppConfiguration.Problem.insecure("APSE_API_URL")) { try make("http://api.example/api/v1", local: true) }
        _ = try make("http://localhost:4000/api/v1", local: true)
    }

    @Test func picturesResolveToTheRightServer() throws {
        let configuration = try make("https://api.example/api/v1")
        #expect(configuration.assetURL("/api/v1/media/1")?.absoluteString == "https://api.example/api/v1/media/1")
        #expect(configuration.assetURL("/product_img/a.png")?.absoluteString == "https://shop.example/product_img/a.png")
        #expect(configuration.assetURL("https://cdn.example/a.png") != nil)
        for bad in [nil, "", "//evil.example/a.png", "http://cdn.example/a.png"] as [String?] { #expect(configuration.assetURL(bad) == nil) }
    }
}
