import Foundation
import Testing
@testable import ApseCore

@MainActor @Suite struct CheckoutTests {
    private func ready(_ bench: TestBench) async throws -> CheckoutViewModel {
        try bench.transport.on("GET /cart", fixture: "cart")
        try bench.transport.on("GET /me/addresses", fixture: "addresses")
        let checkout = CheckoutViewModel(config: try Fixture.decode("config"), services: bench.services, cart: bench.cart(signedIn: true), user: nil)
        await checkout.load()
        checkout.methodKey = "cod"
        return checkout
    }
    private func keys(_ bench: TestBench) -> [String?] {
        bench.transport.requests("POST /checkout").map { $0.value(forHTTPHeaderField: "Idempotency-Key") }
    }

    @Test func placesACashOrder() async throws {
        let bench = TestBench(token: "t"), checkout = try await ready(bench)
        try bench.transport.on("POST /checkout", fixture: "checkout_cod")
        await checkout.placeOrder()
        #expect(checkout.result?.order.status == "confirmed" && checkout.result?.payment == nil)
        let body = try bench.transport.bodies("POST /checkout")[0]
        #expect(body["payment_method"] as? String == "cod" && body["client"] as? String == "ios" && body["promo"] == nil)
        #expect((body["address"] as? NSDictionary)?["postal_code"] as? String == "580020")
        await checkout.placeOrder() // A second tap after success sends nothing.
        #expect(keys(bench).count == 1)
    }

