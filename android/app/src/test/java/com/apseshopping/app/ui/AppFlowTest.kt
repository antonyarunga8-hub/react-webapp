package com.apseshopping.app.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ActivityScenario
import com.apseshopping.app.ApseApplication
import com.apseshopping.app.AppContainer
import com.apseshopping.app.BuildConfig
import com.apseshopping.app.MainActivity
import com.apseshopping.app.MemorySessionStore
import com.apseshopping.app.Routes
import com.apseshopping.app.allRequests
import com.apseshopping.app.buyer
import com.apseshopping.app.context
import com.apseshopping.app.data.session.SessionStore
import com.apseshopping.app.fixtureResponse
import com.apseshopping.app.json
import com.apseshopping.app.lostAnswer
import com.apseshopping.app.signedInAs
import com.apseshopping.app.testContainer
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** Drives the real activity, navigation, view models, repositories and network code against captured responses. */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "en-rIN-w411dp-h891dp-xhdpi")
class AppFlowTest {
    @get:Rule
    val compose = createEmptyComposeRule()
    private val server = MockWebServer()
    private lateinit var routes: Routes
    private lateinit var container: AppContainer
    private var activity: ActivityScenario<MainActivity>? = null

    @After
    fun stop() {
        activity?.close()
        server.shutdown()
    }

    private fun start(store: SessionStore = MemorySessionStore(), link: String? = null) {
        routes = shopRoutes("me_buyer")
        server.dispatcher = routes
        container = testContainer(server.url("/api/v1/").toString(), store)
        (context as ApseApplication).useContainer(container)
        launch(link)
    }

    private fun launch(link: String? = null) {
        val intent = Intent(context, MainActivity::class.java)
        if (link != null) intent.setAction(Intent.ACTION_VIEW).setData(Uri.parse(link))
        activity = ActivityScenario.launch(intent)
    }

    private fun waitFor(text: String) = compose.waitUntil(10_000) { compose.onAllNodesWithText(text, substring = true).fetchSemanticsNodes().isNotEmpty() }
    private fun button(text: String): SemanticsNodeInteraction = compose.onNode(hasText(text) and hasClickAction())
    private fun tab(name: String) = compose.onNode(hasText(name) and isSelectable()).performClick()
    private fun type(label: String, text: String) {
        compose.onNode(hasText(label) and hasSetTextAction()).performScrollTo().performTextInput(text)
    }

    private fun signIn() {
        waitFor("Forgot your password?")
        type("Email", "buyer@fixtures.test")
        type("Password", "a password")
        button("Sign in").performScrollTo().performClick()
    }

    @Test
    fun `a guest can open a product, put it in the cart and is told what stops the order`() {
        start()
        waitFor("Featured")
        compose.onAllNodes(hasText("Bluetooth Earphones", substring = true) and hasClickAction()).onFirst().performScrollTo().performClick()
        waitFor("Sample listing. Not a real product.")
        button("Add to cart").performClick()
        waitFor("View cart (1)")
        button("View cart (1)").performClick()
        waitFor("Only 40 of Android Smartphone")
        button("Sign in to check out").performScrollTo().assertIsNotEnabled()
        assertTrue(server.allRequests().none { it.getHeader("Authorization") != null })
    }

    @Test
    fun `checkout retries a lost answer with the same key and then shows the order`() {
        start(signedInAs(buyer))
        routes.set("GET /orders/$COD_ORDER") { fixtureResponse("order_delivered") }
        routes.set("POST /checkout") { lostAnswer() }
        waitFor("Featured")
        tab("Cart")
        waitFor("Check out")
        button("Check out").performScrollTo().performClick()
        waitFor("Delivery address")
        type("House number and street", "1 Test Road")
        type("City or town", "Hubli")
        type("Postal code", "580020")
        button("Place order for ₹2,548").performScrollTo().performClick()
        waitFor("We did not get an answer")
        routes.set("POST /checkout") { fixtureResponse("checkout_cod") }
        button("Try again").performScrollTo().performClick()
        waitFor("Thank you. Your order is placed.")
        val keys = server.allRequests().filter { it.path == "/api/v1/checkout" }.map { it.getHeader("Idempotency-Key") }
        assertTrue("retried", keys.size >= 2)
        assertEquals("one key", 1, keys.toSet().size)
    }

    @Test
    fun `sign-in asks for a code when the account needs one`() {
        start()
        routes.set("POST /auth/login") { request ->
            if ("\"otp\":\"123456\"" in request.body.readUtf8()) json("""{"user":{},"token":"t1"}""")
            else json("""{"error":{"code":"otp_required","message":"Enter the code from your authenticator app."}}""", 401)
        }
        waitFor("Featured")
        tab("Orders")
        waitFor("Sign in")
        button("Sign in").performClick()
        signIn()
        waitFor("6-digit code")
        type("6-digit code", "123456")
        button("Sign in").performScrollTo().performClick()
        waitFor("ORD-2612-000001")
        assertTrue(container.session.signedIn)
    }

    @Test
    fun `an ended session goes to sign-in and says why`() {
        val store = signedInAs(buyer)
        start(store)
        waitFor("Featured")
        routes.set("GET /orders") { fixtureResponse("error_unauthenticated", 401) }
        tab("Orders")
        waitFor("Your session has ended.")
        assertNull(store.saved)
    }

    @Test
    fun `without a connection the saved catalogue is shown with a notice and buying is off`() {
        start()
        waitFor("Featured")
        compose.onAllNodes(hasText("Bluetooth Earphones", substring = true) and hasClickAction()).onFirst().performScrollTo().performClick()
        waitFor("Add to cart")
        button("Add to cart").assertIsEnabled()
        activity!!.close()

        routes.offline = true
        val connectivity = context.getSystemService(android.net.ConnectivityManager::class.java)
        shadowOf(connectivity).setDefaultNetworkActive(false)
        shadowOf(connectivity).setActiveNetworkInfo(null)
        launch("apse://product-info/$EARPHONES")
        waitFor("offline")
        waitFor("Specifications")
        button("Add to cart").assertIsNotEnabled()
    }

    @Test
    fun `coming back from the payment page is not proof of payment`() {
        start(signedInAs(buyer), "https://${BuildConfig.APP_LINK_HOST}/payment/return/$PAYMENT?app=1")
        waitFor("Waiting for your payment")
        assertFalse(compose.onAllNodesWithText("Payment received").fetchSemanticsNodes().isNotEmpty())
        routes.set("GET /payments/$PAYMENT") { fixtureResponse("payment_succeeded") }
        waitFor("Payment received")
        compose.onNodeWithText("₹2,548 paid.").assertIsDisplayed()
    }

    @Test
    fun `the seller area is only offered to people who sell`() {
        start(signedInAs(buyer))
        waitFor("Featured")
        tab("Account")
        waitFor("buyer@fixtures.test")
        assertTrue(compose.onAllNodesWithText("Orders to fulfil").fetchSemanticsNodes().isEmpty())
        routes.set("GET /me") { fixtureResponse("me_seller") }
        tab("Home")
        tab("Account")
        waitFor("Orders to fulfil")
    }
}
