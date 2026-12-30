package com.apseshopping.app.ui.rfq

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import com.apseshopping.app.core.MoneyFormatter
import com.apseshopping.app.data.api.CounterOffer
import com.apseshopping.app.data.api.Quotation
import com.apseshopping.app.data.api.Rfq
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalMoney
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnResult
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.account.InvoicePanel
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.Choice
import com.apseshopping.app.ui.components.ConfirmDialog
import com.apseshopping.app.ui.components.Conversation
import com.apseshopping.app.ui.components.DateField
import com.apseshopping.app.ui.components.Fact
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.Message
import com.apseshopping.app.ui.components.MessageBox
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

class RfqViewModel(private val container: AppContainer, private val id: String) : ViewModel() {
    val rfq = Loader(viewModelScope) { container.trade.rfq(id) }
    val actions = Actions(viewModelScope)

    fun accept(quotationId: String) = change {
        val accepted = container.trade.acceptQuotation(quotationId)
        actions.say("Offer accepted. Invoice ${accepted.number} is ready to pay.")
    }

    fun counter(offer: CounterOffer) = change {
        container.trade.counterOffer(id, offer)
        actions.say("Your offer is sent.")
    }

    fun message(vendorId: String, body: String, onSent: () -> Unit) = change {
        container.trade.messageRfq(id, vendorId, body)
        onSent()
    }

    fun confirmDelivery() = change { container.trade.confirmDelivery(id) }
    fun withdraw() = change { container.trade.cancelRfq(id) }

    fun pay(invoiceId: String, provider: String, phone: String?) = actions.run {
        val payment = container.orders.payInvoice(invoiceId, provider, phone)
        Route.PaymentStatus(payment.id, payment.redirectUrl)
    }

    private fun change(block: suspend () -> Unit) = actions.run {
        block()
        rfq.refresh()
    }
}

@Composable
fun RfqScreen(route: Route.RfqDetail) = RequireSignIn("Quotation request") {
    val vm = containerViewModel { c, _ -> RfqViewModel(c, route.id) }
    val navigator = LocalNavigator.current
    val state by vm.rfq.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    OnShown { vm.rfq.refresh() }
    OnResult(vm.actions) { if (it is Route) navigator.open(it) }
    AppScreen("Quotation request", vm.actions) { modifier ->
        LoadContent(state, vm.rfq::refresh, modifier) { RfqContent(it, busy, vm) }
    }
}

@Composable
private fun RfqContent(rfq: Rfq, busy: Boolean, vm: RfqViewModel) {
    var confirming by rememberSaveable { mutableStateOf<String?>(null) }
    var countering by rememberSaveable { mutableStateOf<String?>(null) }
    var withdrawing by rememberSaveable { mutableStateOf(false) }
    var receiving by rememberSaveable { mutableStateOf(false) }
    val buyer = rfq.side == "buyer"

    ScrollColumn {
        Row(verticalAlignment = Alignment.CenterVertically) {
            SectionTitle(rfq.title, Modifier.weight(1f))
            StatusChip(rfq.status)
        }
        Panel {
            Fact("Reference", rfq.number)
            Fact("Quantity", "${rfq.qty} ${rfq.unit}")
            rfq.targetUnitMinor?.let { Fact("Your target for one", money(it, rfq.currency)) }
            rfq.neededBy?.let { Fact("Needed by", Dates.date(it)) }
            rfq.city?.let { Fact("Delivery city", it) }
            if (rfq.sampleRequired) Fact("Sample", "Needed first")
            Text(rfq.description)
            rfq.qualityRequirements?.let { Quiet(it) }
        }
        rfq.invoice?.let { invoice -> InvoicePanel(invoice, rfq.currency, busy) { provider, phone -> vm.pay(invoice.id, provider, phone) } }
        if (buyer && rfq.status == "delivered") {
            Panel {
                Text("The seller says this has been delivered. Confirm only when you have everything: it releases the payment to the seller.")
                MainButton("Confirm delivery", busy) { receiving = true }
            }
        }
        SectionTitle("Offers")
        if (rfq.quotations.isEmpty()) Quiet(if (rfq.vendors.isEmpty()) "We are choosing sellers to invite. Offers will show here." else "No offers yet.")
        for (quote in rfq.quotations) {
            Offer(quote, rfq, busy, canAnswer = buyer && rfq.open && quote.status == "submitted", onAccept = { confirming = quote.id }, onCounter = { countering = quote.id })
        }
        Messages(rfq, busy, vm::message)
        if (buyer && rfq.open) SecondButton("Withdraw request", enabled = !busy) { withdrawing = true }
    }

    rfq.quotations.find { it.id == confirming }?.let { quote ->
        ConfirmDialog(
            "Accept this offer?",
            "${quote.vendorName}: ${quote.qty} ${rfq.unit} for ${money(quote.unitMinor * quote.qty + quote.shippingMinor, rfq.currency)} including delivery. Other offers are declined, and you get an invoice to pay.",
            "Accept",
            { confirming = null },
        ) { vm.accept(quote.id) }
    }
    rfq.quotations.find { it.id == countering }?.let { quote ->
        val formatter = LocalMoney.current
        if (formatter != null) CounterDialog(quote, formatter, { countering = null }, vm::counter)
    }
    if (withdrawing) ConfirmDialog("Withdraw this request?", "Open offers are declined.", "Withdraw", { withdrawing = false }, vm::withdraw)
    if (receiving) ConfirmDialog("Everything arrived?", "This releases the payment to the seller.", "Confirm delivery", { receiving = false }, vm::confirmDelivery)
}

