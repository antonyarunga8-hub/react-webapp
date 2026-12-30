package com.apseshopping.app.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.apseshopping.app.AppContainer
import com.apseshopping.app.core.MoneyFormatter
import com.apseshopping.app.ui.nav.Navigator

val LocalContainer = staticCompositionLocalOf<AppContainer> { error("No container") }
val LocalNavigator = staticCompositionLocalOf<Navigator> { error("No navigator") }

/** Null until the server's market configuration has loaded. */
val LocalMoney = staticCompositionLocalOf<MoneyFormatter?> { null }

/** Set inside RequireSignIn. It keeps one person's view models from ever being shown to the next. */
val LocalPersonKey = staticCompositionLocalOf { "" }
val LocalOnline = staticCompositionLocalOf { true }

/** Creates a view model with the app's container. It belongs to the current navigation destination. */
@Composable
inline fun <reified VM : ViewModel> containerViewModel(
    key: String? = null,
    crossinline create: (AppContainer, SavedStateHandle) -> VM,
): VM {
    val container = LocalContainer.current
    val fullKey = "${VM::class.java.name}:${LocalPersonKey.current}:${key.orEmpty()}"
    return viewModel(key = fullKey, factory = viewModelFactory { initializer { create(container, createSavedStateHandle()) } })
}

/** Formats an amount, or says plainly that it cannot be shown yet. */
@Composable
fun money(minor: Long, currency: String? = null): String = LocalMoney.current?.format(minor, currency) ?: "Price unavailable"

/** Receives one-time results from [Actions], such as the id of something just created. */
@Composable
fun OnResult(actions: Actions, handle: (Any) -> Unit) {
    val latest by rememberUpdatedState(handle)
    LaunchedEffect(actions) { actions.results.collect { latest(it) } }
}

/** Runs [block] each time the screen comes to the front, including the first time. */
@Composable
fun OnShown(vararg keys: Any?, block: () -> Unit) {
    val owner = LocalLifecycleOwner.current
    val latest by rememberUpdatedState(block)
    LaunchedEffect(owner, *keys) { owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { latest() } }
}

@Composable
fun currentUser() = LocalContainer.current.session.user.collectAsStateWithLifecycle().value
