package com.apseshopping.app.ui.support

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.SupportAgent
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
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
import com.apseshopping.app.data.api.NewTicket
import com.apseshopping.app.data.api.Ticket
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnResult
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.Choice
import com.apseshopping.app.ui.components.Conversation
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.Message
import com.apseshopping.app.ui.components.MessageBox
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.RatingInput
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.components.StatusChip
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.nav.Route

class TicketsViewModel(container: AppContainer) : ViewModel() {
    val tickets = Loader(viewModelScope) { container.account.tickets() }
}

@Composable
fun TicketsScreen() = RequireSignIn("Support") {
    val vm = containerViewModel { c, _ -> TicketsViewModel(c) }
    val navigator = LocalNavigator.current
    val state by vm.tickets.state.collectAsStateWithLifecycle()
    OnShown { vm.tickets.refresh() }
    AppScreen(
        "Support",
        floatingButton = {
            // Material hides the text from TalkBack here, so the icon carries the name.
            ExtendedFloatingActionButton({ Text("Ask for help") }, { Icon(Icons.Outlined.Add, "Ask for help") }, { navigator.go(Route.NewTicket()) })
        },
    ) { modifier ->
        LoadContent(state, vm.tickets::refresh, modifier) { tickets ->
            if (tickets.isEmpty()) {
                MessageState("No support requests", "Ask us about an order, a payment or your account.", icon = Icons.Outlined.SupportAgent)
            } else {
                LazyColumn(contentPadding = PaddingValues(16.dp, 16.dp, 16.dp, 96.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(tickets, key = { it.id }) { ticket ->
                        Panel(onClick = { navigator.go(Route.TicketDetail(ticket.id)) }) {
                            SectionTitle(ticket.subject)
                            Quiet("${ticket.number} · Updated ${Dates.dateTime(ticket.updatedAt)}")
                            StatusChip(ticket.status)
                        }
                    }
                }
            }
        }
    }
}

private val CATEGORIES = listOf(
    "general" to "General question",
    "order" to "An order",
    "payment" to "A payment",
    "return" to "A return",
    "account" to "My account",
    "service" to "A service booking",
    "seller" to "Selling on ApseShopping",
)

class NewTicketViewModel(private val container: AppContainer) : ViewModel() {
    val actions = Actions(viewModelScope)
    fun send(ticket: NewTicket) = actions.run { Route.TicketDetail(container.account.openTicket(ticket).id) }
}

@Composable
fun NewTicketScreen(route: Route.NewTicket) = RequireSignIn("Ask for help") {
    val vm = containerViewModel { c, _ -> NewTicketViewModel(c) }
    val navigator = LocalNavigator.current
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    var category by rememberSaveable { mutableStateOf(if (route.orderId != null) "order" else "general") }
    var subject by rememberSaveable { mutableStateOf("") }
    var body by rememberSaveable { mutableStateOf("") }
    OnResult(vm.actions) { if (it is Route) navigator.replace(it) }
    AppScreen("Ask for help", vm.actions) { modifier ->
        ScrollColumn(modifier) {
            route.orderNumber?.let { Text("About order $it") }
            SectionTitle("What is it about?")
            for ((key, label) in CATEGORIES) Choice(label, category == key) { category = key }
            Field("Subject", subject, { subject = it }, max = 160)
            Field("What happened?", body, { body = it }, lines = 5, max = 5000)
            MainButton("Send", busy, enabled = subject.trim().length >= 3 && body.trim().length >= 5) {
                vm.send(NewTicket(subject.trim(), body.trim(), category, route.orderId))
            }
        }
    }
}

class TicketViewModel(private val container: AppContainer, private val id: String) : ViewModel() {
    val ticket = Loader(viewModelScope) { container.account.ticket(id) }
    val actions = Actions(viewModelScope)

    fun reply(body: String, onSent: () -> Unit) = actions.run {
        container.account.reply(id, body)
        onSent()
        ticket.refresh()
    }

    fun rate(rating: Int) = actions.run {
        container.account.rate(id, rating)
        ticket.refresh()
        actions.say("Thank you for telling us.")
    }
}

@Composable
fun TicketScreen(route: Route.TicketDetail) = RequireSignIn("Support request") {
    val vm = containerViewModel { c, _ -> TicketViewModel(c, route.id) }
    val state by vm.ticket.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    OnShown { vm.ticket.refresh() }
    AppScreen("Support request", vm.actions) { modifier ->
        LoadContent(state, vm.ticket::refresh, modifier) { ticket ->
            ScrollColumn {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    SectionTitle(ticket.subject, Modifier.weight(1f))
                    StatusChip(ticket.status)
                }
                Quiet(ticket.number)
                Conversation(ticket.messages.map { Message(it.id, if (it.fromStaff) "ApseShopping" else "You", it.body, it.at, !it.fromStaff) })
                if (ticket.status == "closed") Quiet("This request is closed. Open a new one if you still need help.") else MessageBox("Your reply", busy, vm::reply)
                Feedback(ticket, busy, vm::rate)
            }
        }
    }
}

@Composable
private fun Feedback(ticket: Ticket, busy: Boolean, onRate: (Int) -> Unit) {
    if (ticket.status != "resolved" && ticket.status != "closed") return
    if (ticket.csat != null) return Quiet("You rated our help ${ticket.csat} out of 5.")
    var rating by rememberSaveable { mutableIntStateOf(0) }
    Panel {
        SectionTitle("How did we do?")
        RatingInput(rating) { rating = it }
        MainButton("Send rating", busy, enabled = rating > 0) { onRate(rating) }
    }
}
