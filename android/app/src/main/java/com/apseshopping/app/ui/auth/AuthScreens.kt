package com.apseshopping.app.ui.auth

import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.input.KeyboardType
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.apseshopping.app.AppContainer
import com.apseshopping.app.core.ApiException
import com.apseshopping.app.ui.Actions
import com.apseshopping.app.ui.LocalNavigator
import com.apseshopping.app.ui.OnResult
import com.apseshopping.app.ui.components.AppScreen
import com.apseshopping.app.ui.components.Field
import com.apseshopping.app.ui.components.MainButton
import com.apseshopping.app.ui.components.MessageState
import com.apseshopping.app.ui.components.PasswordField
import com.apseshopping.app.ui.components.Quiet
import com.apseshopping.app.ui.components.ScrollColumn
import com.apseshopping.app.ui.components.SecondButton
import com.apseshopping.app.ui.containerViewModel
import com.apseshopping.app.ui.nav.Route
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

const val PASSWORD_HINT = "At least 10 characters."

private object SignedIn

class AuthViewModel(private val container: AppContainer) : ViewModel() {
    val actions = Actions(viewModelScope)

    private val _codeNeeded = MutableStateFlow(false)
    val codeNeeded = _codeNeeded.asStateFlow()
    private val _errors = MutableStateFlow<Map<String, String>>(emptyMap())
    val errors = _errors.asStateFlow()
    private val _resetMessage = MutableStateFlow<String?>(null)
    val resetMessage = _resetMessage.asStateFlow()

    fun signIn(email: String, password: String, otp: String) = attempt {
        container.auth.signIn(email, password, otp.takeIf { _codeNeeded.value })
        SignedIn
    }

    fun register(name: String, email: String, phone: String, password: String) = attempt {
        container.auth.register(name, email, phone, password)
        SignedIn
    }

    fun sendReset(email: String) = attempt { _resetMessage.value = container.auth.forgotPassword(email) }

    private fun attempt(block: suspend () -> Any?) = actions.run(onError = { e ->
        _errors.value = (e as? ApiException)?.fields.orEmpty()
        val needsCode = e is ApiException && e.code == "otp_required"
        if (needsCode) _codeNeeded.value = true
        needsCode // the code field explains itself
    }) {
        _errors.value = emptyMap()
        block()
    }
}

@Composable
fun SignInScreen(route: Route.SignIn, vm: AuthViewModel = containerViewModel { c, _ -> AuthViewModel(c) }) {
    val navigator = LocalNavigator.current
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    val codeNeeded by vm.codeNeeded.collectAsStateWithLifecycle()
    val errors by vm.errors.collectAsStateWithLifecycle()
    var email by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") } // never written to saved state
    var otp by remember { mutableStateOf("") }
    OnResult(vm.actions) { if (it is SignedIn) navigator.finishSignIn() }

    AppScreen("Sign in", vm.actions) { modifier ->
        ScrollColumn(modifier) {
            if (route.expired) Text("Your session has ended. Sign in again to continue.")
            Field("Email", email, { email = it }, error = errors["email"], keyboard = KeyboardType.Email, max = 254)
            PasswordField("Password", password, { password = it }, errors["password"])
            if (codeNeeded) {
                Text("Enter the 6-digit code from your authenticator app.")
                Field("6-digit code", otp, { otp = it.filter(Char::isDigit) }, error = errors["otp"], keyboard = KeyboardType.Number, max = 6)
            }
            MainButton("Sign in", busy, enabled = email.isNotBlank() && password.isNotEmpty() && (!codeNeeded || otp.length == 6)) {
                vm.signIn(email, password, otp)
            }
            TextButton({ navigator.go(Route.ForgotPassword(email.trim())) }) { Text("Forgot your password?") }
            SecondButton("Create an account", needsNetwork = false) { navigator.go(Route.Register) }
        }
    }
}

@Composable
fun RegisterScreen(vm: AuthViewModel = containerViewModel { c, _ -> AuthViewModel(c) }) {
    val navigator = LocalNavigator.current
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    val errors by vm.errors.collectAsStateWithLifecycle()
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var phone by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    OnResult(vm.actions) { if (it is SignedIn) navigator.finishSignIn() }

    AppScreen("Create an account", vm.actions) { modifier ->
        ScrollColumn(modifier) {
            Field("Full name", name, { name = it }, error = errors["name"], max = 120)
            Field("Email", email, { email = it }, error = errors["email"], keyboard = KeyboardType.Email, max = 254)
            Field("Phone number (optional)", phone, { phone = it }, error = errors["phone"], keyboard = KeyboardType.Phone, max = 20)
            PasswordField("Password", password, { password = it }, errors["password"], PASSWORD_HINT)
            MainButton("Create account", busy, enabled = name.isNotBlank() && email.isNotBlank() && password.length >= 10) {
                vm.register(name, email, phone, password)
            }
            Quiet("We will email you a link to confirm your address.")
        }
    }
}

@Composable
fun ForgotPasswordScreen(route: Route.ForgotPassword, vm: AuthViewModel = containerViewModel { c, _ -> AuthViewModel(c) }) {
    val navigator = LocalNavigator.current
    val busy by vm.actions.busy.collectAsStateWithLifecycle()
    val errors by vm.errors.collectAsStateWithLifecycle()
    val message by vm.resetMessage.collectAsStateWithLifecycle()
    var email by rememberSaveable { mutableStateOf(route.email) }
    AppScreen("Reset your password", vm.actions) { modifier ->
        val sent = message
        if (sent != null) {
            MessageState("Check your email", "$sent The link opens in your browser. Then come back here to sign in.", modifier, actionLabel = "Back to sign in", onAction = navigator::back)
        } else {
            ScrollColumn(modifier) {
                Text("Enter your account's email address and we will send a link to choose a new password.")
                Field("Email", email, { email = it }, error = errors["email"], keyboard = KeyboardType.Email, max = 254)
                MainButton("Send link", busy, enabled = email.isNotBlank()) { vm.sendReset(email) }
            }
        }
    }
}
