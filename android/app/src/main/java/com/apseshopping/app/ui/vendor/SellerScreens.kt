package com.apseshopping.app.ui.vendor

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.core.Dates
import com.apseshopping.app.data.api.Fulfilment
import com.apseshopping.app.data.repo.TradeRepository
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.Page
import com.apseshopping.app.ui.Pager
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.ConfirmDialog
import com.apseshopping.app.ui.components.ErrorState
import com.apseshopping.app.ui.components.Fact
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.LoadingBox
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.OfflineNotice
import com.apseshopping.app.ui.components.PageFooter
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.components.StatusChip
import com.apseshopping.app.ui.components.statusLabel
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.currentUser
import com.apseshopping.app.ui.money
import com.apseshopping.app.ui.nav.Route
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

private val FILTERS = listOf(null to "All", "confirmed" to "To pack", "packed" to "To ship", "shipped" to "On the way", "delivered" to "Delivered")

class SellerOrdersViewModel(container: AppContainer) : ViewModel() {
    private val _status = MutableStateFlow<String?>(null)
    val status = _status.asStateFlow()
    val pager = Pager(viewModelScope, TradeRepository.SELLER_PAGE, id = { it.id }) { offset ->
        container.trade.sellerOrders(_status.value, offset).map { Page(it.items, it.total) }
    }

    fun filter(status: String?) {
        _status.value = status
        pager.refresh()
    }
}

/** For people who belong to a seller account. The server limits the list to their own sellers. */
@Composable
fun SellerOrdersScreen() = RequireSignIn("Orders to fulfil") {
    if (currentUser()?.vendors.isNullOrEmpty()) return@RequireSignIn NotASeller()
    val vm = containerViewModel { c, _ -> SellerOrdersViewModel(c) }
    val navigator = LocalNavigator.current
    val page by vm.pager.state.collectAsStateWithLifecycle()
    val status by vm.status.collectAsStateWithLifecycle()
    OnShown { vm.pager.refresh() } // an action may have moved an order out of the current filter
    AppScreen("Orders to fulfil") { modifier ->
        Column(modifier) {
            OfflineNotice(page.savedAt)
            Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp)) {
                for ((key, label) in FILTERS) FilterChip(status == key, { vm.filter(key) }, { Text(label) })
            }
            val error = page.error
            when {
                page.items.isEmpty() && page.loading -> LoadingBox()
                page.items.isEmpty() && error != null -> ErrorState(error, onRetry = vm.pager::refresh)
                page.items.isEmpty() -> MessageState("No orders here", "New orders for your products will show in this list.", icon = Icons.Outlined.Inventory2)
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(page.items, key = { it.id }) { SellerOrderRow(it) { navigator.go(Route.SellerOrder(it.id)) } }
                    if (!page.finished) {
                        item {
                            if (error == null) LaunchedEffect(page.items.size) { vm.pager.more() }
                            PageFooter(page.loading, error, vm.pager::more)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NotASeller() = AppScreen("Orders to fulfil") { MessageState("No seller account", "This area is for people who sell on ApseShopping.", it) }

@Composable
private fun SellerOrderRow(order: Fulfilment, onClick: () -> Unit) = Panel(onClick = onClick) {
    SectionTitle(order.number)
    order.items?.let { Text(it) }
    Quiet(listOfNotNull(order.customerName, Dates.date(order.createdAt)).joinToString(" · "))
    StatusChip(order.status)
}

class SellerOrderViewModel(private val container: AppContainer, private val id: String) : ViewModel() {
    val order = Loader(viewModelScope) { container.trade.sellerOrder(id) }
    val actions = Actions(viewModelScope)

    fun act(action: String, fields: Map<String, String> = emptyMap()) = actions.run(onError = {
        order.refresh() // a colleague may have moved it on already
        false
    }) {
        container.trade.sellerAction(id, action, fields)
        order.refresh()
    }
}

@Composable
fun SellerOrderScreen(route: Route.SellerOrder) = RequireSignIn("Seller order") {
    val vm = containerViewModel { c, _ -> SellerOrderViewModel(c, route.id) }
    val state by vm.order.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    var shipping by rememberSaveable { mutableStateOf(false) }
    var delivering by rememberSaveable { mutableStateOf(false) }
    OnShown { vm.order.refresh() }
    AppScreen("Seller order", vm.actions) { modifier ->
        LoadContent(state, vm.order::refresh, modifier) { detail ->
            val order = detail.item
            ScrollColumn {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    SectionTitle(order.number, Modifier.weight(1f))
                    StatusChip(order.status)
                }
                Panel {
                    SectionTitle("Items")
                    Text(order.items.orEmpty())
                }
                Panel {
                    SectionTitle("Deliver to")
                    for (line in order.address.lines) Text(line)
                }
                Panel {
                    Fact("Order total", money(order.totalMinor, order.currency))
                    order.payableMinor?.let { Fact("You receive", money(it, order.currency)) }
                    Fact("Payment", "${statusLabel(order.paymentMethod)}, ${statusLabel(order.paymentStatus).lowercase()}")
                }
                // The server says which steps are allowed now.
                if ("pack" in detail.actions) MainButton("Mark packed", busy) { vm.act("pack") }
                if ("ship" in detail.actions) MainButton("Mark shipped", busy) { shipping = true }
                if ("deliver" in detail.actions) MainButton("Mark delivered", busy) { delivering = true }
            }
        }
    }
    if (shipping) ShipDialog({ shipping = false }) { vm.act("ship", it) }
    if (delivering) {
        ConfirmDialog("Mark as delivered?", "The customer is told, and their return period starts.", "Mark delivered", { delivering = false }) { vm.act("deliver") }
    }
}

@Composable
private fun ShipDialog(onDismiss: () -> Unit, onShip: (Map<String, String>) -> Unit) {
    var carrier by rememberSaveable { mutableStateOf("") }
    var number by rememberSaveable { mutableStateOf("") }
    var link by rememberSaveable { mutableStateOf("") }
    val linkError = if (link.isNotBlank() && !link.trim().startsWith("https://")) "Start with https://" else null
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Ship this order") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Field("Carrier", carrier, { carrier = it })
                Field("Tracking number (optional)", number, { number = it })
                Field("Tracking link (optional)", link, { link = it }, error = linkError, keyboard = KeyboardType.Uri)
            }
        },
        confirmButton = {
            TextButton({
                onDismiss()
                val fields = mapOf("carrier" to carrier, "tracking_number" to number, "tracking_url" to link)
                onShip(fields.mapValues { it.value.trim() }.filterValues { it.isNotEmpty() })
            }, enabled = carrier.isNotBlank() && linkError == null) { Text("Mark shipped") }
        },
        dismissButton = { TextButton(onDismiss) { Text("Go back") } },
    )
}
