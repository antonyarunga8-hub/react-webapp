package com.apseshopping.app.ui.checkout

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.HourglassEmpty
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.data.api.Payment
import com.apseshopping.app.domain.PaymentState
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.components.SecondButton
import com.apseshopping.app.ui.components.openWebPage
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.money
import com.apseshopping.app.ui.nav.Navigator
import com.apseshopping.app.ui.nav.Route
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update

class PaymentViewModel(container: AppContainer, private val saved: SavedStateHandle, paymentId: String) : ViewModel() {
    private val round = MutableStateFlow(0)

    /** Checks only while the screen is visible, and at once when the person comes back to it. */
    @OptIn(ExperimentalCoroutinesApi::class)
    val state = round.flatMapLatest { container.payments.watch(paymentId) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(), PaymentState.Waiting())

    fun checkAgain() = round.update { it + 1 }

    /** True exactly once, so the page does not reopen after a rotation. */
    fun takeFirstOpen(): Boolean {
        if (saved.get<Boolean>("opened") == true) return false
        saved["opened"] = true
        return true
    }
}

@Composable
fun PaymentScreen(route: Route.PaymentStatus) = RequireSignIn("Payment") {
    val vm = containerViewModel(key = route.paymentId) { c, saved -> PaymentViewModel(c, saved, route.paymentId) }
    val context = LocalContext.current
    val state by vm.state.collectAsStateWithLifecycle()
    LaunchedEffect(vm) { if (route.redirectUrl != null && vm.takeFirstOpen()) context.openWebPage(route.redirectUrl) }
    AppScreen("Payment") { modifier ->
        PaymentContent(state, route.redirectUrl, modifier, onOpen = { context.openWebPage(it) }, onCheckAgain = vm::checkAgain)
    }
}

@Composable
fun PaymentContent(state: PaymentState, firstUrl: String?, modifier: Modifier = Modifier, onOpen: (String) -> Unit, onCheckAgain: () -> Unit) {
    val navigator = LocalNavigator.current
    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        Alignment.CenterHorizontally,
    ) {
        when (state) {
            is PaymentState.Waiting -> {
                CircularProgressIndicator(Modifier.semantics { contentDescription = "Checking the payment" })
                Headline("Waiting for your payment")
                val url = state.payment?.let { it.redirectUrl } ?: firstUrl
                Explain(
                    when {
                        state.connectionLost -> "We cannot reach ApseShopping to check. We will keep trying."
                        url != null -> "Finish paying in your browser. This page updates once the payment provider confirms it."
                        state.payment != null -> "Approve the request on your phone. This page updates once the payment provider confirms it."
                        else -> "Checking with the payment provider."
                    },
                )
                if (url != null) MainButton("Open the payment page") { onOpen(url) }
                state.payment?.let { SeeSubject(it, navigator) }
            }
            is PaymentState.Succeeded -> {
                Symbol(Icons.Outlined.CheckCircle, MaterialTheme.colorScheme.tertiary)
                Headline("Payment received")
                Explain("${money(state.payment.amountMinor, state.payment.currency)} paid.")
                SeeSubject(state.payment, navigator)
            }
            is PaymentState.Failed -> {
                Symbol(Icons.Outlined.ErrorOutline, MaterialTheme.colorScheme.error)
                Headline(if (state.payment.status == "cancelled") "Payment cancelled" else "Payment did not go through")
                Explain(listOfNotNull(state.reason, "You can try again from the ${if (state.payment.orderId != null) "order" else "invoice"}.").joinToString(". "))
                SeeSubject(state.payment, navigator)
            }
            is PaymentState.Undecided -> {
                Symbol(Icons.Outlined.HourglassEmpty, MaterialTheme.colorScheme.outline)
                Headline("Still waiting")
                Explain("The payment provider has not confirmed this payment yet. If you paid, it can take a little longer to show. Check before you pay again.")
                MainButton("Check again", onClick = onCheckAgain)
                state.payment?.let { SeeSubject(it, navigator) }
            }
            is PaymentState.Unavailable -> {
                Symbol(Icons.Outlined.ErrorOutline, MaterialTheme.colorScheme.error)
                Headline("We could not check this payment")
                Explain(state.message)
                SecondButton("Go to orders") { navigator.tab(Route.Orders) }
            }
        }
    }
}

@Composable
private fun SeeSubject(payment: Payment, navigator: Navigator) {
    val orderId = payment.orderId
    if (orderId != null) {
        SecondButton("See the order", needsNetwork = false) { navigator.replace(Route.OrderDetail(orderId)) }
    } else {
        SecondButton("See invoices", needsNetwork = false) { navigator.replace(Route.Invoices) }
    }
}

@Composable
private fun Symbol(icon: ImageVector, tint: Color) = Icon(icon, contentDescription = null, Modifier.size(56.dp), tint = tint)

@Composable
private fun Headline(text: String) = Text(
    text,
    Modifier.semantics {
        heading()
        liveRegion = LiveRegionMode.Polite
    },
    style = MaterialTheme.typography.headlineSmall,
    textAlign = TextAlign.Center,
)

@Composable
private fun Explain(text: String) = Text(text, textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSurfaceVariant)
