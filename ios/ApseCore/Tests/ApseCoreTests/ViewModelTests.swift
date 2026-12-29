import Foundation
import Testing
@testable import ApseCore

@MainActor @Suite struct ViewModelTests {
    @Test func homeShowsSavedContentWithItsAge() async throws {
        let bench = TestBench()
        try bench.transport.on("GET /products", fixture: "products")
        try bench.transport.on("GET /categories", fixture: "categories")
        try bench.transport.on("GET /content", fixture: "content_empty")
        let home = HomeViewModel(catalogue: bench.services.catalogue)
        await home.load(channel: .retail)
        #expect(!home.featured.isEmpty && home.banners.isEmpty && home.savedAt == nil && !home.isEmpty)
        for route in ["GET /products", "GET /categories", "GET /content"] {
            bench.transport.reset(route)
            bench.transport.on(route, fails: APIError.offline)
        }
        await home.load(channel: .retail)
        #expect(home.savedAt != nil && home.errorMessage == nil)
    }

    @Test func homeStillWorksWithoutBanners() async throws {
        let bench = TestBench()
        try bench.transport.on("GET /products", fixture: "products")
        try bench.transport.on("GET /categories", fixture: "categories")
        bench.transport.on("GET /content", status: 500, code: "internal")
        let home = HomeViewModel(catalogue: bench.services.catalogue)
        await home.load(channel: .retail)
        #expect(home.hasLoaded && home.errorMessage == nil)
    }

    @Test func listPagesWithoutDuplicates() async throws {
        let bench = TestBench()
        try bench.transport.on("GET /products", fixture: "products")
        let list = ProductListViewModel(catalogue: bench.services.catalogue, query: ProductQuery(category: "electronics"))
        await list.load(channel: .retail)
        #expect(list.items.count == 6 && list.hasMore)
        await list.loadMore() // The stub repeats the same page, as a shifting catalogue might.
        #expect(list.items.count == 6)
        #expect(bench.transport.requests.last?.url?.query?.contains("offset=6") == true)
    }

    @Test func anOlderSearchCannotReplaceANewerOne() async throws {
        let bench = TestBench(), old = try Fixture.data("products"), new = try Fixture.data("products_wholesale")
        bench.transport.on("GET /products") { request in
            if request.url!.query!.contains("q=slow") {
                try await Task.sleep(for: .milliseconds(150))
                return HTTPResponse(status: 200, data: old)
            }
            return HTTPResponse(status: 200, data: new)
        }
        let list = ProductListViewModel(catalogue: bench.services.catalogue, query: ProductQuery(text: "slow"))
        async let first: Void = list.load(channel: .retail)
        try await Task.sleep(for: .milliseconds(30))
        list.query.text = "fast"
        await list.load(channel: .retail)
        await first
        #expect(list.items.count == 2)
    }

