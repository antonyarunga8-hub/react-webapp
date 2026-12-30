package com.apseshopping.app.ui.account

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.BuildConfig
import com.apseshopping.app.core.Dates
import com.apseshopping.app.core.DeepLinks
import com.apseshopping.app.data.api.AppNotification
import com.apseshopping.app.data.api.NotificationPreferences
import com.apseshopping.app.data.api.PreferenceChange
import com.apseshopping.app.push.PushStatus
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.Loader
import com.apseshopping.app.ui.LocalContainer
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.LocalOnline
import com.apseshopping.app.ui.OnShown
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.Label
import com.apseshopping.app.ui.components.LoadContent
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.Panel
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.RequireSignIn
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SecondButton
import com.apseshopping.app.ui.components.SectionTitle
import com.apseshopping.app.ui.components.SwitchRow
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.nav.route

class NotificationsViewModel(private val container: AppContainer) : ViewModel() {
    val notifications = Loader(viewModelScope) { container.account.notifications() }
    val actions = Actions(viewModelScope)

    fun markRead(id: String?) = actions.run(onError = { id != null }) { // a single one is marked in passing; no need to complain
        container.account.markRead(id)
        notifications.refresh()
    }
}

@Composable
fun NotificationsScreen() = RequireSignIn("Notifications") {
    val vm = containerViewModel { c, _ -> NotificationsViewModel(c) }
    val navigator = LocalNavigator.current
    val state by vm.notifications.state.collectAsStateWithLifecycle()
    val unread by LocalContainer.current.account.unread.collectAsStateWithLifecycle()
    OnShown { vm.notifications.refresh() }
    AppScreen(
        "Notifications",
        vm.actions,
        buttons = { if (unread > 0) TextButton({ vm.markRead(null) }, enabled = LocalOnline.current) { Text("Mark all read") } },
    ) { modifier ->
        LoadContent(state, vm.notifications::refresh, modifier) { items ->
            if (items.isEmpty()) {
                MessageState("No notifications", "News about your orders, bookings and requests will show here.", icon = Icons.Outlined.Notifications)
            } else {
                LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(items, key = { it.id }) { item ->
                        NotificationRow(item) {
                            if (item.readAt == null) vm.markRead(item.id)
                            DeepLinks.parse(item.link, BuildConfig.APP_LINK_HOST)?.let { navigator.go(it.route()) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NotificationRow(item: AppNotification, onClick: () -> Unit) = Panel(onClick = onClick) {
    if (item.readAt == null) Label("New")
    Text(item.title, fontWeight = if (item.readAt == null) FontWeight.SemiBold else null)
    if (item.body.isNotBlank()) Text(item.body)
    Quiet(Dates.dateTime(item.createdAt))
}

class NotificationSettingsViewModel(private val container: AppContainer) : ViewModel() {
    val preferences = Loader(viewModelScope) { container.account.preferences() }
    val actions = Actions(viewModelScope)
    val pushStatus = container.push.status

    init {
        preferences.refresh()
    }

    fun set(channel: String, topic: String, enabled: Boolean) = actions.run {
        container.account.setPreference(PreferenceChange(channel, topic, enabled))
        preferences.refresh()
    }
}

private val CHANNELS = listOf("email" to "Email", "sms" to "Text message", "whatsapp" to "WhatsApp", "push" to "Push notifications")

@Composable
fun NotificationSettingsScreen() = RequireSignIn("Notification settings") {
    val vm = containerViewModel { c, _ -> NotificationSettingsViewModel(c) }
    val state by vm.preferences.state.collectAsStateWithLifecycle()
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    AppScreen("Notification settings", vm.actions) { modifier ->
        LoadContent(state, vm.preferences::refresh, modifier) { preferences ->
            ScrollColumn {
                Topic("Orders and account", "transactional", preferences.transactional, preferences, vm.pushStatus, busy, vm::set)
                Topic("Offers and news", "marketing", preferences.marketing, preferences, vm.pushStatus, busy, vm::set)
                if (vm.pushStatus == PushStatus.READY) PushPermission()
            }
        }
    }
}

@Composable
private fun Topic(
    title: String,
    topic: String,
    values: Map<String, Boolean>,
    preferences: NotificationPreferences,
    push: PushStatus,
    busy: Boolean,
    onSet: (String, String, Boolean) -> Unit,
) = Panel {
    SectionTitle(title)
    for ((key, label) in CHANNELS) {
        val detail = when {
            key == "push" && push == PushStatus.NOT_CONFIGURED -> "Not set up in this version of the app."
            preferences.available[key] == false -> "Not set up yet. Your choice is kept for when it is."
            else -> null
        }
        SwitchRow(label, values[key] == true, detail, enabled = !busy && LocalOnline.current) { onSet(key, topic, it) }
    }
}

/** Android 13 and later ask before an app may show notifications. */
@Composable
private fun PushPermission() {
    if (Build.VERSION.SDK_INT < 33) return
    val context = LocalContext.current
    var granted by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
    }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted = it }
    if (!granted) {
        Quiet("This phone is blocking notifications from ApseShopping.")
        SecondButton("Allow notifications", needsNetwork = false) { ask.launch(Manifest.permission.POST_NOTIFICATIONS) }
    }
}
