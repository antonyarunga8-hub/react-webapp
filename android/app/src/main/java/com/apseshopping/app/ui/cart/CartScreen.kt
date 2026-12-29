package com.apseshopping.app.ui.cart

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.ShoppingCart
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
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
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.data.api.Quote
import com.apseshopping.app.data.api.QuoteLine
import com.apseshopping.app.data.api.QuoteProblem
import com.apseshopping.app.data.local.Loaded
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.LocalOnline
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.Fact
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.Picture
import com.apseshopping.app.ui.components.QuantityStepper
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.currentUser
import com.apseshopping.app.ui.money
import com.apseshopping.app.ui.nav.Route
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch

class CartViewModel(private val container: AppContainer) : ViewModel() {
    val quote = Loader(viewModelScope) { Loaded(container.cart.load()) }
    val actions = Actions(viewModelScope)
    val promo = container.cart.promo

    init {
        viewModelScope.launch {
            combine(container.mode.channel, container.connectivity.online) { mode, online -> mode to online }
                .drop(1).collect { quote.refresh() }
        }
    }

    fun setQty(variantId: String, qty: Int) = actions.run { quote.set(container.cart.setQty(variantId, qty)) }

    /** A code the server refuses is dropped again, so the basket keeps loading. */
    fun applyPromo(code: String?) {
        val before = promo.value
        actions.run(onError = {
            promo.value = before
            false
        }) {
            promo.value = code?.trim()?.uppercase()?.ifEmpty { null }
            quote.set(container.cart.load())
        }
    }
}

@Composable
fun CartScreen() {
    val user = currentUser()
    val vm = containerViewModel(key = user?.id ?: "guest") { c, _ -> CartViewModel(c) }
    val navigator = LocalNavigator.current
    val state by vm.quote.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    val promo by vm.promo.collectAsStateWithLifecycle()
    val signedIn = user != null
    OnShown { vm.quote.refresh() }

    AppScreen("Cart", vm.actions, showBack = false) { modifier ->
        LoadContent(state, vm.quote::refresh, modifier) { quote ->
            if (quote.isEmpty) {
                MessageState("Your cart is empty", "Products you add will wait here.", icon = Icons.Outlined.ShoppingCart, actionLabel = "Browse products") {
                    navigator.tab(Route.Home)
                }
            } else {
                ScrollColumn {
                    if (quote.channel == "wholesale") Quiet("Wholesale prices")
                    Problems(quote.problems, busy) { vm.setQty(it, 0) }
                    for (group in quote.groups) {
                        Panel {
                            SectionTitle("Sold by ${group.vendorName}")
                            for (line in group.lines) CartLine(line, busy, vm::setQty)
                            Fact("Delivery from this seller", money(group.shippingMinor, quote.currency))
                        }
                    }
                    PromoCode(promo, busy, vm::applyPromo)
                    Totals(quote)
                    MainButton(if (signedIn) "Check out" else "Sign in to check out", busy, enabled = quote.problems.isEmpty()) {
                        navigator.go(if (signedIn) Route.Checkout else Route.SignIn())
                    }
                    if (quote.problems.isNotEmpty()) Quiet("Fix the items marked above to check out.")
                }
            }
        }
    }
}

/** The server's own words about what stops this basket from being ordered. */
@Composable
fun Problems(problems: List<QuoteProblem>, busy: Boolean, onRemove: ((String) -> Unit)?) {
    if (problems.isEmpty()) return
    Surface(
        color = MaterialTheme.colorScheme.errorContainer,
        contentColor = MaterialTheme.colorScheme.onErrorContainer,
        shape = MaterialTheme.shapes.medium,
        modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
    ) {
        Column(Modifier.padding(16.dp), Arrangement.spacedBy(8.dp)) {
            for (problem in problems) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(problem.message, Modifier.weight(1f))
                    // An unavailable product has no line of its own below, so it is removed from here.
                    if (problem.code == "unavailable" && onRemove != null) {
                        TextButton({ onRemove(problem.variantId) }, enabled = !busy && LocalOnline.current) { Text("Remove") }
                    }
                }
            }
        }
    }
}

@Composable
private fun CartLine(line: QuoteLine, busy: Boolean, onQty: (String, Int) -> Unit) {
    val navigator = LocalNavigator.current
    val enabled = !busy && LocalOnline.current
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Picture(line.imageUrl, null, line.emoji, Modifier.size(72.dp))
        Column(Modifier.weight(1f)) {
            TextButton({ navigator.go(Route.ProductDetail(line.slug)) }, shape = RectangleShape, contentPadding = PaddingValues(0.dp)) {
                Text(line.name, color = MaterialTheme.colorScheme.onSurface)
            }
            line.variant?.takeIf { it != "Standard" }?.let { Quiet(it) }
            Text("${money(line.unitMinor)} each")
            Row(verticalAlignment = Alignment.CenterVertically) {
                QuantityStepper(line.qty, { onQty(line.variantId, it) }, enabled = enabled)
                IconButton({ onQty(line.variantId, 0) }, enabled = enabled) { Icon(Icons.Outlined.DeleteOutline, "Remove ${line.name}") }
            }
            Text(money(line.lineMinor), fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun PromoCode(applied: String?, busy: Boolean, onApply: (String?) -> Unit) {
    var code by rememberSaveable { mutableStateOf("") }
    LaunchedEffect(applied) { if (applied != null) code = "" }
    if (applied != null) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Code $applied applied", Modifier.weight(1f))
            TextButton({ onApply(null) }, enabled = !busy) { Text("Remove code") }
        }
    } else {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Field("Promotion code", code, { code = it }, Modifier.weight(1f), max = 40)
            OutlinedButton({ onApply(code) }, enabled = !busy && code.isNotBlank() && LocalOnline.current) { Text("Apply") }
        }
    }
}

@Composable
fun Totals(quote: Quote) = Panel {
    Fact("Items", money(quote.subtotalMinor, quote.currency))
    if (quote.discountMinor > 0) Fact(quote.promotion?.name ?: "Discount", "−" + money(quote.discountMinor, quote.currency))
    Fact("Delivery", money(quote.shippingMinor, quote.currency))
    Fact("Total", money(quote.totalMinor, quote.currency), strong = true)
    if (quote.taxMinor > 0) Quiet("Includes ${money(quote.taxMinor, quote.currency)} ${quote.taxLabel ?: "tax"}.")
}
