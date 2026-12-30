package com.apseshopping.app.ui.orders

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.core.Dates
import com.apseshopping.app.data.api.Order
import com.apseshopping.app.data.api.OrderItem
import com.apseshopping.app.data.api.Shipment
import com.apseshopping.app.data.api.VendorParcel
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnResult
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.checkout.PayChoices
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.Fact
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.Picture
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SecondButton
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.components.StatusChip
import com.apseshopping.app.ui.components.openWebPage
import com.apseshopping.app.ui.components.statusLabel
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.money
import com.apseshopping.app.ui.nav.Route

class OrderViewModel(private val container: AppContainer, private val id: String) : ViewModel() {
    val order = Loader(viewModelScope) { container.orders.order(id) }
    val actions = Actions(viewModelScope)

    fun cancel(reason: String) = actions.run {
        order.set(container.orders.cancel(id, reason))
        actions.say("Your order is cancelled.")
    }

    /** Uses the order's own id: a link may have opened this screen by order number. */
    fun pay(orderId: String, provider: String, phone: String?) = actions.run {
        val payment = container.orders.payOrder(orderId, provider, phone)
        Route.PaymentStatus(payment.id, payment.redirectUrl)
    }
}

@Composable
fun OrderScreen(route: Route.OrderDetail) = RequireSignIn("Order") {
    val vm = containerViewModel { c, _ -> OrderViewModel(c, route.id) }
    val navigator = LocalNavigator.current
    val state by vm.order.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    OnShown { vm.order.refresh() }
    OnResult(vm.actions) { if (it is Route) navigator.open(it) }
    AppScreen("Order", vm.actions) { modifier ->
        LoadContent(state, vm.order::refresh, modifier) { order ->
            OrderContent(order, route.note, busy, vm::cancel) { provider, phone -> vm.pay(order.id, provider, phone) }
        }
    }
}

@Composable
private fun OrderContent(order: Order, note: String?, busy: Boolean, onCancel: (String) -> Unit, onPay: (String, String?) -> Unit) {
    val navigator = LocalNavigator.current
    var cancelling by rememberSaveable { mutableStateOf(false) }
    ScrollColumn {
        if (note != null) {
            Surface(Modifier.fillMaxWidth(), MaterialTheme.shapes.medium, MaterialTheme.colorScheme.secondaryContainer) { Text(note, Modifier.padding(16.dp)) }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                SectionTitle(order.number)
                Quiet("Placed ${Dates.dateTime(order.createdAt)}")
            }
            StatusChip(order.status)
        }
        order.cancelledReason?.let { Quiet("Reason: $it") }
        if (order.awaitingPayment) {
            Panel {
                SectionTitle("Finish paying")
                if (order.holdExpiresAt != null) Text("Your items are held until ${Dates.dateTime(order.holdExpiresAt)}. After that the order is cancelled.")
                PayChoices(money(order.totalMinor, order.currency), busy, onPay)
            }
        }
        for (parcel in order.parcels) Parcel(order, parcel)
        ReturnsAndRefunds(order)
        Panel {
            SectionTitle("Summary")
            Fact("Items", money(order.subtotalMinor, order.currency))
            if (order.discountMinor > 0) Fact("Discount", "−" + money(order.discountMinor, order.currency))
            Fact("Delivery", money(order.shippingMinor, order.currency))
            Fact("Total", money(order.totalMinor, order.currency), strong = true)
            if (order.taxMinor > 0) Quiet("Includes ${money(order.taxMinor, order.currency)} tax.")
            Fact("Payment", statusLabel(order.paymentMethod))
            Fact("Payment status", statusLabel(order.paymentStatus))
            order.poReference?.let { Fact("Purchase order", it) }
        }
        Panel {
            SectionTitle("Delivery address")
            for (line in order.address.lines) Text(line)
        }
        SecondButton("Get help with this order", needsNetwork = false) { navigator.go(Route.NewTicket(order.id, order.number)) }
        if (order.canCancel) SecondButton("Cancel order", enabled = !busy) { cancelling = true }
    }
    if (cancelling) CancelDialog({ cancelling = false }, onCancel)
}

@Composable
private fun CancelDialog(onDismiss: () -> Unit, onCancel: (String) -> Unit) {
    var reason by rememberSaveable { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Cancel this order?") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("This cancels every item. If you have paid, a refund is requested.")
                Field("Why are you cancelling?", reason, { reason = it }, max = 300, lines = 2)
            }
        },
        confirmButton = {
            TextButton({ onDismiss(); onCancel(reason.trim()) }, enabled = reason.isNotBlank()) { Text("Cancel order") }
        },
        dismissButton = { TextButton(onDismiss) { Text("Keep order") } },
    )
}

@Composable
private fun Parcel(order: Order, parcel: VendorParcel) = Panel {
    Row(verticalAlignment = Alignment.CenterVertically) {
        SectionTitle("From ${parcel.vendorName}", Modifier.weight(1f))
        StatusChip(parcel.status)
    }
    for (item in parcel.items) ItemRow(order, parcel, item)
    for (shipment in parcel.shipments) Tracking(shipment)
}

@Composable
private fun ItemRow(order: Order, parcel: VendorParcel, item: OrderItem) {
    val navigator = LocalNavigator.current
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Picture(item.imageUrl, null, null, Modifier.size(56.dp))
        Column(Modifier.weight(1f)) {
            Text(item.name)
            Quiet("${item.qty} × ${money(item.unitMinor, order.currency)}")
            if (item.returnedQty > 0) Quiet("${item.returnedQty} returned")
        }
        Text(money(item.lineMinor, order.currency), fontWeight = FontWeight.SemiBold)
    }
    if (parcel.status == "delivered") {
        val pending = order.returns.filter { it.orderItemId == item.id && it.status in setOf("requested", "approved") }.sumOf { it.qty }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (item.qty - item.returnedQty - pending > 0) TextButton({ navigator.go(Route.RequestReturn(order.id, item.id)) }) { Text("Return") }
            TextButton({ navigator.go(Route.WriteReview(item.productId, item.name)) }) { Text("Write a review") }
        }
    }
}

@Composable
private fun Tracking(shipment: Shipment) {
    val context = LocalContext.current
    HorizontalDivider()
    Text(listOfNotNull(shipment.carrier, shipment.trackingNumber).joinToString(" · "), fontWeight = FontWeight.SemiBold)
    for (event in shipment.events.asReversed()) {
        Column(Modifier.semantics(mergeDescendants = true) {}) {
            Text(statusLabel(event.status))
            Quiet(listOfNotNull(Dates.dateTime(event.at), event.location, event.note).joinToString(" · "))
        }
    }
    if (shipment.trackingUrl != null) TextButton({ context.openWebPage(shipment.trackingUrl) }) { Text("Track with ${shipment.carrier ?: "the carrier"}") }
}

@Composable
private fun ReturnsAndRefunds(order: Order) {
    if (order.returns.isEmpty() && order.refunds.isEmpty()) return
    Panel {
        SectionTitle("Returns and refunds")
        for (record in order.returns) {
            val name = order.parcels.flatMap { it.items }.find { it.id == record.orderItemId }?.name
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(record.number, fontWeight = FontWeight.SemiBold)
                    Quiet(listOfNotNull(name?.let { "${record.qty} × $it" }, statusLabel(record.reason)).joinToString(" · "))
                    record.note?.let { Quiet(it) }
                }
                StatusChip(record.status)
            }
        }
        for (refund in order.refunds) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Refund of ${money(refund.amountMinor, order.currency)}", Modifier.weight(1f))
                StatusChip(refund.status)
            }
        }
    }
}