    @Test func aLostAnswerIsRetriedWithTheSameKeyAndBody() async throws {
        let bench = TestBench(token: "t"), checkout = try await ready(bench)
        bench.transport.on("POST /checkout", fails: APIError.timedOut)
        bench.transport.on("POST /checkout", status: 500, code: "internal")
        try bench.transport.on("POST /checkout", fixture: "checkout_cod")
        await checkout.placeOrder()
        #expect(checkout.outcomeUnknown && checkout.result == nil)

        // The order may exist, so the server's cart could now be empty. The retry must not depend on it.
        bench.transport.reset("GET /cart")
        bench.transport.on("GET /cart", json: #"{"groups":[],"problems":[],"currency":"INR","subtotal_minor":0,"discount_minor":0,"shipping_minor":0,"tax_minor":0,"total_minor":0}"#)
        checkout.methodKey = "sandbox"
        await checkout.placeOrder()
        await checkout.placeOrder()
        #expect(checkout.result != nil && !checkout.outcomeUnknown)
        let sent = keys(bench)
        #expect(sent.count == 3 && Set(sent).count == 1 && sent[0]?.isEmpty == false)
        #expect(Set(bench.transport.requests("POST /checkout").map(\.httpBody)).count == 1)
    }

    @Test func eachAttemptHasItsOwnKey() async throws {
        let first = TestBench(token: "t"), second = TestBench(token: "t")
        for bench in [first, second] {
            let checkout = try await ready(bench)
            try bench.transport.on("POST /checkout", fixture: "checkout_cod")
            await checkout.placeOrder()
        }
        #expect(keys(first)[0] != keys(second)[0])
    }

    @Test func aChangedTotalMustBeSeenFirst() async throws {
        let bench = TestBench(token: "t"), checkout = try await ready(bench)
        bench.transport.reset("GET /cart")
        let dearer = String(decoding: try Fixture.data("cart"), as: UTF8.self).replacingOccurrences(of: "2004600", with: "2104600")
        bench.transport.on("GET /cart", json: dearer)
        try bench.transport.on("POST /checkout", fixture: "checkout_cod")
        await checkout.placeOrder()
        #expect(checkout.notice?.contains("21,046") == true && keys(bench).isEmpty)
        await checkout.placeOrder()
        #expect(checkout.result != nil)
    }

    @Test func cartProblemsBlockTheOrder() async throws {
        let bench = TestBench(token: "t"), checkout = try await ready(bench)
        bench.transport.reset("GET /cart")
        try bench.transport.on("GET /cart", fixture: "quote_problems")
        await checkout.placeOrder()
        #expect(keys(bench).isEmpty && checkout.errorMessage?.contains("Only 38") == true && !checkout.canPlace)
    }

    @Test func aRefusalUnlocksTheForm() async throws {
        let bench = TestBench(token: "t"), checkout = try await ready(bench)
        bench.transport.on("POST /checkout", status: 400, json: #"{"error":{"code":"validation_failed","message":"Enter a valid postal code.","fields":{"address.postal_code":"Enter a valid postal code."}}}"#)
        await checkout.placeOrder()
        #expect(!checkout.outcomeUnknown && checkout.fields["postal_code"] == "Enter a valid postal code.")
    }

    @Test func offlineBeforeSendingPlacesNothing() async throws {
        let bench = TestBench(token: "t"), checkout = try await ready(bench)
        bench.transport.reset("GET /cart")
        bench.transport.on("GET /cart", fails: APIError.offline)
        await checkout.placeOrder()
        #expect(keys(bench).isEmpty && !checkout.outcomeUnknown && checkout.errorMessage == APIError.offline.message)
    }

    @Test func newAddressesFollowTheMarketRules() async throws {
        let bench = TestBench(token: "t"), checkout = try await ready(bench)
        checkout.selectedAddressID = nil
        checkout.draft = AddressDraft(name: "A", phone: "123", line1: "1 Test Street", city: "Hubli", postalCode: "012345", country: "in")
        await checkout.placeOrder()
        #expect(Set(checkout.fields.keys) == ["phone", "postal_code"] && keys(bench).isEmpty)
    }

    @Test func cashIsHiddenAboveItsLimit() throws {
        let text = String(decoding: try Fixture.data("config"), as: UTF8.self).replacingOccurrences(of: "\"cod_max_minor\": null", with: "\"cod_max_minor\": 1000")
        let config: AppConfig = try APIClient.decode(Data(text.utf8))
        #expect(config.methods(forTotal: 1000).map(\.key) == ["cod", "sandbox"])
        #expect(config.methods(forTotal: 1001).map(\.key) == ["sandbox"])
    }
}

@MainActor @Suite struct PaymentTests {
    private let sandbox = PaymentMethod(key: "sandbox", label: "Sandbox", mode: "redirect")
    private let pendingRoute = "GET /payments/1567d00e-3cd5-43df-a9ea-23feeda6fdd4"

    private func model(_ bench: TestBench, delays: [Double] = [0, 1, 1]) -> PaymentModel {
        let payments = bench.services.payments
        return PaymentModel(subject: .order("o1"), payments: payments,
                            poller: PaymentPoller(status: { try await payments.status($0) }, delays: delays, sleep: { _ in }))
    }
    /// Starts a payment that stays on the recorded pending payment's id.
    private func started(_ bench: TestBench, delays: [Double] = [0, 1, 1]) async throws -> PaymentModel {
        try bench.transport.on("POST /orders/o1/pay", fixture: "payment_pending")
        let model = model(bench, delays: delays)
        await model.pay(with: sandbox)
        return model
    }

    @Test func returningFromTheProviderIsNotProof() async throws {
        let bench = TestBench(token: "t"), model = try await started(bench)
        guard case .providerPage = model.state else { Issue.record("Expected the provider page, got \(model.state)"); return }
        try bench.transport.on(pendingRoute, fixture: "payment_pending")
        await model.providerPageClosed()
        #expect(model.state == .stillPending && !model.canChooseMethod)
        #expect(bench.transport.requests(pendingRoute).count == 3)
        model.reopenProviderPage()
        guard case .providerPage = model.state else { Issue.record("Expected the page to reopen"); return }
    }

    @Test func succeedsOnlyWhenTheServerSaysSo() async throws {
        let bench = TestBench(token: "t"), model = try await started(bench)
        try bench.transport.on(pendingRoute, fixture: "payment_pending")
        bench.transport.on(pendingRoute, fails: APIError.offline) // A dropped connection does not stop the checks.
        try bench.transport.on(pendingRoute, fixture: "payment_succeeded")
        await model.providerPageClosed()
        #expect(model.state == .succeeded)
    }

    @Test func aFailedPaymentCanBeTriedAgain() async throws {
        let bench = TestBench(token: "t"), model = try await started(bench)
        try bench.transport.on(pendingRoute, fixture: "payment_failed")
        await model.providerPageClosed()
        #expect(model.state == .failed("Declined or cancelled") && model.canChooseMethod)
        bench.transport.reset("POST /orders/o1/pay")
        try bench.transport.on("POST /orders/o1/pay", fixture: "pay_retry")
        await model.pay(with: sandbox)
        #expect(model.paymentID == "a48b0e35-a0b9-49d1-9fc9-0e592ea341a6")
    }

    @Test func neverClaimsAResultItCouldNotRead() async throws {
        let bench = TestBench(token: "t"), model = try await started(bench)
        bench.transport.on(pendingRoute, fails: APIError.offline)
        await model.providerPageClosed()
        #expect(model.state == .unknown(APIError.offline.message) && !model.canChooseMethod)
    }

    @Test func phonePaymentsSkipThePageAndSendTheNumber() async throws {
        let bench = TestBench(token: "t"), model = model(bench)
        let pending = String(decoding: try Fixture.data("payment_pending"), as: UTF8.self)
            .replacingOccurrences(of: #""redirect_url": "[^"]*""#, with: #""redirect_url": null"#, options: .regularExpression)
        bench.transport.on("POST /orders/o1/pay", json: pending)
        try bench.transport.on(pendingRoute, fixture: "payment_succeeded")
        await model.pay(with: PaymentMethod(key: "mpesa", label: "M-Pesa", mode: "phone"), phone: "254700000000")
        #expect(model.state == .succeeded)
        #expect(try bench.transport.bodies("POST /orders/o1/pay")[0]["phone"] as? String == "254700000000")
    }

    @Test func aRefusedStartReturnsToTheChoice() async {
        let bench = TestBench(token: "t"), model = model(bench)
        bench.transport.on("POST /orders/o1/pay", status: 409, code: "not_payable", message: "This order is not waiting for payment.")
        await model.pay(with: sandbox)
        #expect(model.state == .choosing && model.errorMessage == "This order is not waiting for payment.")
    }

    @Test func aReturnLinkFindsItsOrder() async throws {
        let bench = TestBench(token: "t"), id = "a48b0e35-a0b9-49d1-9fc9-0e592ea341a6"
        try bench.transport.on("GET /payments/\(id)", fixture: "payment_succeeded")
        let model = PaymentModel(paymentID: id, payments: bench.services.payments)
        await model.check()
        #expect(model.state == .succeeded && model.subject == .order("dedf5747-0c6d-473f-b5a5-a2de9e640923"))
    }

    @Test func pollingWaitsLongerEachTimeAndEnds() {
        let delays = PaymentPoller.standardDelays
        #expect(delays == delays.sorted() && delays.reduce(0, +) <= 180)
    }
}