    @Test func filtersBecomeParameters() {
        var query = ProductQuery(text: "  camera ", category: "cameras", sort: .priceAscending)
        (query.inStockOnly, query.minPriceMinor, query.minRating) = (true, 5000, 4)
        let sent = query.parameters(channel: .wholesale, limit: 24, offset: 0).compactMapValues { $0 }
        #expect(sent == ["q": "camera", "category": "cameras", "sort": "price_asc", "in_stock": "true", "min": "5000", "rating": "4",
                         "channel": "wholesale", "limit": "24", "offset": "0"])
        #expect(query.activeFilterCount == 3)
        query.clearFilters()
        #expect(query.activeFilterCount == 0 && query.category == "cameras")
    }

    @Test func productUsesWholesaleMinimumAndStock() async throws {
        let bench = TestBench(token: "t"), slug = "bluetooth-earphones-active-noise-cancelling-pro"
        try bench.transport.on("GET /products/\(slug)", fixture: "product_detail_wholesale")
        let detail = ProductDetailViewModel(slug: slug, catalogue: bench.services.catalogue)
        await detail.load(channel: .wholesale)
        #expect(detail.quantity == 10 && detail.unitPrice(.wholesale) == 199920 && detail.blockedReason(.wholesale) == nil)
        detail.setQuantity(9999, channel: .wholesale)
        #expect(detail.quantity == detail.variant?.available)
        detail.setQuantity(1, channel: .retail)
        #expect(detail.quantity == 1 && detail.unitPrice(.retail) == 249900)
    }

    @Test func orderActionsShowServerRefusals() async throws {
        let bench = TestBench(token: "t"), id = "fa027807-e335-452f-a5c6-678e56ae1bf3"
        try bench.transport.on("GET /orders/\(id)", fixture: "order_delivered")
        bench.transport.on("POST /orders/\(id)/cancel", status: 409, code: "already_shipped", message: "Part of this order has already shipped.")
        let detail = OrderDetailViewModel(orderID: id, services: bench.services)
        await detail.loader.load()
        #expect(await detail.cancel(reason: "x") == false)
        #expect(detail.actions.errorMessage == "Part of this order has already shipped." && detail.order?.status == "delivered")

        let item = try #require(detail.order?.vendorOrders.first?.lines.first)
        try bench.transport.on("POST /orders/items/\(item.id)/return", fixture: "return_request")
        #expect(await detail.requestReturn(item, ReturnDraft(reason: .wrongItem)))
        #expect(try bench.transport.bodies("POST /orders/items/\(item.id)/return")[0] == ["qty": 1, "reason": "wrong_item", "resolution": "refund"])
    }

    @Test func bookingSendsTheExactSlot() async throws {
        let bench = TestBench(token: "t"), slug = "fixture-camera-cleaning"
        try bench.transport.on("GET /services/\(slug)/slots", fixture: "slots")
        try bench.transport.on("POST /services/\(slug)/book", fixture: "booking_created")
        let model = ServiceDetailViewModel(slug: slug, trade: bench.services.trade)
        await model.loadSlots(on: try #require(CalendarDay("2027-01-03")))
        model.selectedSlot = model.slots?.items.first
        #expect(await model.book(address: "", notes: "") && model.booking?.status == "requested")
        let sent = try bench.transport.bodies("POST /services/\(slug)/book")[0]
        #expect((sent["starts_at"] as? String)?.hasSuffix("T04:30:00.000Z") == true && sent["address"] == nil)
    }

    @Test func counterOffersUseMinorUnits() async throws {
        let bench = TestBench(token: "t"), quoted: RFQDetail = try Fixture.decode("handmade_rfq_detail_quoted")
        try bench.transport.on("GET /rfqs/\(quoted.id)", fixture: "handmade_rfq_detail_quoted")
        bench.transport.on("POST /rfqs/\(quoted.id)/quotations", json: "{}")
        let config: AppConfig = try Fixture.decode("config")
        let model = RFQDetailViewModel(id: quoted.id, trade: bench.services.trade, money: config.money)
        await model.loader.load()
        let day = try #require(CalendarDay("2027-01-31"))
        #expect(await model.counter(quoted.quotations[0], unitPrice: "abc", quantity: 500, notes: "", validUntil: day) == false)
        #expect(await model.counter(quoted.quotations[0], unitPrice: "220.50", quantity: 500, notes: "", validUntil: day))
        let sent = try bench.transport.bodies("POST /rfqs/\(quoted.id)/quotations")
        #expect(sent.count == 1 && sent[0]["unit_minor"] as? Int == 22050 && sent[0]["valid_until"] as? String == "2027-01-31")
    }

    @Test func preferenceSwitchMovesBackWhenRefused() async throws {
        let bench = TestBench(token: "t")
        try bench.transport.on("GET /me/notification-preferences", fixture: "notification_preferences")
        bench.transport.on("PUT /me/notification-preferences", fails: APIError.offline)
        let model = PreferencesViewModel(account: bench.services.account)
        await model.loader.load()
        await model.set(.email, .transactional, false)
        #expect(model.loader.value?.isOn(.email, .transactional) == true && model.actions.errorMessage != nil)
    }

    @Test func shippingNeedsACarrier() async throws {
        let bench = TestBench(token: "t")
        try bench.transport.on("GET /vendor/r/fulfilment", fixture: "fulfilment_list")
        let model = VendorOrdersViewModel(vendor: bench.services.vendor)
        await model.load()
        let order = try #require(model.orders.first), route = "POST /vendor/r/fulfilment/\(order.id)/actions/ship"
        bench.transport.on(route, json: #"{"ok":true}"#)
        #expect(await model.run(.ship, on: order, shipment: ShipmentDraft(carrier: " ")) == false)
        #expect(await model.run(.ship, on: order, shipment: ShipmentDraft(carrier: "Courier", trackingUrl: "")))
        #expect(try bench.transport.bodies(route) == [["carrier": "Courier"]])
    }

    @Test func exportIsRemovedAfterSharing() async throws {
        let bench = TestBench(token: "t")
        bench.transport.on("GET /me/data-export", json: #"{"profile":{}}"#)
        try FileManager.default.createDirectory(at: bench.folder, withIntermediateDirectories: true)
        let model = PrivacyViewModel(account: bench.services.account, directory: bench.folder)
        await model.export()
        let file = try #require(model.exportFile)
        #expect(FileManager.default.fileExists(atPath: file.path))
        model.discardExport()
        #expect(!FileManager.default.fileExists(atPath: file.path))
    }

    @Test func businessApplicationStates() async throws {
        let bench = TestBench(token: "t")
        bench.transport.on("GET /business-account", json: #"{"account":null}"#)
        try bench.transport.on("GET /business-account", fixture: "business_account")
        let model = BusinessAccountViewModel(account: bench.services.account)
        #expect(!model.canApply)
        await model.loader.load()
        #expect(model.canApply && model.current == nil)
        await model.loader.load()
        #expect(!model.canApply && model.current?.status == "verified")
    }
}
