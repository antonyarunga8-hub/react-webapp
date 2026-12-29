package com.apseshopping.app.domain

import com.apseshopping.app.core.ApiException
import com.apseshopping.app.core.userMessage
import com.apseshopping.app.data.api.Payment
import java.io.IOException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow

sealed interface PaymentState {
    /** Not decided yet. [connectionLost] means the last check did not get through. */
    data class Waiting(val payment: Payment? = null, val connectionLost: Boolean = false) : PaymentState
    data class Succeeded(val payment: Payment) : PaymentState
    data class Failed(val payment: Payment, val reason: String?) : PaymentState

    /** Checking stopped without an answer. The payment may still arrive. */
    data class Undecided(val payment: Payment?) : PaymentState
    data class Unavailable(val message: String) : PaymentState
}

/**
 * Asks the server for the payment status until it is final. The server re-checks with the provider each
 * time. Coming back from the payment page proves nothing, so it only ever leads here.
 */
class PaymentPoller(private val fetch: suspend (String) -> Payment) {
    fun watch(paymentId: String): Flow<PaymentState> = flow {
        emit(PaymentState.Waiting())
        var last: Payment? = null
        for (pause in PAUSES) {
            val state = try {
                val payment = fetch(paymentId).also { last = it }
                when (payment.status) {
                    "succeeded" -> PaymentState.Succeeded(payment)
                    "failed", "cancelled" -> PaymentState.Failed(payment, payment.failureReason)
                    else -> PaymentState.Waiting(payment)
                }
            } catch (e: ApiException) {
                if (e.status == 429 || e.status >= 500) PaymentState.Waiting(last) else PaymentState.Unavailable(e.userMessage)
            } catch (_: IOException) {
                PaymentState.Waiting(last, connectionLost = true)
            }
            emit(state)
            if (state !is PaymentState.Waiting) return@flow
            delay(pause)
        }
        emit(PaymentState.Undecided(last))
    }

    companion object {
        /** Quick at first, then every 5 and 10 seconds: about five minutes in all. */
        val PAUSES: List<Long> = List(10) { 2_000L } + List(20) { 5_000L } + List(18) { 10_000L }
    }
}
