package com.apseshopping.app.data.repo

import com.apseshopping.app.core.ApiException
import com.apseshopping.app.data.api.ApseApi
import com.apseshopping.app.data.api.EmailRequest
import com.apseshopping.app.data.api.LoginRequest
import com.apseshopping.app.data.api.RegisterRequest
import com.apseshopping.app.data.session.SessionManager
import com.apseshopping.app.push.PushRegistrar
import java.io.IOException
import kotlinx.coroutines.withTimeoutOrNull

class AuthRepository(
    private val api: ApseApi,
    private val session: SessionManager,
    private val cart: CartRepository,
    private val wishlist: WishlistRepository,
    private val push: PushRegistrar,
) {
    /** Throws [ApiException] with code `otp_required` when the account uses two-step verification. */
    suspend fun signIn(email: String, password: String, otp: String?) =
        start(api.login(LoginRequest(email.trim(), password, otp?.trim()?.ifEmpty { null })).token)

    suspend fun register(name: String, email: String, phone: String?, password: String) =
        start(api.register(RegisterRequest(name.trim(), email.trim(), phone?.trim()?.ifEmpty { null }, password)).token)

    suspend fun forgotPassword(email: String): String = api.forgotPassword(EmailRequest(email.trim())).message

    suspend fun resendVerification() = api.resendVerification()

    private suspend fun start(token: String) {
        session.begin(token) { api.me().user ?: throw ApiException(401, "unauthenticated", "Sign in did not finish. Try again.") }
        // Sign-in has worked. These can fail on a bad connection and are tried again when the basket or wishlist opens.
        quietly { cart.load() }
        quietly { wishlist.refresh() }
        push.onSignedIn()
    }

    /** Reads the profile again. The server answers "nobody" for an ended session rather than an error. */
    suspend fun refreshUser() {
        val token = session.token ?: return
        val user = api.me().user
        if (user == null) session.onRejected(token) else session.update(token, user)
    }

    /** Always signs out on the device, even when the server cannot be told. */
    suspend fun signOut() {
        push.onSigningOut()
        quietly { withTimeoutOrNull(5_000) { api.logout() } }
        session.end()
    }

    private suspend fun quietly(block: suspend () -> Unit) {
        try {
            block()
        } catch (_: IOException) {
        }
    }
}
