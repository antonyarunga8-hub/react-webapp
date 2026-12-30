package com.apseshopping.app.data

import com.apseshopping.app.core.MoneyFormatter
import com.apseshopping.app.data.api.AppConfig
import com.apseshopping.app.data.api.ApseJson
import com.apseshopping.app.data.api.Booking
import com.apseshopping.app.data.api.Category
import com.apseshopping.app.data.api.CheckoutResponse
import com.apseshopping.app.data.api.FulfilmentDetail
import com.apseshopping.app.data.api.Fulfilment
import com.apseshopping.app.data.api.Invoice
import com.apseshopping.app.data.api.Items
import com.apseshopping.app.data.api.MeResponse
import com.apseshopping.app.data.api.NotificationPage
import com.apseshopping.app.data.api.NotificationPreferences
import com.apseshopping.app.data.api.Order
import com.apseshopping.app.data.api.OrderSummary
import com.apseshopping.app.data.api.Payment
import com.apseshopping.app.data.api.Product
import com.apseshopping.app.data.api.ProductImage
import com.apseshopping.app.data.api.ProductPage
import com.apseshopping.app.data.api.Quote
import com.apseshopping.app.data.api.Rfq
import com.apseshopping.app.data.api.Service
import com.apseshopping.app.data.api.SlotPage
import com.apseshopping.app.data.api.Suggestions
import com.apseshopping.app.data.api.Ticket
import com.apseshopping.app.fixture
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** Every model is read from JSON the real server sent. */
@RunWith(RobolectricTestRunner::class)
class ApiParsingTest {
    private inline fun <reified T> read(name: String): T = ApseJson.decodeFromString(fixture(name))

    @Test
    fun `configuration carries the market and payment methods`() {
        val config = read<AppConfig>("config")
        assertEquals("INR", config.market.currency)
        assertEquals(7, config.returns.windowDays)
        assertEquals(listOf("cod" to "offline", "sandbox" to "redirect"), config.paymentMethods.map { it.key to it.mode })
        assertEquals("₹2,499", MoneyFormatter(config.market.currency, config.market.locale).format(249_900))
    }

    @Test
    fun `product lists have prices, stock and facets`() {
        val page = read<ProductPage>("products")
        val first = page.items.first()
        assertTrue(first.isDemo)
        assertEquals(249_900L, first.defaultVariant?.priceMinor)
        assertNull("no rating must stay empty, not become zero", first.ratingAvg)
        assertTrue(page.facets!!.categories.isNotEmpty())
        assertEquals(199_920L, read<ProductPage>("products_wholesale").items.first().wholesale?.priceMinor)
    }

    @Test
    fun `product detail has variants and specs, and wholesale terms only for a verified business`() {
        val guest = read<Product>("product")
        assertEquals(1, guest.variants.size)
        assertEquals(listOf("Battery", "30 hours"), guest.specs.first { it[0] == "Battery" })
        assertTrue(guest.wholesale.isEmpty())
        assertEquals(10, read<Product>("product_wholesale").wholesale.single().moq)
    }

    @Test
    fun `pictures that are not photographs are labelled`() {
        assertEquals("Illustration", ProductImage("/x", origin = "illustration").originLabel)
        assertEquals("Generated image", ProductImage("/x", origin = "generated").originLabel)
        assertNull(ProductImage("/x", origin = "photograph").originLabel)
    }

    @Test
    fun `a quote reports the server's problems`() {
        val quote = read<Quote>("quote_problems")
        assertEquals(listOf("insufficient_stock", "unavailable"), quote.problems.map { it.code })
        assertEquals(40, quote.problems.first().available)
        assertEquals("a total larger than an Int", 15_006_001_500L, quote.totalMinor)
        assertFalse(quote.isEmpty)
        assertEquals(10, read<Quote>("cart_wholesale").problems.single().moq)
    }

    @Test
    fun `checkout answers differ for cash and online payment`() {
        val cash = read<CheckoutResponse>("checkout_cod")
        assertEquals("confirmed", cash.order.status)
        assertNull(cash.payment)
        val online = read<CheckoutResponse>("checkout_sandbox")
        assertTrue(online.order.awaitingPayment)
        assertNotNull(online.payment?.redirectUrl)
        assertTrue(online.order.canCancel)
    }

    @Test
    fun `a delivered order has tracking events and its return`() {
        val order = read<Order>("order_delivered")
        val parcel = order.parcels.single()
        assertEquals(listOf("dispatched", "delivered"), parcel.shipments.single().events.map { it.status })
        assertEquals(parcel.items.single().id, order.returns.single().orderItemId)
        assertFalse(order.canCancel)
        assertEquals(listOf("Fixture Buyer", "1 Test Road", "Hubli, 580020", "9000000000"), order.address.lines)
        assertEquals(2, read<Items<OrderSummary>>("orders").total)
    }

    @Test
    fun `payments show their state`() {
        assertEquals("pending", read<Payment>("payment_pending").status)
        assertEquals("Declined or cancelled", read<Payment>("payment_failed").failureReason)
        assertNull(read<Payment>("payment_succeeded").redirectUrl)
    }

    @Test
    fun `a quotation request holds the whole negotiation`() {
        val rfq = read<Rfq>("rfq_quoted")
        assertEquals("negotiating", rfq.status)
        assertEquals(listOf("vendor", "buyer", "vendor"), rfq.quotations.map { it.proposedBy })
        assertEquals(1, rfq.quotations.count { it.status == "submitted" })
        assertEquals(listOf("vendor", "buyer"), rfq.messages.map { it.senderSide })
    }

    @Test
    fun `accounts say who sells and who may buy wholesale`() {
        assertTrue(read<MeResponse>("me_buyer").user!!.wholesale)
        assertEquals("ApseShopping", read<MeResponse>("me_seller").user!!.vendors.single().name)
        assertNull(read<MeResponse>("me_guest").user)
    }

    @Test
    fun `services, bookings, support and seller orders can be read`() {
        assertEquals(80_000L, read<Service>("service").priceMinor)
        assertEquals("Asia/Kolkata", read<SlotPage>("slots").timeZone)
        assertTrue(read<Items<Booking>>("bookings").items.first().canCancel)
        assertFalse(read<Ticket>("ticket").messages.single().fromStaff)
        assertEquals(229_810L, read<Items<Fulfilment>>("vendor_fulfilment").items.first().payableMinor)
        assertEquals("delivered", read<FulfilmentDetail>("vendor_fulfilment_detail").item.status)
        assertTrue(read<Items<Category>>("categories").items.size > 5)
        assertFalse(read<Suggestions>("suggestions").isEmpty)
        assertEquals(3, read<NotificationPage>("notifications").unread)
        assertEquals(false, read<NotificationPreferences>("notification_preferences").available["push"])
        assertFalse("order invoices are paid through the order", read<Items<Invoice>>("invoices").items.first().payable)
    }
}
