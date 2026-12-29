package com.apseshopping.app.data.repo

import com.apseshopping.app.data.api.ApseApi
import com.apseshopping.app.data.api.BodyRequest
import com.apseshopping.app.data.api.BookRequest
import com.apseshopping.app.data.api.CounterOffer
import com.apseshopping.app.data.api.NewRfq
import com.apseshopping.app.data.api.ReviewRequest
import com.apseshopping.app.data.local.ResponseCache
import java.time.LocalDate

/** Services, bookings, quotation requests, and the seller's own orders. */
class TradeRepository(private val api: ApseApi, private val cache: ResponseCache) {
    suspend fun services(query: String) =
        cache.shared("services:$query") { api.services(query.trim().ifEmpty { null }) }.map { it.items }

    suspend fun service(slug: String) = cache.shared("service:$slug") { api.service(slug) }
    suspend fun slots(slug: String, date: LocalDate) = api.slots(slug, date.toString()) // never cached: a slot can go at any moment
    suspend fun book(slug: String, request: BookRequest) = api.book(slug, request)

    suspend fun bookings() = cache.personal("bookings") { api.bookings() }.map { it.items }
    suspend fun booking(id: String) = cache.personal("booking:$id") { api.booking(id) }
    suspend fun messageBooking(id: String, body: String) = api.messageBooking(id, BodyRequest(body))
    suspend fun cancelBooking(id: String) = api.cancelBooking(id)
    suspend fun reviewBooking(id: String, review: ReviewRequest) = api.reviewBooking(id, review)

    suspend fun rfqs() = cache.personal("rfqs") { api.rfqs() }.map { it.items }
    suspend fun rfq(id: String) = cache.personal("rfq:$id") { api.rfq(id) }
    suspend fun createRfq(rfq: NewRfq) = api.createRfq(rfq)
    suspend fun messageRfq(id: String, vendorId: String, body: String) = api.messageRfq(id, BodyRequest(body, vendorId))
    suspend fun counterOffer(id: String, offer: CounterOffer) = api.counterOffer(id, offer)
    suspend fun acceptQuotation(id: String) = api.acceptQuotation(id)
    suspend fun confirmDelivery(id: String) = api.confirmRfqDelivery(id)
    suspend fun cancelRfq(id: String) = api.cancelRfq(id)

    suspend fun sellerOrders(status: String?, offset: Int) =
        cache.personal("seller:$status:$offset") { api.fulfilment(status, SELLER_PAGE, offset) }

    suspend fun sellerOrder(id: String) = cache.personal("seller-order:$id") { api.fulfilmentDetail(id) }

    suspend fun sellerAction(id: String, action: String, fields: Map<String, String> = emptyMap()) =
        api.fulfilmentAction(id, action, fields)

    companion object {
        const val SELLER_PAGE = 50
    }
}
