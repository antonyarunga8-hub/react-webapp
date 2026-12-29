package com.apseshopping.app.ui.checkout

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.core.ApiException
import com.apseshopping.app.core.isConnectionProblem
import com.apseshopping.app.data.api.ApseJson
import com.apseshopping.app.data.api.CheckoutRequest
import com.apseshopping.app.data.api.PaymentMethod
import com.apseshopping.app.data.api.Quote
import com.apseshopping.app.data.api.SavedAddress
import com.apseshopping.app.data.local.Loaded
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.valueOrNull
import java.io.IOException
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable

data class CheckoutData(val quote: Quote, val addresses: List<SavedAddress>, val methods: List<PaymentMethod>)

/** Everything chosen on the page. [unanswered] is true after a request that got no reply. */
@Serializable
data class CheckoutDraft(
    val addressId: String? = null,
    val address: AddressDraft = AddressDraft(),
    val saveAddress: Boolean = true,
    val methodKey: String? = null,
    val payPhone: String = "",
    val poReference: String = "",
    val errors: Map<String, String> = emptyMap(),
    val unanswered: Boolean = false,
)

data class OrderPlaced(val orderId: String, val paymentId: String?, val redirectUrl: String?, val note: String?)

class CheckoutViewModel(private val container: AppContainer, private val saved: SavedStateHandle) : ViewModel() {
    private val restored = saved.get<String>(FORM)?.let { runCatching { ApseJson.decodeFromString<CheckoutDraft>(it) }.getOrNull() }
    private val _form = MutableStateFlow(restored ?: CheckoutDraft(address = AddressDraft.of(container.session.user.value)))
    val form = _form.asStateFlow()
    private var choicesMade = restored != null

    val actions = Actions(viewModelScope)
    val data = Loader(viewModelScope) { Loaded(load()) }

    init {
        data.refresh()
    }

    fun change(form: CheckoutDraft) {
        // Editing a field clears its message.
        val errors = if (form.address != _form.value.address || form.addressId != _form.value.addressId || form.payPhone != _form.value.payPhone) emptyMap() else form.errors
        store(form.copy(errors = errors))
    }

    fun placeOrder() {
        val data = data.state.value.valueOrNull ?: return
        val form = _form.value
        val market = container.catalogue.config.value?.market ?: return
        val method = data.methods.find { it.key == form.methodKey } ?: return actions.say("Choose how you want to pay.")
        val savedAddress = data.addresses.find { it.id == form.addressId }
        val errors = buildMap {
            if (savedAddress == null) putAll(form.address.check(market))
            if (method.mode == "phone" && form.payPhone.filter(Char::isDigit).length < 7) put("phone_to_charge", "Enter the phone number to charge.")
        }
        if (errors.isNotEmpty()) {
            store(form.copy(errors = errors))
            return actions.say("Check the marked fields.")
        }
        val address = savedAddress?.toInput() ?: form.address.toInput(market.country)
        val request = CheckoutRequest(
            address = address,
            paymentMethod = method.key,
            channel = data.quote.channel,
            promo = container.cart.promo.value,
            phone = form.payPhone.trim().takeIf { method.mode == "phone" },
            poReference = form.poReference.trim().ifEmpty { null },
        )
        actions.run(::handleFailure) {
            val placed = container.orders.checkout(data.quote, request)
            store(form.copy(unanswered = false, errors = emptyMap()))
            if (savedAddress == null && form.saveAddress) {
                try {
                    container.account.saveAddress(address, isDefault = data.addresses.isEmpty())
                } catch (_: IOException) {
                    // The order is placed; an unsaved address is not worth an alarm.
                }
            }
            OrderPlaced(
                orderId = placed.order.id,
                paymentId = placed.payment?.id,
                redirectUrl = placed.payment?.redirectUrl,
                note = when {
                    placed.paymentError != null -> "Your order is held, but payment did not start: ${placed.paymentError}"
                    placed.replay -> "This order had already gone through. It was not placed twice."
                    else -> "Thank you. Your order is placed."
                },
            )
        }
    }

    private fun handleFailure(e: Exception): Boolean {
        val form = _form.value
        when {
            // The order may or may not exist. Keep everything as it is so that a retry is the same request.
            e.isConnectionProblem || (e is ApiException && e.status >= 500) -> {
                store(form.copy(unanswered = true))
                return true
            }
            e is ApiException -> {
                store(form.copy(unanswered = false, errors = e.fields.mapKeys { it.key.removePrefix("address.") }))
                if (e.code in REPRICE) data.refresh()
            }
        }
        return false
    }

    private suspend fun load(): CheckoutData = coroutineScope {
        val quote = async { container.cart.load() }
        val addresses = async { container.account.addresses().value }
        val config = container.catalogue.loadConfig()
        val result = CheckoutData(quote.await(), addresses.await(), config.paymentMethods)
        if (!choicesMade) {
            choicesMade = true
            store(_form.value.copy(addressId = result.addresses.firstOrNull()?.id, methodKey = result.methods.firstOrNull()?.key))
        }
        result
    }

    private fun store(form: CheckoutDraft) {
        _form.value = form
        saved[FORM] = ApseJson.encodeToString(CheckoutDraft.serializer(), form)
    }

    private companion object {
        const val FORM = "form"

        /** Refusals that mean the basket on screen is out of date. */
        val REPRICE = setOf("cart_changed", "insufficient_stock", "cart_empty", "payment_method_unavailable", "wholesale_not_verified")
    }
}
