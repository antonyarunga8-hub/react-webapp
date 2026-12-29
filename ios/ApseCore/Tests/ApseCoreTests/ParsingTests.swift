import Foundation
import Testing
@testable import ApseCore

/// Decodes answers recorded from the real server. See Fixtures/README.md.
@Suite struct ParsingTests {
    @Test func config() throws {
        let config: AppConfig = try Fixture.decode("config")
        #expect(config.market.currency == "INR")
        #expect(config.tax.defaultBps == nil)
        #expect(config.paymentMethods.map(\.key) == ["cod", "sandbox"])
        #expect(config.onlineMethods.map(\.key) == ["sandbox"])
    }

    @Test func catalogue() throws {
        let page: ProductPage = try Fixture.decode("products")
        #expect(page.items.count == 6 && page.total == 26)
        #expect(page.items[0].isDemo && page.items[0].defaultVariant?.priceMinor == 249900)
        #expect(page.facets?.brands.isEmpty == false)
        let wholesale: ProductPage = try Fixture.decode("products_wholesale")
        #expect(wholesale.items[0].wholesale?.moq == 10)
        #expect(try Fixture.decode("categories", as: Page<ApseCore.Category>.self).items.contains { $0.slug == "cameras" })
        #expect(try Fixture.decode("content_empty", as: Page<ContentItem>.self).items.isEmpty)
        #expect(try Fixture.decode("suggestions", as: Suggestions.self).services.first?.slug == "fixture-camera-cleaning")
    }

    @Test func productDetail() throws {
        let guest: ProductDetail = try Fixture.decode("product_detail")
        #expect(guest.specifications.first == .init(name: "Driver", value: "40mm dynamic"))
        #expect(guest.wholesale == nil && !guest.variants.isEmpty)
        let business: ProductDetail = try Fixture.decode("product_detail_wholesale")
        #expect(business.wholesale?.first?.unitPrice(quantity: 10) == 199920)
    }

    @Test func specsToleratesOtherShapes() throws {
        var product = try JSONSerialization.jsonObject(with: Fixture.data("product_detail")) as! [String: Any]
        func specs(_ value: Any) throws -> [ProductDetail.Spec] {
            product["specs"] = value
            let detail: ProductDetail = try APIClient.decode(JSONSerialization.data(withJSONObject: product))
            return detail.specifications
        }
        #expect(try specs(["Weight": 250, "Colour": "Black"]) == [.init(name: "Colour", value: "Black"), .init(name: "Weight", value: "250")])
        #expect(try specs(["loose text"]).isEmpty)
        #expect(try specs(NSNull()).isEmpty)
    }

    @Test func cartAndProblems() throws {
        let cart: CartQuote = try Fixture.decode("cart")
        #expect(cart.canCheckOut && cart.itemCount == 3)
        #expect(cart.totalMinor == cart.subtotalMinor + cart.shippingMinor)
        let broken: CartQuote = try Fixture.decode("quote_problems")
        #expect(broken.problems.map(\.code) == ["insufficient_stock", "unavailable"])
        #expect(!broken.canCheckOut)
    }

    @Test func orders() throws {
        let list: Page<OrderSummary> = try Fixture.decode("orders")
        #expect(list.total == list.items.count)
        let order: Order = try Fixture.decode("order_delivered")
        let parcel = try #require(order.vendorOrders.first), shipment = try #require(parcel.shipments.first)
        #expect(shipment.history.map(\.status) == ["dispatched", "in_transit", "delivered"])
        #expect(shipment.trackingPage != nil)
        #expect(!order.canCancel && !order.canPay())
        let cancelled: Order = try Fixture.decode("order_cancelled")
        #expect(cancelled.refunds.first?.amountMinor == 254800)
    }

    @Test func returnableQuantityCountsOpenRequests() throws {
        let order: Order = try Fixture.decode("order_delivered")
        let lines = order.vendorOrders[0].lines, delivered = try #require(order.vendorOrders[0].deliveredAt)
        // Two bought, one already asked for; the other line is untouched.
        #expect(order.returnableQuantity(of: lines[0], windowDays: 7, at: delivered.addingTimeInterval(60)) == 1)
        #expect(order.returnableQuantity(of: lines[1], windowDays: 7, at: delivered.addingTimeInterval(60)) == 1)
        #expect(order.returnableQuantity(of: lines[0], windowDays: 7, at: delivered.addingTimeInterval(8 * 86_400)) == 0)
    }

