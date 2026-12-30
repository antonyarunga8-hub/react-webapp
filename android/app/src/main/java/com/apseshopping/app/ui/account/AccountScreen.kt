package com.apseshopping.app.ui.account

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.outlined.Build
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.PrivacyTip
import androidx.compose.material.icons.outlined.RequestQuote
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material.icons.outlined.SupportAgent
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.BuildConfig
import com.apseshopping.app.data.api.User
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.LocalContainer
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.ConfirmDialog
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.NavRow
import com.apseshopping.app.ui.components.OfflineNotice
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.SecondButton
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.components.SwitchRow
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.currentUser
import com.apseshopping.app.ui.nav.Route
import java.io.IOException
import kotlinx.coroutines.launch

class AccountViewModel(private val container: AppContainer) : ViewModel() {
    val actions = Actions(viewModelScope)

    /** Picks up changes made elsewhere, such as a verified email or business account. */
    fun refresh() {
        viewModelScope.launch {
            try {
                container.auth.refreshUser()
                if (container.session.signedIn) container.account.notifications()
            } catch (_: IOException) {
            }
        }
    }

    fun resendVerification() = actions.run {
        container.auth.resendVerification()
        actions.say("We sent the link again.")
    }

    fun signOut() = actions.run { container.auth.signOut() }
}

@Composable
fun AccountScreen(vm: AccountViewModel = containerViewModel { c, _ -> AccountViewModel(c) }) {
    val navigator = LocalNavigator.current
    val user = currentUser()
    OnShown { vm.refresh() }
    AppScreen("Account", vm.actions, showBack = false) { modifier ->
        Column(modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
            OfflineNotice(null)
            if (user == null) {
                Column(Modifier.padding(16.dp)) {
                    Panel {
                        SectionTitle("Welcome")
                        Text("Sign in to see your orders, save products and check out.")
                        MainButton("Sign in", needsNetwork = false) { navigator.go(Route.SignIn()) }
                        SecondButton("Create an account", needsNetwork = false) { navigator.go(Route.Register) }
                    }
                }
                NavRow("Services", Icons.Outlined.Build) { navigator.go(Route.Services) }
                Contact()
            } else {
                SignedIn(user, vm)
            }
            Quiet("Version ${BuildConfig.VERSION_NAME}", Modifier.padding(16.dp))
        }
    }
}

@Composable
private fun SignedIn(user: User, vm: AccountViewModel) {
    val navigator = LocalNavigator.current
    val container = LocalContainer.current
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    val unread by container.account.unread.collectAsStateWithLifecycle()
    var leaving by rememberSaveable { mutableStateOf(false) }

    Column(Modifier.padding(16.dp)) {
        Panel {
            SectionTitle(user.name)
            Quiet(user.email)
            if (!user.emailVerified) {
                Text("Your email address is not confirmed yet. Open the link we sent you.")
                TextButton(vm::resendVerification, enabled = !busy) { Text("Send the link again") }
            }
            if (user.wholesale) {
                val channel by container.mode.channel.collectAsStateWithLifecycle()
                SwitchRow("Wholesale prices", channel.key == "wholesale", "Shows trade prices and minimum quantities.", onChange = container.mode::setWholesale)
            }
        }
    }
    if (user.vendors.isNotEmpty()) {
        NavRow("Orders to fulfil", Icons.Outlined.Inventory2, user.vendors.joinToString { it.name }) { navigator.go(Route.SellerOrders) }
        HorizontalDivider()
    }
    NavRow("Notifications", Icons.Outlined.Notifications, if (unread > 0) "$unread unread" else null) { navigator.go(Route.Notifications) }
    NavRow("Wishlist", Icons.Outlined.FavoriteBorder) { navigator.go(Route.Wishlist) }
    NavRow("Services", Icons.Outlined.Build) { navigator.go(Route.Services) }
    NavRow("Bookings", Icons.Outlined.CalendarMonth) { navigator.go(Route.Bookings) }
    NavRow("Quotation requests", Icons.Outlined.RequestQuote) { navigator.go(Route.Rfqs) }
    NavRow("Invoices", Icons.AutoMirrored.Outlined.ReceiptLong) { navigator.go(Route.Invoices) }
    NavRow("Wholesale account", Icons.Outlined.Storefront) { navigator.go(Route.Wholesale) }
    NavRow("Support", Icons.Outlined.SupportAgent) { navigator.go(Route.Tickets) }
    HorizontalDivider()
    NavRow("Your details", Icons.Outlined.AccountCircle) { navigator.go(Route.Profile) }
    NavRow("Addresses", Icons.Outlined.LocationOn) { navigator.go(Route.Addresses) }
    NavRow("Password and devices", Icons.Outlined.Lock) { navigator.go(Route.Security) }
    NavRow("Notification settings", Icons.Outlined.Tune) { navigator.go(Route.NotificationSettings) }
    NavRow("Your data and privacy", Icons.Outlined.PrivacyTip) { navigator.go(Route.Privacy) }
    NavRow("Sign out", Icons.AutoMirrored.Outlined.Logout) { leaving = true }
    Contact()
    if (leaving) {
        ConfirmDialog("Sign out?", "Your saved orders and account details are removed from this phone.", "Sign out", { leaving = false }, vm::signOut)
    }
}

@Composable
private fun Contact() {
    val config by LocalContainer.current.catalogue.config.collectAsStateWithLifecycle()
    val contact = config?.contact ?: return
    val lines = listOfNotNull(contact.email, contact.phone, contact.address).filter { it.isNotBlank() }
    if (lines.isEmpty()) return
    HorizontalDivider()
    Column(Modifier.padding(16.dp)) {
        SectionTitle("Contact us")
        for (line in lines) Text(line)
    }
}
