package com.apseshopping.app.data.repo

import com.apseshopping.app.data.api.ApseApi
import com.apseshopping.app.data.api.CartItem
import com.apseshopping.app.data.api.MergeRequest
import com.apseshopping.app.data.api.QtyRequest
import com.apseshopping.app.data.api.Quote
import com.apseshopping.app.data.api.QuoteRequest
import com.apseshopping.app.data.local.GuestCartDao
import com.apseshopping.app.data.local.GuestCartLine
import com.apseshopping.app.data.session.SessionManager
import java.time.Clock
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * The basket. Before sign-in it lives on the device; afterwards on the server.
 * The server prices both, and its `problems` are shown as they are.
 */
class CartRepository(
    private val api: ApseApi,
    private val guest: GuestCartDao,
    private val session: SessionManager,
    private val mode: ShoppingMode,
    scope: CoroutineScope,
    private val clock: Clock = Clock.systemUTC(),
) {
    private val mutex = Mutex()
    private val serverCount = MutableStateFlow(0)

    /** The code typed in the basket, carried to checkout. The server checks it again there. */
    val promo = MutableStateFlow<String?>(null)

    val count: StateFlow<Int> = combine(session.user, serverCount, guest.count()) { user, server, local ->
        if (user != null) server else local
    }.stateIn(scope, SharingStarted.Eagerly, 0)

    suspend fun load(): Quote = mutex.withLock { loadLocked() }

    /** Adds to what is already in the basket. */
    suspend fun add(variantId: String, qty: Int) = mutex.withLock {
        if (session.signedIn) {
            mergeLocked()
            val current = api.cart(mode.current.key, null).lines.find { it.variantId == variantId }?.qty ?: 0
            api.setCartItem(variantId, QtyRequest(current + qty))
            loadLocked()
        } else {
            val current = guest.find(variantId)
            guest.save(GuestCartLine(variantId, (current?.qty ?: 0) + qty, current?.addedAt ?: clock.millis()))
        }
    }

    suspend fun setQty(variantId: String, qty: Int): Quote = mutex.withLock {
        if (session.signedIn) {
            api.setCartItem(variantId, QtyRequest(qty))
        } else if (qty <= 0) {
            guest.delete(listOf(variantId))
        } else {
            guest.save(GuestCartLine(variantId, qty, guest.find(variantId)?.addedAt ?: clock.millis()))
        }
        loadLocked()
    }

    /** Sends the guest basket after sign-in. Lines leave the device only after the server has them. */
    suspend fun mergeGuestCart() = mutex.withLock { mergeLocked() }

    /** After an order, or a sign-out. */
    fun reset() {
        serverCount.value = 0
        promo.value = null
    }

    private suspend fun loadLocked(): Quote {
        if (session.signedIn) {
            mergeLocked() // finishes a merge that failed earlier
            return api.cart(mode.current.key, promo.value).also { serverCount.value = it.itemCount }
        }
        val items = guest.all().map { CartItem(it.variantId, it.qty) }
        return api.quote(QuoteRequest(items, Channel.RETAIL.key, promo.value.takeIf { items.isNotEmpty() }))
    }

    private suspend fun mergeLocked() {
        for (lines in guest.all().chunked(MAX_LINES)) {
            // The server keeps the larger quantity, so sending the same lines twice is harmless.
            api.mergeCart(MergeRequest(lines.map { CartItem(it.variantId, it.qty) }))
            guest.delete(lines.map { it.variantId })
        }
    }

    private companion object {
        const val MAX_LINES = 100
    }
}
