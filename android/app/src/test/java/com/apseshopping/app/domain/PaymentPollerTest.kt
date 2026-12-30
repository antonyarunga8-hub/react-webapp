package com.apseshopping.app.domain

import com.apseshopping.app.core.ApiException
import com.apseshopping.app.core.NoConnectionException
import com.apseshopping.app.data.api.ApseJson
import com.apseshopping.app.data.api.Payment
import com.apseshopping.app.fixture
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class PaymentPollerTest {
    private val pending = ApseJson.decodeFromString<Payment>(fixture("payment_pending"))
    private val succeeded = ApseJson.decodeFromString<Payment>(fixture("payment_succeeded"))
    private val failed = ApseJson.decodeFromString<Payment>(fixture("payment_failed"))

    /** Gives each answer in turn, then keeps giving the last one. */
    private class Script(vararg val answers: () -> Payment) : suspend (String) -> Payment {
        var calls = 0
        override suspend fun invoke(id: String): Payment = answers[minOf(calls++, answers.lastIndex)]()
    }

    @Test
    fun `waits until the server says it succeeded, then stops`() = runTest {
        val script = Script({ pending }, { pending }, { succeeded })
        val states = PaymentPoller(script).watch(pending.id).toList()
        assertEquals(
            listOf(PaymentState.Waiting(), PaymentState.Waiting(pending), PaymentState.Waiting(pending), PaymentState.Succeeded(succeeded)),
            states,
        )
        assertEquals(3, script.calls)
        assertEquals(4_000L, currentTime)
    }

    @Test
    fun `reports a failed payment with its reason`() = runTest {
        assertEquals(PaymentState.Failed(failed, "Declined or cancelled"), PaymentPoller(Script({ failed })).watch("p").toList().last())
    }

    @Test
    fun `treats a cancelled payment as final`() = runTest {
        val cancelled = pending.copy(status = "cancelled")
        assertEquals(PaymentState.Failed(cancelled, null), PaymentPoller(Script({ cancelled })).watch("p").toList().last())
    }

    @Test
    fun `keeps trying through lost connections and server trouble`() = runTest {
        val script = Script({ pending }, { throw NoConnectionException() }, { throw ApiException(503, "http_503", "") }, { succeeded })
        val states = PaymentPoller(script).watch("p").toList()
        assertEquals(PaymentState.Waiting(pending, connectionLost = true), states[2])
        assertEquals(PaymentState.Waiting(pending), states[3])
        assertEquals(PaymentState.Succeeded(succeeded), states.last())
    }

    @Test
    fun `stops when the payment is not this person's`() = runTest {
        val script = Script({ throw ApiException(404, "not_found", "Payment not found.") })
        assertEquals(PaymentState.Unavailable("Payment not found."), PaymentPoller(script).watch("p").toList().last())
        assertEquals(1, script.calls)
    }

    @Test
    fun `gives up without claiming success or failure`() = runTest {
        val states = PaymentPoller(Script({ pending })).watch("p").toList()
        assertEquals(PaymentState.Undecided(pending), states.last())
        assertTrue(states.none { it is PaymentState.Succeeded || it is PaymentState.Failed })
        assertEquals(PaymentPoller.PAUSES.sum(), currentTime)
    }

    @Test
    fun `an unknown status is not taken for success`() = runTest {
        val odd = pending.copy(status = "authorised")
        assertTrue(PaymentPoller(Script({ odd })).watch("p").toList().none { it is PaymentState.Succeeded })
    }
}
