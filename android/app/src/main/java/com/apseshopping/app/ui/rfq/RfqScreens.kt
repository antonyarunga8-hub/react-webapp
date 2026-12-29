package com.apseshopping.app.ui.rfq

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.RequestQuote
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.core.Dates
import com.apseshopping.app.data.api.NewRfq
import com.apseshopping.app.data.api.RfqContact
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalMoney
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnResult
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.DateField
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.components.StatusChip
import com.apseshopping.app.ui.components.SwitchRow
import com.apseshopping.app.ui.components.count
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.currentUser
import com.apseshopping.app.ui.nav.Route

class RfqsViewModel(container: AppContainer) : ViewModel() {
    val rfqs = Loader(viewModelScope) { container.trade.rfqs() }
}

@Composable
fun RfqsScreen() = RequireSignIn("Quotation requests") {
    val vm = containerViewModel { c, _ -> RfqsViewModel(c) }
    val navigator = LocalNavigator.current
    val state by vm.rfqs.state.collectAsStateWithLifecycle()
    OnShown { vm.rfqs.refresh() }
    AppScreen(
        "Quotation requests",
        floatingButton = {
            // Material hides the text from TalkBack here, so the icon carries the name.
            ExtendedFloatingActionButton({ Text("New request") }, { Icon(Icons.Outlined.Add, "New request") }, { navigator.go(Route.NewRfq) })
        },
    ) { modifier ->
        LoadContent(state, vm.rfqs::refresh, modifier) { rfqs ->
            if (rfqs.isEmpty()) {
                MessageState("No requests yet", "Tell us what you need in bulk, and sellers we invite can send you quotations.", icon = Icons.Outlined.RequestQuote)
            } else {
                LazyColumn(contentPadding = PaddingValues(16.dp, 16.dp, 16.dp, 96.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(rfqs, key = { it.id }) { rfq ->
                        Panel(onClick = { navigator.go(Route.RfqDetail(rfq.id)) }) {
                            SectionTitle(rfq.title)
                            Quiet("${rfq.number} · ${rfq.qty} ${rfq.unit} · ${Dates.date(rfq.createdAt)}")
                            if (rfq.openQuotes > 0) Text(count(rfq.openQuotes, "open offer"))
                            StatusChip(rfq.status)
                        }
                    }
                }
            }
        }
    }
}

class NewRfqViewModel(private val container: AppContainer) : ViewModel() {
    val actions = Actions(viewModelScope)
    fun send(rfq: NewRfq) = actions.run { Route.RfqDetail(container.trade.createRfq(rfq).id) }
}

@Composable
fun NewRfqScreen() = RequireSignIn("Request a quotation") {
    val vm = containerViewModel { c, _ -> NewRfqViewModel(c) }
    val navigator = LocalNavigator.current
    val user = currentUser()
    val formatter = LocalMoney.current
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    var title by rememberSaveable { mutableStateOf("") }
    var description by rememberSaveable { mutableStateOf("") }
    var qty by rememberSaveable { mutableStateOf("") }
    var unit by rememberSaveable { mutableStateOf("units") }
    var target by rememberSaveable { mutableStateOf("") }
    var neededBy by rememberSaveable { mutableStateOf<String?>(null) }
    var city by rememberSaveable { mutableStateOf("") }
    var quality by rememberSaveable { mutableStateOf("") }
    var sample by rememberSaveable { mutableStateOf(false) }
    var name by rememberSaveable { mutableStateOf(user?.name.orEmpty()) }
    var phone by rememberSaveable { mutableStateOf(user?.phone.orEmpty()) }
    var company by rememberSaveable { mutableStateOf("") }
    OnResult(vm.actions) { if (it is Route) navigator.replace(it) }

    val number = qty.toIntOrNull()?.takeIf { it in 1..100_000_000 }
    val targetMinor = formatter?.parse(target)?.takeIf { it > 0 }
    val targetError = if (target.isNotBlank() && targetMinor == null) "Enter an amount." else null
    val ready = title.trim().length >= 3 && description.trim().length >= 5 && number != null && targetError == null && name.isNotBlank() && phone.isNotBlank()

    AppScreen("Request a quotation", vm.actions) { modifier ->
        ScrollColumn(modifier) {
            Field("What do you need?", title, { title = it }, max = 160)
            Field("Describe it", description, { description = it }, lines = 4, max = 5000, hint = "Size, material, colour, packing.")
            Field("Quantity", qty, { qty = it.filter(Char::isDigit) }, keyboard = KeyboardType.Number, max = 9)
            Field("Unit, such as units, kg or boxes", unit, { unit = it }, max = 30)
            if (formatter != null) {
                Field("Target price for one (${formatter.symbol}, optional)", target, { target = it }, error = targetError, hint = "Sellers do not see this.", keyboard = KeyboardType.Decimal, max = 14)
            }
            DateField("Needed by (optional)", neededBy) { neededBy = it }
            Field("Delivery city (optional)", city, { city = it }, max = 100)
            Field("Quality requirements (optional)", quality, { quality = it }, lines = 2, max = 2000)
            SwitchRow("I need a sample first", sample) { sample = it }
            SectionTitle("Contact")
            Quiet("Shared only with the seller whose offer you accept.")
            Field("Name", name, { name = it }, max = 120)
            Field("Phone number", phone, { phone = it }, keyboard = KeyboardType.Phone, max = 20)
            Field("Company (optional)", company, { company = it }, max = 160)
            MainButton("Send request", busy, enabled = ready) {
                vm.send(
                    NewRfq(
                        title = title.trim(), description = description.trim(), qty = number!!, unit = unit.trim().ifEmpty { "units" },
                        targetUnitMinor = targetMinor, neededBy = neededBy, city = city.trim().ifEmpty { null }, sampleRequired = sample,
                        qualityRequirements = quality.trim().ifEmpty { null },
                        contact = RfqContact(name.trim(), phone.trim(), company.trim().ifEmpty { null }),
                    ),
                )
            }
        }
    }
}
