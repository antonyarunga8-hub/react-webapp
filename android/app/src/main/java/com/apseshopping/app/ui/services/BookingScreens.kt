package com.apseshopping.app.ui.services

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.core.Dates
import com.apseshopping.app.data.api.Booking
import com.apseshopping.app.data.api.ReviewRequest
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.ConfirmDialog
import com.apseshopping.app.ui.components.Conversation
import com.apseshopping.app.ui.components.Fact
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.Message
import com.apseshopping.app.ui.components.MessageBox
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SecondButton
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.components.StatusChip
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.money
import com.apseshopping.app.ui.nav.Route
import com.apseshopping.app.ui.orders.ReviewForm

class BookingsViewModel(container: AppContainer) : ViewModel() {
    val bookings = Loader(viewModelScope) { container.trade.bookings() }
}

@Composable
fun BookingsScreen() = RequireSignIn("Bookings") {
    val vm = containerViewModel { c, _ -> BookingsViewModel(c) }
    val navigator = LocalNavigator.current
    val state by vm.bookings.state.collectAsStateWithLifecycle()
    OnShown { vm.bookings.refresh() }
    AppScreen("Bookings") { modifier ->
        LoadContent(state, vm.bookings::refresh, modifier) { bookings ->
            if (bookings.isEmpty()) {
                MessageState("No bookings yet", "Services you book will show here.", icon = Icons.Outlined.CalendarMonth, actionLabel = "See services") { navigator.go(Route.Services) }
            } else {
                LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(bookings, key = { it.id }) { booking ->
                        Panel(onClick = { navigator.go(Route.BookingDetail(booking.id)) }) {
                            SectionTitle(booking.serviceTitle ?: booking.number)
                            Quiet(listOfNotNull(Dates.dateTime(booking.startsAt), booking.vendorName).joinToString(" · "))
                            StatusChip(booking.status)
                        }
                    }
                }
            }
        }
    }
}

class BookingViewModel(private val container: AppContainer, private val id: String) : ViewModel() {
    val booking = Loader(viewModelScope) { container.trade.booking(id) }
    val actions = Actions(viewModelScope)

    fun send(body: String, onSent: () -> Unit) = actions.run {
        container.trade.messageBooking(id, body)
        onSent()
        booking.refresh()
    }

    fun cancel() = actions.run {
        container.trade.cancelBooking(id)
        booking.refresh()
    }

    fun review(review: ReviewRequest) = actions.run {
        container.trade.reviewBooking(id, review)
        actions.say("Thank you. We check reviews before they appear.")
    }
}

@Composable
fun BookingScreen(route: Route.BookingDetail) = RequireSignIn("Booking") {
    val vm = containerViewModel { c, _ -> BookingViewModel(c, route.id) }
    val state by vm.booking.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    var cancelling by rememberSaveable { mutableStateOf(false) }
    OnShown { vm.booking.refresh() }
    AppScreen("Booking", vm.actions) { modifier ->
        LoadContent(state, vm.booking::refresh, modifier) { booking ->
            ScrollColumn {
                Details(booking)
                Conversation(booking.messages.map { Message(it.id, if (it.fromCustomer) "You" else "Provider", it.body, it.at, it.fromCustomer) })
                MessageBox("Message the provider", busy, vm::send)
                if (booking.status == "completed") {
                    Panel {
                        SectionTitle("Review this service")
                        ReviewForm(busy, vm::review)
                    }
                }
                if (booking.canCancel) SecondButton("Cancel booking", enabled = !busy) { cancelling = true }
            }
        }
    }
    if (cancelling) ConfirmDialog("Cancel this booking?", "The provider will be told.", "Cancel booking", { cancelling = false }, vm::cancel)
}

@Composable
private fun Details(booking: Booking) = Panel {
    Row(verticalAlignment = Alignment.CenterVertically) {
        SectionTitle(booking.number, Modifier.weight(1f))
        StatusChip(booking.status)
    }
    Fact("When", Dates.dateTime(booking.startsAt))
    Fact("Price", booking.priceMinor?.let { money(it, booking.currency) } ?: "To be agreed")
    booking.address?.let { Fact("Address", it) }
    booking.notes?.let { Fact("Your notes", it) }
    if (booking.status == "requested") Quiet("Waiting for the provider to confirm.")
    if (booking.status == "completed") Quiet("The invoice is under Account, Invoices.")
}
