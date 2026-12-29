package com.apseshopping.app.ui.orders

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.data.api.ReturnRequest
import com.apseshopping.app.data.api.ReviewRequest
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalContainer
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnResult
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.Choice
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.QuantityStepper
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.RatingInput
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.nav.Route

private val REASONS = listOf(
    "damaged" to "It arrived damaged or faulty",
    "wrong_item" to "I got the wrong item",
    "not_as_described" to "It is not as described",
    "changed_mind" to "I changed my mind",
    "other" to "Something else",
)

private object Sent

class ReturnViewModel(private val container: AppContainer, private val route: Route.RequestReturn) : ViewModel() {
    val order = Loader(viewModelScope) { container.orders.order(route.orderId) }
    val actions = Actions(viewModelScope)

    init {
        order.refresh()
    }

    fun send(request: ReturnRequest) = actions.run {
        container.orders.requestReturn(route.itemId, request)
        Sent
    }
}

@Composable
fun ReturnScreen(route: Route.RequestReturn) = RequireSignIn("Return an item") {
    val vm = containerViewModel { c, _ -> ReturnViewModel(c, route) }
    val navigator = LocalNavigator.current
    val state by vm.order.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    val config by LocalContainer.current.catalogue.config.collectAsStateWithLifecycle()
    var qty by rememberSaveable { mutableIntStateOf(1) }
    var reason by rememberSaveable { mutableStateOf<String?>(null) }
    var resolution by rememberSaveable { mutableStateOf("refund") }
    var detail by rememberSaveable { mutableStateOf("") }
    OnResult(vm.actions) { if (it is Sent) navigator.back() }

    AppScreen("Return an item", vm.actions) { modifier ->
        LoadContent(state, vm.order::refresh, modifier) { order ->
            val item = order.parcels.flatMap { it.items }.find { it.id == route.itemId }
            if (item == null) {
                MessageState("This item was not found", "Open the order again and choose the item.")
            } else {
                ScrollColumn {
                    SectionTitle(item.name)
                    config?.returns?.windowDays?.let { Quiet("Returns are accepted within $it days of delivery.") }
                    val most = item.qty - item.returnedQty
                    if (most > 1) QuantityStepper(qty, { qty = it }, max = most)
                    SectionTitle("What is wrong?")
                    for ((key, label) in REASONS) Choice(label, reason == key) { reason = key }
                    Field("Details (optional)", detail, { detail = it }, lines = 3, max = 1000)
                    SectionTitle("What would you like?")
                    Choice("A refund", resolution == "refund") { resolution = "refund" }
                    Choice("An exchange", resolution == "exchange") { resolution = "exchange" }
                    MainButton("Request return", busy, enabled = reason != null) {
                        vm.send(ReturnRequest(qty, reason!!, detail.trim().ifEmpty { null }, resolution))
                    }
                }
            }
        }
    }
}

class ReviewViewModel(private val container: AppContainer, private val productId: String) : ViewModel() {
    val actions = Actions(viewModelScope)
    val sent = kotlinx.coroutines.flow.MutableStateFlow(false)

    fun send(review: ReviewRequest) = actions.run {
        container.catalogue.review(productId, review)
        sent.value = true
    }
}

@Composable
fun ReviewScreen(route: Route.WriteReview) = RequireSignIn("Write a review") {
    val vm = containerViewModel { c, _ -> ReviewViewModel(c, route.productId) }
    val navigator = LocalNavigator.current
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    val sent by vm.sent.collectAsStateWithLifecycle()
    AppScreen("Write a review", vm.actions) { modifier ->
        if (sent) {
            MessageState("Thank you", "We check reviews before they appear.", modifier, actionLabel = "Done", onAction = navigator::back)
        } else {
            ScrollColumn(modifier) {
                Text(route.productName)
                ReviewForm(busy, vm::send)
            }
        }
    }
}

@Composable
fun ReviewForm(busy: Boolean, onSend: (ReviewRequest) -> Unit) {
    var rating by rememberSaveable { mutableIntStateOf(0) }
    var title by rememberSaveable { mutableStateOf("") }
    var body by rememberSaveable { mutableStateOf("") }
    RatingInput(rating) { rating = it }
    Field("Title (optional)", title, { title = it }, max = 120)
    Field("Your review (optional)", body, { body = it }, lines = 4, max = 3000)
    MainButton("Send review", busy, enabled = rating > 0) { onSend(ReviewRequest(rating, title.trim().ifEmpty { null }, body.trim())) }
}
