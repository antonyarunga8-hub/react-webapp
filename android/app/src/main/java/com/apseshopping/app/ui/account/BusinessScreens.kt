package com.apseshopping.app.ui.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.core.Dates
import com.apseshopping.app.data.api.BusinessApplication
import com.apseshopping.app.data.api.Invoice
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalContainer
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnResult
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.checkout.PayChoices
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.Fact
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
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.money
import com.apseshopping.app.ui.nav.Route

class WholesaleViewModel(private val container: AppContainer) : ViewModel() {
    val account = Loader(viewModelScope) { container.account.businessAccount() }
    val actions = Actions(viewModelScope)

    fun refresh() {
        account.refresh()
        actions.run(onError = { true }) { container.auth.refreshUser() } // may have been verified since
    }

    fun apply(application: BusinessApplication) = actions.run {
        container.account.applyForBusiness(application)
        account.refresh()
        actions.say("Your application is in.")
    }
}

@Composable
fun WholesaleScreen() = RequireSignIn("Wholesale account") {
    val vm = containerViewModel { c, _ -> WholesaleViewModel(c) }
    val container = LocalContainer.current
    val navigator = LocalNavigator.current
    val state by vm.account.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    val channel by container.mode.channel.collectAsStateWithLifecycle()
    OnShown { vm.refresh() }
    AppScreen("Wholesale account", vm.actions) { modifier ->
        LoadContent(state, vm.account::refresh, modifier) { account ->
            ScrollColumn {
                if (account != null) {
                    Panel {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            SectionTitle(account.company, Modifier.weight(1f))
                            StatusChip(account.status)
                        }
                        account.taxId?.let { Fact("Tax number", it) }
                        when (account.status) {
                            "pending" -> Text("We are reviewing your application. We will let you know when it is decided.")
                            "rejected" -> Text(account.reviewNote?.let { "Not approved: $it" } ?: "Your application was not approved. You can apply again.")
                            "verified" -> SwitchRow("Show wholesale prices", channel.key == "wholesale", onChange = container.mode::setWholesale)
                        }
                    }
                }
                if (account?.status == "verified") {
                    MainButton("See products", needsNetwork = false) { navigator.go(Route.Products(title = "All products")) }
                }
                if (account == null || account.status == "rejected") Application(busy, vm::apply)
            }
        }
    }
}

@Composable
private fun Application(busy: Boolean, onApply: (BusinessApplication) -> Unit) {
    val config by LocalContainer.current.catalogue.config.collectAsStateWithLifecycle()
    var company by rememberSaveable { mutableStateOf("") }
    var taxId by rememberSaveable { mutableStateOf("") }
    var website by rememberSaveable { mutableStateOf("") }
    var city by rememberSaveable { mutableStateOf("") }
    var region by rememberSaveable { mutableStateOf("") }
    Panel {
        SectionTitle("Apply for wholesale prices")
        Text("Wholesale prices are for registered businesses. Our team checks each application.")
        Field("Company name", company, { company = it }, max = 160)
        Field("Tax number (optional)", taxId, { taxId = it }, max = 40)
        Field("Website (optional)", website, { website = it }, keyboard = KeyboardType.Uri, hint = "Starting with https://")
        Field("City (optional)", city, { city = it }, max = 100)
        Field("State or region (optional)", region, { region = it }, max = 100)
        MainButton("Send application", busy, enabled = company.trim().length >= 2) {
            onApply(BusinessApplication(company.trim(), taxId.orNull(), website.orNull(), city.orNull(), region.orNull(), config?.market?.country))
        }
    }
}

private fun String.orNull() = trim().ifEmpty { null }

class InvoicesViewModel(private val container: AppContainer) : ViewModel() {
    val invoices = Loader(viewModelScope) { container.orders.invoices() }
    val actions = Actions(viewModelScope)

    fun pay(id: String, provider: String, phone: String?) = actions.run {
        val payment = container.orders.payInvoice(id, provider, phone)
        Route.PaymentStatus(payment.id, payment.redirectUrl)
    }
}

@Composable
fun InvoicesScreen() = RequireSignIn("Invoices") {
    val vm = containerViewModel { c, _ -> InvoicesViewModel(c) }
    val navigator = LocalNavigator.current
    val state by vm.invoices.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    OnShown { vm.invoices.refresh() }
    OnResult(vm.actions) { if (it is Route) navigator.open(it) }
    AppScreen("Invoices", vm.actions) { modifier ->
        LoadContent(state, vm.invoices::refresh, modifier) { invoices ->
            if (invoices.isEmpty()) {
                MessageState("No invoices yet", "Invoices for orders, bookings and quotations will show here.", icon = Icons.AutoMirrored.Outlined.ReceiptLong)
            } else {
                LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(invoices, key = { it.id }) { InvoicePanel(it, null, busy) { provider, phone -> vm.pay(it.id, provider, phone) } }
                }
            }
        }
    }
}

/** An invoice, with a way to pay it when it is due. [currency] fills in for invoices listed inside another record. */
@Composable
fun InvoicePanel(invoice: Invoice, currency: String?, busy: Boolean, onPay: (String, String?) -> Unit) = Panel {
    Row(verticalAlignment = Alignment.CenterVertically) {
        SectionTitle(invoice.number, Modifier.weight(1f))
        StatusChip(invoice.status)
    }
    val amount = money(invoice.totalMinor, invoice.currency ?: currency)
    Text(amount, fontWeight = FontWeight.SemiBold)
    val kind = when (invoice.kind) {
        "booking" -> "Service booking"
        "rfq" -> "Quotation"
        "customer" -> "Order"
        else -> null
    }
    Quiet(listOfNotNull(kind, Dates.date(invoice.issuedAt).ifEmpty { null }).joinToString(" · "))
    if (invoice.payable) PayChoices(amount, busy, onPay)
}
