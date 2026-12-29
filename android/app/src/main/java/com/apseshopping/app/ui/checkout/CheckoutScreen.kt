package com.apseshopping.app.ui.checkout

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ShoppingCart
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.apseshopping.app.data.api.SavedAddress
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnResult
import com.apseshopping.app.ui.cart.Problems
import com.apseshopping.app.ui.cart.Totals
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.Choice
import com.apseshopping.app.ui.components.Fact
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.components.SwitchRow
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.money
import com.apseshopping.app.ui.nav.Route

@Composable
fun CheckoutScreen() = RequireSignIn("Checkout") {
    val vm = containerViewModel { c, saved -> CheckoutViewModel(c, saved) }
    val navigator = LocalNavigator.current
    val state by vm.data.state.collectAsStateWithLifecycle()
    val form by vm.form.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()

    OnResult(vm.actions) { result ->
        if (result is OrderPlaced) {
            navigator.replace(
                if (result.paymentId != null) Route.PaymentStatus(result.paymentId, result.redirectUrl) else Route.OrderDetail(result.orderId, result.note),
            )
        }
    }

    AppScreen("Checkout", vm.actions) { modifier ->
        LoadContent(state, vm.data::refresh, modifier) { data ->
            if (data.quote.isEmpty) {
                MessageState(
                    "Your cart is empty",
                    "If you just placed an order, it is in Orders.",
                    icon = Icons.Outlined.ShoppingCart,
                    actionLabel = "See orders",
                ) { navigator.tab(Route.Orders) }
            } else {
                CheckoutForm(data, form, busy, vm)
            }
        }
    }
}

@Composable
private fun CheckoutForm(data: CheckoutData, form: CheckoutDraft, busy: Boolean, vm: CheckoutViewModel) = ScrollColumn {
    Problems(data.quote.problems, busy, onRemove = null)

    Panel {
        SectionTitle("Delivery address")
        for (address in data.addresses) {
            Choice(address.title(), form.addressId == address.id, address.detail()) { vm.change(form.copy(addressId = address.id)) }
        }
        if (data.addresses.isNotEmpty()) Choice("Use a new address", form.addressId == null) { vm.change(form.copy(addressId = null)) }
        if (form.addressId == null) {
            AddressForm(form.address, form.errors) { vm.change(form.copy(address = it)) }
            SwitchRow("Save this address", form.saveAddress) { vm.change(form.copy(saveAddress = it)) }
        } else {
            form.errors["postal_code"]?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        }
    }

    Panel {
        SectionTitle("Payment")
        if (data.methods.isEmpty()) Quiet("No payment method is available right now. Try again later or contact support.")
        for (method in data.methods) {
            val detail = when (method.mode) {
                "redirect" -> "Opens the payment provider's page in your browser."
                "phone" -> "Sends a request to your phone to approve."
                else -> null
            }
            Choice(method.label, form.methodKey == method.key, detail) { vm.change(form.copy(methodKey = method.key)) }
        }
        if (data.methods.find { it.key == form.methodKey }?.mode == "phone") {
            Field("Phone number to charge", form.payPhone, { vm.change(form.copy(payPhone = it)) }, error = form.errors["phone_to_charge"], keyboard = KeyboardType.Phone, max = 20)
        }
        if (data.quote.channel == "wholesale") {
            Field("Purchase order reference (optional)", form.poReference, { vm.change(form.copy(poReference = it)) }, max = 60)
        }
    }

    Panel {
        SectionTitle("Your order")
        for (line in data.quote.lines) Fact("${line.qty} × ${line.name}", money(line.lineMinor, data.quote.currency))
    }
    Totals(data.quote)

    if (form.unanswered) {
        Surface(
            color = MaterialTheme.colorScheme.secondaryContainer,
            shape = MaterialTheme.shapes.medium,
            modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        ) {
            Text(
                "We did not get an answer, so we cannot say yet whether your order went through. Tap the button again: if the order already exists you will get that one, not a second.",
                Modifier.padding(16.dp),
            )
        }
    }
    MainButton(
        if (form.unanswered) "Try again" else "Place order for ${money(data.quote.totalMinor, data.quote.currency)}",
        busy,
        enabled = data.quote.problems.isEmpty() && data.methods.isNotEmpty(),
    ) { vm.placeOrder() }
    Quiet("Prices and stock are checked again when you place the order.")
}

private fun SavedAddress.title() = label?.takeIf { it.isNotBlank() } ?: name
fun SavedAddress.detail() = listOfNotNull(name.takeIf { !label.isNullOrBlank() }, line1, line2, city, region, postalCode, phone).filter { it.isNotBlank() }.joinToString(", ")
