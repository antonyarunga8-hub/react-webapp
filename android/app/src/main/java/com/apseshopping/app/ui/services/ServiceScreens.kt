package com.apseshopping.app.ui.services

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Build
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.core.Dates
import com.apseshopping.app.data.api.BookRequest
import com.apseshopping.app.data.api.Service
import com.apseshopping.app.data.api.SlotPage
import com.apseshopping.app.data.local.Loaded
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Load
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnResult
import com.apseshopping.app.ui.catalogue.Reviews
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.Fact
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.FutureDateDialog
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.Picture
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.Rating
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SecondButton
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.currentUser
import com.apseshopping.app.ui.money
import com.apseshopping.app.ui.nav.Route
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch

class ServicesViewModel(container: AppContainer, private val saved: SavedStateHandle) : ViewModel() {
    val query = saved.getStateFlow("query", "")
    val services = Loader(viewModelScope) {
        if (query.value.isNotEmpty()) delay(300) // wait for a pause in typing
        container.trade.services(query.value)
    }

    init {
        services.refresh()
        viewModelScope.launch { query.drop(1).collect { services.refresh() } }
    }

    fun search(text: String) {
        saved["query"] = text
    }
}

@Composable
fun ServicesScreen(vm: ServicesViewModel = containerViewModel { c, s -> ServicesViewModel(c, s) }) {
    val navigator = LocalNavigator.current
    val state by vm.services.state.collectAsStateWithLifecycle()
    val query by vm.query.collectAsStateWithLifecycle()
    AppScreen("Services", buttons = { TextButton({ navigator.go(Route.Bookings) }) { Text("Bookings") } }) { modifier ->
        Column(modifier) {
            Field("Search services", query, vm::search, Modifier.padding(horizontal = 16.dp), max = 100)
            LoadContent(state, vm.services::refresh) { services ->
                if (services.isEmpty()) {
                    val body = if (query.isBlank()) "Services appear here once sellers offer them." else "Try other words."
                    MessageState(if (query.isBlank()) "No services yet" else "Nothing found", body, icon = Icons.Outlined.Build)
                } else {
                    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(services, key = { it.id }) { service ->
                            Panel(onClick = { navigator.go(Route.ServiceDetail(service.slug)) }) {
                                SectionTitle(service.title)
                                Quiet(listOfNotNull(service.vendorName, service.city).joinToString(" · "))
                                Text(servicePrice(service), fontWeight = FontWeight.SemiBold)
                                Rating(service.ratingAvg, service.ratingCount)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun servicePrice(service: Service): String {
    val price = service.priceMinor
    return when {
        service.pricing == "quote" || price == null -> "Price agreed with the provider"
        service.pricing == "hourly" -> "${money(price)} an hour"
        else -> money(price)
    }
}

class ServiceViewModel(private val container: AppContainer, private val slug: String) : ViewModel() {
    val service = Loader(viewModelScope) { container.trade.service(slug) }
    val actions = Actions(viewModelScope)

    private val date = MutableStateFlow<LocalDate?>(null)
    val chosenDate = date.asStateFlow()
    val slots = Loader(viewModelScope) { Loaded(container.trade.slots(slug, date.value ?: LocalDate.now())) }

    init {
        service.refresh()
    }

    fun choose(day: LocalDate) {
        date.value = day
        slots.refresh()
    }

    fun book(request: BookRequest) = actions.run(onError = {
        slots.refresh() // the usual reason is that someone else took the time
        false
    }) { Route.BookingDetail(container.trade.book(slug, request).id) }
}

@Composable
fun ServiceScreen(route: Route.ServiceDetail, vm: ServiceViewModel = containerViewModel { c, _ -> ServiceViewModel(c, route.slug) }) {
    val navigator = LocalNavigator.current
    val state by vm.service.state.collectAsStateWithLifecycle()
    OnResult(vm.actions) { if (it is Route) navigator.replace(it) }
    AppScreen("Service", vm.actions) { modifier ->
        LoadContent(state, vm.service::refresh, modifier) { service ->
            ScrollColumn {
                if (service.imageUrl != null) Picture(service.imageUrl, service.title, null, Modifier.fillMaxWidth().aspectRatio(1.6f))
                Text(service.title, style = MaterialTheme.typography.headlineSmall)
                Rating(service.ratingAvg, service.ratingCount)
                Text(servicePrice(service), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Fact("Provider", listOfNotNull(service.vendorName, service.city).joinToString(", "))
                    Fact("Takes about", "${service.durationMin} minutes")
                    Fact("Free cancellation", "Until ${service.cancelWindowHours} hours before")
                }
                if (service.description.isNotBlank()) Text(service.description)
                Booking(vm)
                if (service.hours.isNotEmpty()) {
                    SectionTitle("Opening hours")
                    for (h in service.hours) Fact(Dates.weekday(h.weekday), "${clock(h.opens)} to ${clock(h.closes)}")
                }
                Reviews(service.reviews)
            }
        }
    }
}

private fun clock(time: String): String =
    runCatching { LocalTime.parse(time).format(DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)) }.getOrDefault(time)

@Composable
private fun Booking(vm: ServiceViewModel) {
    val navigator = LocalNavigator.current
    val signedIn = currentUser() != null
    val date by vm.chosenDate.collectAsStateWithLifecycle()
    val slots by vm.slots.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    var picking by rememberSaveable { mutableStateOf(false) }
    var startsAt by rememberSaveable { mutableStateOf<String?>(null) }
    var address by rememberSaveable { mutableStateOf("") }
    var notes by rememberSaveable { mutableStateOf("") }

    Panel {
        SectionTitle("Book a time")
        SecondButton(date?.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.FULL)) ?: "Choose a day") { picking = true }
        if (date != null) {
            when (val s = slots) {
                Load.Loading -> CircularProgressIndicator()
                is Load.Failed -> {
                    Text(s.message, color = MaterialTheme.colorScheme.error)
                    TextButton(vm.slots::refresh) { Text("Try again") }
                }
                is Load.Ready -> Slots(s.value, startsAt) { startsAt = it }
            }
        }
        val free = (slots as? Load.Ready)?.value?.items?.any { it.startsAt == startsAt } == true
        if (date != null && free) {
            Field("Address for the visit, if needed", address, { address = it }, max = 400, lines = 2)
            Field("Notes for the provider (optional)", notes, { notes = it }, max = 1000, lines = 2)
            MainButton(if (signedIn) "Request this time" else "Sign in to book", busy) {
                if (signedIn) {
                    vm.book(BookRequest(startsAt!!, address.trim().ifEmpty { null }, notes.trim().ifEmpty { null }))
                } else {
                    navigator.go(Route.SignIn())
                }
            }
            Quiet("The provider confirms your booking.")
        }
    }

    if (picking) {
        FutureDateDialog({ picking = false }) {
            startsAt = null
            vm.choose(it)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Slots(page: SlotPage, chosen: String?, onChoose: (String) -> Unit) {
    val zone = runCatching { ZoneId.of(page.timeZone) }.getOrDefault(ZoneId.systemDefault())
    if (page.items.isEmpty()) return Quiet("No free times on this day. Try another.")
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for (slot in page.items) FilterChip(slot.startsAt == chosen, { onChoose(slot.startsAt) }, { Text(Dates.time(slot.startsAt, zone)) })
    }
    if (zone != ZoneId.systemDefault()) Quiet("Times are local to the provider (${page.timeZone}).")
}
