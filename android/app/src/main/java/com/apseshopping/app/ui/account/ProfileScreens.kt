package com.apseshopping.app.ui.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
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
import com.apseshopping.app.core.ApiException
import com.apseshopping.app.core.Dates
import com.apseshopping.app.data.api.DeviceSession
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.OnResult
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.auth.PASSWORD_HINT
import com.apseshopping.app.ui.checkout.AddressDraft
import com.apseshopping.app.ui.checkout.AddressForm
import com.apseshopping.app.ui.checkout.detail
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.ConfirmDialog
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.PasswordField
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SecondButton
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.components.SwitchRow
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.currentUser
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

class ProfileViewModel(private val container: AppContainer) : ViewModel() {
    val actions = Actions(viewModelScope)

    fun save(name: String, phone: String) = actions.run {
        container.account.updateProfile(name, phone)
        container.auth.refreshUser()
        actions.say("Saved.")
    }
}

@Composable
fun ProfileScreen() = RequireSignIn("Your details") {
    val vm = containerViewModel { c, _ -> ProfileViewModel(c) }
    val user = currentUser()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    var name by rememberSaveable { mutableStateOf(user?.name.orEmpty()) }
    var phone by rememberSaveable { mutableStateOf(user?.phone.orEmpty()) }
    AppScreen("Your details", vm.actions) { modifier ->
        ScrollColumn(modifier) {
            Field("Full name", name, { name = it }, max = 120)
            Field("Phone number (optional)", phone, { phone = it }, keyboard = KeyboardType.Phone, max = 20)
            Quiet("Email: ${user?.email}. To change it, contact support.")
            MainButton("Save", busy, enabled = name.isNotBlank()) { vm.save(name, phone) }
        }
    }
}

private object AddressSaved

class AddressesViewModel(private val container: AppContainer) : ViewModel() {
    val addresses = Loader(viewModelScope) { container.account.addresses() }
    val actions = Actions(viewModelScope)
    private val _errors = MutableStateFlow<Map<String, String>>(emptyMap())
    val errors = _errors.asStateFlow()

    fun save(draft: AddressDraft, isDefault: Boolean) = actions.run(onError = {
        _errors.value = (it as? ApiException)?.fields.orEmpty()
        false
    }) {
        val market = container.catalogue.loadConfig().market
        _errors.value = draft.check(market)
        if (_errors.value.isNotEmpty()) return@run actions.say("Check the marked fields.")
        container.account.saveAddress(draft.toInput(market.country), isDefault)
        addresses.refresh()
        AddressSaved
    }

    fun delete(id: String) = actions.run {
        container.account.deleteAddress(id)
        addresses.refresh()
    }
}

@Composable
fun AddressesScreen() = RequireSignIn("Addresses") {
    val vm = containerViewModel { c, _ -> AddressesViewModel(c) }
    val user = currentUser()
    val state by vm.addresses.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    val errors by vm.errors.collectAsStateWithLifecycle()
    var adding by rememberSaveable { mutableStateOf(false) }
    var draft by remember { mutableStateOf(AddressDraft.of(user)) }
    var isDefault by rememberSaveable { mutableStateOf(false) }
    var deleting by rememberSaveable { mutableStateOf<String?>(null) }
    OnShown { vm.addresses.refresh() }
    OnResult(vm.actions) {
        if (it is AddressSaved) {
            adding = false
            draft = AddressDraft.of(user)
        }
    }
    AppScreen("Addresses", vm.actions) { modifier ->
        LoadContent(state, vm.addresses::refresh, modifier) { addresses ->
            ScrollColumn {
                if (addresses.isEmpty() && !adding) Quiet("You have no saved addresses.")
                for (address in addresses) {
                    Panel {
                        Text((address.label ?: address.name) + if (address.isDefault) " (default)" else "", fontWeight = FontWeight.SemiBold)
                        Text(address.detail())
                        TextButton({ deleting = address.id }, enabled = !busy) { Text("Delete") }
                    }
                }
                if (adding) {
                    SectionTitle("New address")
                    AddressForm(draft, errors) { draft = it }
                    SwitchRow("Use as my default address", isDefault) { isDefault = it }
                    MainButton("Save address", busy) { vm.save(draft, isDefault) }
                    TextButton({ adding = false }) { Text("Go back") }
                } else {
                    SecondButton("Add an address", needsNetwork = false) { adding = true }
                }
            }
        }
    }
    deleting?.let { id -> ConfirmDialog("Delete this address?", "Past orders keep their own copy.", "Delete", { deleting = null }) { vm.delete(id) } }
}

private object PasswordChanged

class SecurityViewModel(private val container: AppContainer) : ViewModel() {
    val sessions = Loader(viewModelScope) { container.account.sessions() }
    val actions = Actions(viewModelScope)

    fun changePassword(current: String, new: String) = actions.run {
        container.account.changePassword(current, new)
        actions.say("Password changed. Your other devices were signed out.")
        sessions.refresh()
        PasswordChanged
    }

    fun end(session: DeviceSession) = actions.run {
        container.account.endSession(session.id)
        sessions.refresh()
    }
}

@Composable
fun SecurityScreen() = RequireSignIn("Password and devices") {
    val vm = containerViewModel { c, _ -> SecurityViewModel(c) }
    val state by vm.sessions.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    var current by remember { mutableStateOf("") }
    var new by remember { mutableStateOf("") }
    OnShown { vm.sessions.refresh() }
    OnResult(vm.actions) {
        if (it is PasswordChanged) {
            current = ""
            new = ""
        }
    }
    AppScreen("Password and devices", vm.actions) { modifier ->
        LoadContent(state, vm.sessions::refresh, modifier) { sessions ->
            ScrollColumn {
                SectionTitle("Change password")
                PasswordField("Current password", current, { current = it })
                PasswordField("New password", new, { new = it }, hint = PASSWORD_HINT)
                MainButton("Change password", busy, enabled = current.isNotEmpty() && new.length >= 10) { vm.changePassword(current, new) }
                SectionTitle("Signed-in devices")
                for (session in sessions) SessionRow(session, busy) { vm.end(session) }
            }
        }
    }
}

@Composable
private fun SessionRow(session: DeviceSession, busy: Boolean, onEnd: () -> Unit) = Panel {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            val kind = when (session.kind) {
                "android" -> "Android app"
                "ios" -> "iPhone app"
                else -> "Web browser"
            }
            Text(kind + if (session.current) " (this device)" else "", fontWeight = FontWeight.SemiBold)
            Quiet("Last used ${Dates.dateTime(session.lastSeenAt)}")
        }
        if (!session.current) TextButton(onEnd, enabled = !busy) { Text("Sign out") }
    }
}
