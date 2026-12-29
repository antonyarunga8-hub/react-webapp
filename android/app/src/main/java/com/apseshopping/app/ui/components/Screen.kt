package com.apseshopping.app.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.LocalPersonKey
import com.apseshopping.app.ui.currentUser
import com.apseshopping.app.ui.nav.Route

/** The frame every screen shares: title, Back, and messages from [actions]. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppScreen(
    title: String,
    actions: Actions? = null,
    showBack: Boolean = true,
    buttons: @Composable RowScope.() -> Unit = {},
    bottomBar: @Composable () -> Unit = {},
    floatingButton: @Composable () -> Unit = {},
    content: @Composable (Modifier) -> Unit,
) {
    val navigator = LocalNavigator.current
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.semantics { heading() }) },
                navigationIcon = {
                    if (showBack) {
                        IconButton(navigator::back) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Back") }
                    }
                },
                actions = buttons,
            )
        },
        bottomBar = bottomBar,
        floatingActionButton = floatingButton,
        snackbarHost = { Messages(actions) },
    ) { padding -> content(Modifier.padding(padding)) }
}

@Composable
fun Messages(actions: Actions?) {
    val host = remember { SnackbarHostState() }
    if (actions != null) LaunchedEffect(actions) { actions.messages.collect { host.showSnackbar(it, withDismissAction = true) } }
    SnackbarHost(host)
}

/** A scrolling column for forms and detail pages. */
@Composable
fun ScrollColumn(
    modifier: Modifier = Modifier,
    padding: PaddingValues = PaddingValues(16.dp),
    content: @Composable ColumnScope.() -> Unit,
) = Column(
    modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).fillMaxWidth().padding(padding),
    verticalArrangement = Arrangement.spacedBy(16.dp),
    content = content,
)

/** Shows [content] to signed-in people, and a way to sign in to everyone else. */
@Composable
fun RequireSignIn(title: String, showBack: Boolean = true, content: @Composable () -> Unit) {
    val navigator = LocalNavigator.current
    val user = currentUser()
    if (user != null) {
        key(user.id) { CompositionLocalProvider(LocalPersonKey provides user.id, content = content) }
        return
    }
    AppScreen(title, showBack = showBack) { modifier ->
        MessageState(
            "Sign in to continue",
            "This part of the app belongs to your account.",
            modifier,
            Icons.Outlined.AccountCircle,
            "Sign in",
        ) { navigator.go(Route.SignIn()) }
    }
}
