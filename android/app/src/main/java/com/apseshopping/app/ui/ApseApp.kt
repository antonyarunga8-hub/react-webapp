package com.apseshopping.app.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.outlined.Category
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.ShoppingCart
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarDefaults
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.apseshopping.app.AppContainer
import com.apseshopping.app.core.DeepLink
import com.apseshopping.app.core.MoneyFormatter
import com.apseshopping.app.ui.nav.ApseNavHost
import com.apseshopping.app.ui.nav.Navigator
import com.apseshopping.app.ui.nav.Route
import com.apseshopping.app.ui.nav.route
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext

private data class Tab(val route: Route, val label: String, val icon: ImageVector)

private val TABS = listOf(
    Tab(Route.Home, "Home", Icons.Outlined.Home),
    Tab(Route.Categories, "Categories", Icons.Outlined.Category),
    Tab(Route.Cart, "Cart", Icons.Outlined.ShoppingCart),
    Tab(Route.Orders, "Orders", Icons.AutoMirrored.Outlined.ReceiptLong),
    Tab(Route.Account, "Account", Icons.Outlined.AccountCircle),
)

@Composable
fun ApseApp(container: AppContainer, pendingLink: StateFlow<DeepLink?>, onLinkOpened: () -> Unit) {
    val controller = rememberNavController()
    val navigator = remember(controller) { Navigator(controller) }
    val online by container.connectivity.online.collectAsStateWithLifecycle()
    val config by container.catalogue.config.collectAsStateWithLifecycle()
    val money = remember(config) { config?.market?.let { runCatching { MoneyFormatter(it.currency, it.locale) }.getOrNull() } }
    val link by pendingLink.collectAsStateWithLifecycle()

    // Configuration and the profile can both change on the server, so read them again on start and reconnection.
    LaunchedEffect(online) {
        try {
            container.catalogue.loadConfig()
            container.auth.refreshUser()
        } catch (_: IOException) {
            // Each screen reports its own loading problems.
        }
    }
    LaunchedEffect(Unit) {
        // The refusal is noticed on a network thread, and navigation belongs to the main one.
        withContext(Dispatchers.Main.immediate) { container.session.expired.collect { navigator.open(Route.SignIn(expired = true)) } }
    }

    CompositionLocalProvider(
        LocalContainer provides container,
        LocalNavigator provides navigator,
        LocalMoney provides money,
        LocalOnline provides online,
    ) {
        Surface(color = MaterialTheme.colorScheme.background) {
            val entry by controller.currentBackStackEntryAsState()
            val current = TABS.find { entry?.destination?.hasRoute(it.route::class) == true }
            Column {
                val insets = if (current != null) Modifier.consumeWindowInsets(NavigationBarDefaults.windowInsets) else Modifier
                Box(Modifier.weight(1f).then(insets)) { ApseNavHost(controller) }
                if (current != null) {
                    val cartCount by container.cart.count.collectAsStateWithLifecycle()
                    BottomBar(current, cartCount) { navigator.tab(it) }
                }
            }
            LaunchedEffect(link, entry != null) {
                val target = link?.takeIf { entry != null }?.route() ?: return@LaunchedEffect
                onLinkOpened()
                if (target is Route.Orders) navigator.tab(target) else navigator.open(target)
            }
        }
    }
}

@Composable
private fun BottomBar(current: Tab, cartCount: Int, onSelect: (Route) -> Unit) {
    NavigationBar {
        for (tab in TABS) {
            val badge = cartCount.takeIf { tab.route is Route.Cart && it > 0 }
            NavigationBarItem(
                selected = tab == current,
                onClick = { onSelect(tab.route) },
                label = { Text(tab.label) },
                icon = {
                    BadgedBox({ if (badge != null) Badge { Text(if (badge > 99) "99+" else "$badge", Modifier.clearAndSetSemantics {}) } }) {
                        Icon(tab.icon, contentDescription = badge?.let { if (it == 1) "1 item" else "$it items" })
                    }
                },
            )
        }
    }
}