    @Test func heldOrdersCanBePaidUntilTheHoldEnds() throws {
        let order: Order = try Fixture.decode("order_payment_failed"), hold = try #require(order.holdExpiresAt)
        #expect(order.canPay(at: hold.addingTimeInterval(-1)))
        #expect(!order.canPay(at: hold.addingTimeInterval(1)))
    }

    @Test func checkoutAndPayments() throws {
        let cod: CheckoutResult = try Fixture.decode("checkout_cod")
        #expect(cod.payment == nil && !cod.replay)
        let online: CheckoutResult = try Fixture.decode("checkout_sandbox")
        #expect(online.payment?.redirectUrl != nil)
        #expect(try Fixture.decode("payment_failed", as: Payment.self).failureReason == "Declined or cancelled")
        #expect(try Fixture.decode("payment_succeeded", as: Payment.self).status == "succeeded")
        #expect(try Fixture.decode("invoices", as: Page<Invoice>.self).items.allSatisfy { !$0.isPayable })
    }

    @Test func tradeAndServices() throws {
        #expect(try Fixture.decode("services", as: Page<Service>.self).items.count == 1)
        #expect(try Fixture.decode("service_detail", as: ServiceDetail.self).hours.count == 7)
        #expect(try Fixture.decode("slots", as: SlotList.self).zone.identifier == "Asia/Kolkata")
        #expect(try Fixture.decode("bookings", as: Page<Booking>.self).items.first?.serviceTitle != nil)
        #expect(try Fixture.decode("booking_detail", as: Booking.self).messages?.first?.fromCustomer == true)
        #expect(try Fixture.decode("rfqs", as: Page<RFQSummary>.self).items.first?.openQuotes == 0)
        let open: RFQDetail = try Fixture.decode("rfq_detail_open")
        #expect(open.canWithdraw && open.neededBy != nil && open.quotations.isEmpty)
    }

    @Test func quotationRules() throws {
        let request: RFQDetail = try Fixture.decode("handmade_rfq_detail_quoted")
        let quote = try #require(request.quotations.first)
        #expect(quote.totalMinor == 24000 * 500 + 150000)
        #expect(request.canAccept(quote, today: try #require(CalendarDay("2099-12-31"))))
        #expect(!request.canAccept(quote, today: try #require(CalendarDay("2100-01-01"))))
    }

    @Test func accountAndSupport() throws {
        struct Me: Decodable { let user: User? }
        let buyer = try #require(try Fixture.decode("me_buyer", as: Me.self).user)
        #expect(buyer.wholesale && buyer.vendors.isEmpty)
        #expect(try Fixture.decode("me_seller", as: Me.self).user?.vendors.count == 1)
        #expect(try Fixture.decode("me_guest", as: Me.self).user == nil)
        #expect(try Fixture.decode("addresses", as: Page<Address>.self).items.first?.postalCode == "580020")
        #expect(try Fixture.decode("sessions", as: Page<DeviceSession>.self).items.contains { $0.current })
        let preferences: NotificationPreferences = try Fixture.decode("notification_preferences")
        #expect(preferences.isOn(.email, .transactional) && !preferences.isAvailable(.push))
        #expect(try Fixture.decode("notifications", as: NotificationList.self).items.allSatisfy { $0.destination != nil })
        #expect(try Fixture.decode("tickets", as: Page<TicketSummary>.self).items.isEmpty == false)
        #expect(try Fixture.decode("ticket_detail", as: Ticket.self).messages.count == 1)
    }

    @Test func vendorOrders() throws {
        let list: Page<VendorOrder> = try Fixture.decode("fulfilment_list")
        #expect(list.items.first?.nextAction == .pack)
        #expect(list.items.last?.nextAction == nil)
    }

    @Test func unknownStatusesStillHaveALabel() {
        #expect(Status(rawValue: "awaiting_customs").label == "Awaiting customs")
        #expect(Status(rawValue: "awaiting_customs").tone == .neutral)
    }
}
