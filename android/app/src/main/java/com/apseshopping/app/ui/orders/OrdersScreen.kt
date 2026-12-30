package com.apseshopping.app.ui.orders

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.core.Dates
import com.apseshopping.app.data.api.OrderSummary
import com.apseshopping.app.data.repo.OrderRepository
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.Page
import com.apseshopping.app.ui.Pager
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.ErrorState
import com.apseshopping.app.ui.components.LoadingBox
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.OfflineNotice
import com.apseshopping.app.ui.components.PageFooter
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.components.StatusChip
import com.apseshopping.app.ui.components.count
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.money
import com.apseshopping.app.ui.nav.Route

class OrdersViewModel(container: AppContainer) : ViewModel() {
    val pager = Pager(viewModelScope, OrderRepository.PAGE, id = { it.id }) { offset ->
        container.orders.orders(offset).map { Page(it.items, it.total) }
    }
}

@Composable
fun OrdersScreen() = RequireSignIn("Orders", showBack = false) {
    val vm = containerViewModel { c, _ -> OrdersViewModel(c) }
    val navigator = LocalNavigator.current
    val page by vm.pager.state.collectAsStateWithLifecycle()
    OnShown { vm.pager.revisit() }
    AppScreen("Orders", showBack = false, buttons = { TextButton({ navigator.go(Route.Bookings) }) { Text("Bookings") } }) { modifier ->
        Column(modifier) {
            OfflineNotice(page.savedAt)
            val error = page.error
            when {
                page.items.isEmpty() && page.loading -> LoadingBox()
                page.items.isEmpty() && error != null -> ErrorState(error, onRetry = vm.pager::refresh)
                page.items.isEmpty() -> MessageState("No orders yet", "Your orders and their deliveries will show here.", icon = Icons.AutoMirrored.Outlined.ReceiptLong)
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(page.items, key = { it.id }) { OrderRow(it) { navigator.go(Route.OrderDetail(it.id)) } }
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
private fun OrderRow(order: OrderSummary, onClick: () -> Unit) = Panel(onClick = onClick) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(order.number, Modifier.weight(1f), fontWeight = FontWeight.SemiBold)
        Text(money(order.totalMinor, order.currency), fontWeight = FontWeight.SemiBold)
    }
    val parts = listOfNotNull(
        Dates.date(order.createdAt),
        order.itemCount?.let { count(it, "item") },
        if (order.vendorCount > 1) "${order.vendorCount} sellers" else null,
        if (order.channel == "wholesale") "Wholesale" else null,
    )
    Quiet(parts.joinToString(" · "))
    StatusChip(order.status)
}