@Composable
private fun Offer(quote: Quotation, rfq: Rfq, busy: Boolean, canAnswer: Boolean, onAccept: () -> Unit, onCounter: () -> Unit) = Panel {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(if (quote.proposedBy == rfq.side) "Your offer to ${quote.vendorName}" else "From ${quote.vendorName}", Modifier.weight(1f), fontWeight = FontWeight.SemiBold)
        StatusChip(quote.status)
    }
    Fact("Price for one", money(quote.unitMinor, rfq.currency))
    Fact("Quantity", "${quote.qty} ${rfq.unit}")
    Fact("Delivery", money(quote.shippingMinor, rfq.currency))
    Fact("Total", money(quote.unitMinor * quote.qty + quote.shippingMinor, rfq.currency), strong = true)
    quote.moq?.let { Fact("Minimum quantity", "$it") }
    quote.leadTimeDays?.let { Fact("Ready in", "$it days") }
    quote.shippingTerms?.let { Fact("Delivery terms", it) }
    quote.notes?.let { Text(it) }
    Quiet("Valid until ${Dates.date(quote.validUntil)}")
    if (canAnswer && quote.proposedBy != rfq.side) MainButton("Accept offer", busy, onClick = onAccept)
    if (canAnswer) SecondButton(if (quote.proposedBy == rfq.side) "Change your offer" else "Make a counter-offer", enabled = !busy, onClick = onCounter)
}

@Composable
private fun CounterDialog(quote: Quotation, formatter: MoneyFormatter, onDismiss: () -> Unit, onSend: (CounterOffer) -> Unit) {
    var price by rememberSaveable { mutableStateOf(formatter.editable(quote.unitMinor)) }
    var qty by rememberSaveable { mutableStateOf("${quote.qty}") }
    var delivery by rememberSaveable { mutableStateOf(formatter.editable(quote.shippingMinor)) }
    var notes by rememberSaveable { mutableStateOf("") }
    var validUntil by rememberSaveable { mutableStateOf<String?>(null) }
    val symbol = formatter.symbol
    val priceMinor = formatter.parse(price)?.takeIf { it > 0 }
    val deliveryMinor = formatter.parse(delivery)
    val number = qty.toIntOrNull()?.takeIf { it > 0 }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Your offer to ${quote.vendorName}") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                Field("Price for one ($symbol)", price, { price = it }, error = if (priceMinor == null) "Enter an amount." else null, keyboard = KeyboardType.Decimal, max = 14)
                Field("Quantity", qty, { qty = it.filter(Char::isDigit) }, error = if (number == null) "Enter a quantity." else null, keyboard = KeyboardType.Number, max = 9)
                Field("Delivery ($symbol)", delivery, { delivery = it }, error = if (deliveryMinor == null) "Enter an amount, or 0." else null, keyboard = KeyboardType.Decimal, max = 14)
                Field("Note (optional)", notes, { notes = it }, max = 2000, lines = 2)
                DateField("Valid until", validUntil) { validUntil = it }
            }
        },
        confirmButton = {
            TextButton({
                onDismiss()
                onSend(CounterOffer(priceMinor!!, number!!, deliveryMinor!!, notes.trim().ifEmpty { null }, validUntil!!, quote.vendorId))
            }, enabled = priceMinor != null && number != null && deliveryMinor != null && validUntil != null) { Text("Send offer") }
        },
        dismissButton = { TextButton(onDismiss) { Text("Go back") } },
    )
}

@Composable
private fun Messages(rfq: Rfq, busy: Boolean, onSend: (String, String, () -> Unit) -> Unit) {
    if (rfq.vendors.isEmpty()) return // nobody to write to yet
    var vendorId by rememberSaveable { mutableStateOf(rfq.vendors.first().id) }
    if (rfq.vendors.size > 1) {
        SectionTitle("Write to")
        for (vendor in rfq.vendors) Choice(vendor.name, vendorId == vendor.id) { vendorId = vendor.id }
    }
    Conversation(
        rfq.messages.filter { it.vendorId == vendorId }.map {
            val mine = it.senderSide == rfq.side
            Message(it.id, if (mine) "You" else it.vendorName ?: "Seller", it.body, it.at, mine)
        },
    )
    MessageBox("Your message", busy) { body, onSent -> onSend(vendorId, body, onSent) }
}
