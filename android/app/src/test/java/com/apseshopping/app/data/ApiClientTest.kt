package com.apseshopping.app.data

import com.apseshopping.app.core.ApiException
import com.apseshopping.app.core.NoConnectionException
import com.apseshopping.app.core.userMessage
import com.apseshopping.app.data.api.ApiClient
import com.apseshopping.app.data.api.ApseApi
import com.apseshopping.app.data.api.DeviceToken
import com.apseshopping.app.data.api.LoginRequest
import com.apseshopping.app.data.api.QtyRequest
import com.apseshopping.app.data.session.SessionManager
import com.apseshopping.app.data.session.SessionStore
import com.apseshopping.app.MemorySessionStore
import com.apseshopping.app.buyer
import com.apseshopping.app.fixtureResponse
import com.apseshopping.app.json
import com.apseshopping.app.noContent
import com.apseshopping.app.signedInAs
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.onSubscription
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.SocketPolicy
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiClientTest {
    private val server = MockWebServer()

    @After
    fun stop() = server.shutdown()

    private fun client(store: SessionStore): Pair<ApseApi, SessionManager> {
        val session = SessionManager(store)
        val url = server.url("/api/v1/").toString()
        return ApiClient.create(url, ApiClient.okHttp(url, session, "test-agent")) to session
    }

    private fun <T : Throwable> failure(type: Class<T>, block: suspend () -> Unit): T = assertThrows(type) { runBlocking { block() } }

    @Test
    fun `sends the bearer token and a native client name`() = runBlocking {
        val (api, _) = client(signedInAs(buyer, "secret-token"))
        server.enqueue(fixtureResponse("me_buyer"))
        api.me()
        val request = server.takeRequest()
        assertEquals("Bearer secret-token", request.getHeader("Authorization"))
        assertEquals("test-agent", request.getHeader("User-Agent"))
        assertEquals("/api/v1/me", request.path)
    }

    @Test
    fun `login names the android client and sends no old token`() = runBlocking {
        val (api, _) = client(signedInAs(buyer))
        server.enqueue(json("""{"user":{},"token":"new"}"""))
        assertEquals("new", api.login(LoginRequest("a@b.test", "pw")).token)
        val request = server.takeRequest()
        assertNull(request.getHeader("Authorization"))
        assertEquals("""{"email":"a@b.test","password":"pw","client":"android"}""", request.body.readUtf8())
    }

    @Test
    fun `a refused session is cleared and announced`() = runBlocking {
        val store = signedInAs(buyer)
        val (api, session) = client(store)
        var cleaned = 0
        session.onEnded = { cleaned++ }
        server.enqueue(fixtureResponse("error_unauthenticated", 401))
        withTimeout(5_000) {
            session.expired.onSubscription {
                val error = failure(ApiException::class.java) { api.orders(24, 0) }
                assertEquals("Sign in to continue.", error.message)
            }.first()
        }
        assertNull(store.saved)
        assertNull(session.user.value)
        assertNull(session.token)
        assertEquals(1, cleaned)
    }

    @Test
    fun `a wrong password does not end the current session`() {
        val (api, session) = client(signedInAs(buyer))
        server.enqueue(fixtureResponse("error_credentials", 401))
        val error = failure(ApiException::class.java) { api.login(LoginRequest("a@b.test", "nope")) }
        assertEquals("bad_credentials", error.code)
        assertTrue(session.signedIn)
    }

    @Test
    fun `a late refusal of an old token leaves the new session alone`() {
        val (_, session) = client(signedInAs(buyer, "new"))
        session.onRejected("old")
        assertTrue(session.signedIn)
    }

    @Test
    fun `sign-in is not kept when the profile cannot be read`() {
        val store = MemorySessionStore()
        val (api, session) = client(store)
        server.enqueue(MockResponse().setResponseCode(503))
        failure(ApiException::class.java) { session.begin("t") { api.me().user!! } }
        assertNull(store.saved)
        assertNull(session.token)
    }

    @Test
    fun `server errors keep their code, message and fields`() {
        val (api, _) = client(MemorySessionStore())
        server.enqueue(fixtureResponse("error_postal", 400))
        val error = failure(ApiException::class.java) { api.config() }
        assertEquals("validation_failed", error.code)
        assertEquals("Enter a valid postal code.", error.userMessage)
        assertEquals("Enter a valid postal code.", error.fields["address.postal_code"])
    }

    @Test
    fun `an error page that is not JSON still gives a readable message`() {
        val (api, _) = client(MemorySessionStore())
        server.enqueue(MockResponse().setResponseCode(502).setBody("<html>Bad gateway</html>"))
        val error = failure(ApiException::class.java) { api.config() }
        assertEquals("http_502", error.code)
        assertEquals("Something went wrong on our side. Try again.", error.userMessage)
    }

    @Test
    fun `a page from someone else's network is a failed request, not a crash`() {
        val (api, _) = client(MemorySessionStore())
        for (body in listOf("<html>Sign in to Wi-Fi</html>", "", "{\"market\":")) {
            server.enqueue(MockResponse().setBody(body))
            assertEquals("unreadable_answer", failure(ApiException::class.java) { api.config() }.code)
        }
    }

    @Test
    fun `a dropped connection is not mistaken for an answer`() {
        val (api, _) = client(MemorySessionStore())
        repeat(3) { server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AFTER_REQUEST)) }
        failure(NoConnectionException::class.java) { api.config() }
    }

    @Test
    fun `removing a device names its token`() = runBlocking {
        val (api, _) = client(signedInAs(buyer))
        server.enqueue(noContent())
        api.removeDevice(DeviceToken("push-token-1"))
        val request = server.takeRequest()
        assertEquals("DELETE /api/v1/me/devices", "${request.method} ${request.path}")
        assertEquals("""{"token":"push-token-1","platform":"android"}""", request.body.readUtf8())
    }

    @Test
    fun `an empty success is accepted`() = runBlocking {
        val (api, _) = client(signedInAs(buyer))
        server.enqueue(noContent())
        api.setCartItem("v", QtyRequest(0))
        assertEquals("""{"qty":0}""", server.takeRequest().body.readUtf8())
    }
}
