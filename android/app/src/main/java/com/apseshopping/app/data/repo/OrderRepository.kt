package com.apseshopping.app.data.repo

import com.apseshopping.app.data.api.ApseApi
import com.apseshopping.app.data.api.CheckoutRequest
import com.apseshopping.app.data.api.CheckoutResponse
import com.apseshopping.app.data.api.Invoice
import com.apseshopping.app.data.api.Items
import com.apseshopping.app.data.api.Order
import com.apseshopping.app.data.api.OrderSummary
import com.apseshopping.app.data.api.PayRequest
import com.apseshopping.app.data.api.Payment
import com.apseshopping.app.data.api.Quote
import com.apseshopping.app.data.api.ReasonRequest
import com.apseshopping.app.data.api.ReturnRequest
import com.apseshopping.app.data.local.Loaded
import com.apseshopping.app.data.local.ResponseCache
import com.apseshopping.app.domain.CheckoutAttempts

class OrderRepository(
    private val api: ApseApi,
    private val cache: ResponseCache,
    private val cart: CartRepository,
    private val attempts: CheckoutAttempts,
) {
    /** Places the order for [basket]. Calling it again after a lost answer cannot order twice. */
    suspend fun checkout(basket: Quote, request: CheckoutRequest): CheckoutResponse {
        val fingerprint = basket.lines.map { "${it.variantId}x${it.qty}" }.sorted().joinToString(prefix = request.channel + ":")
        val response = api.checkout(attempts.keyFor(fingerprint), request)
        attempts.finished()
        cart.reset()
        return response
    }

    suspend fun orders(offset: Int): Loaded<Items<OrderSummary>> =
        cache.personal("orders:$offset") { api.orders(PAGE, offset) }

    suspend fun order(id: String): Loaded<Order> = cache.personal("order:$id") { api.order(id) }

    suspend fun cancel(id: String, reason: String): Order = api.cancelOrder(id, ReasonRequest(reason))

    suspend fun requestReturn(itemId: String, request: ReturnRequest) = api.requestReturn(itemId, request)

    suspend fun payOrder(id: String, provider: String, phone: String?): Payment = api.payOrder(id, PayRequest(provider, phone))

    suspend fun payInvoice(id: String, provider: String, phone: String?): Payment = api.payInvoice(id, PayRequest(provider, phone))

    suspend fun payment(id: String): Payment = api.payment(id)

    suspend fun invoices(): Loaded<List<Invoice>> = cache.personal("invoices") { api.invoices() }.map { it.items }

    companion object {
        const val PAGE = 24
    }
}
