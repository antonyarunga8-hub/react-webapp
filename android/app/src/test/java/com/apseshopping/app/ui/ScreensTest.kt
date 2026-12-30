package com.apseshopping.app.ui

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onRoot
import androidx.navigation.compose.rememberNavController
import com.apseshopping.app.AppContainer
import com.apseshopping.app.buyer
import com.apseshopping.app.core.MoneyFormatter
import com.apseshopping.app.seller
import com.apseshopping.app.signedInAs
import com.apseshopping.app.testContainer
import com.apseshopping.app.ui.account.AccountScreen
import com.apseshopping.app.ui.account.AddressesScreen
import com.apseshopping.app.ui.account.InvoicesScreen
import com.apseshopping.app.ui.account.NotificationSettingsScreen
import com.apseshopping.app.ui.account.NotificationsScreen
import com.apseshopping.app.ui.account.PrivacyScreen
import com.apseshopping.app.ui.account.ProfileScreen
import com.apseshopping.app.ui.account.SecurityScreen
import com.apseshopping.app.ui.account.WholesaleScreen
import com.apseshopping.app.ui.auth.ForgotPasswordScreen
import com.apseshopping.app.ui.auth.RegisterScreen
import com.apseshopping.app.ui.auth.SignInScreen
import com.apseshopping.app.ui.cart.CartScreen
import com.apseshopping.app.ui.catalogue.CategoriesScreen
import com.apseshopping.app.ui.catalogue.ProductScreen
import com.apseshopping.app.ui.catalogue.ProductsScreen
import com.apseshopping.app.ui.catalogue.SearchScreen
import com.apseshopping.app.ui.catalogue.WishlistScreen
import com.apseshopping.app.ui.checkout.CheckoutScreen
import com.apseshopping.app.ui.checkout.PaymentScreen
import com.apseshopping.app.ui.home.HomeScreen
import com.apseshopping.app.ui.nav.Navigator
import com.apseshopping.app.ui.nav.Route
import com.apseshopping.app.ui.orders.OrderScreen
import com.apseshopping.app.ui.orders.OrdersScreen
import com.apseshopping.app.ui.orders.ReturnScreen
import com.apseshopping.app.ui.orders.ReviewScreen
import com.apseshopping.app.ui.rfq.NewRfqScreen
import com.apseshopping.app.ui.rfq.RfqScreen
import com.apseshopping.app.ui.rfq.RfqsScreen
import com.apseshopping.app.ui.services.BookingScreen
import com.apseshopping.app.ui.services.BookingsScreen
import com.apseshopping.app.ui.services.ServiceScreen
import com.apseshopping.app.ui.services.ServicesScreen
import com.apseshopping.app.ui.support.NewTicketScreen
import com.apseshopping.app.ui.support.TicketScreen
import com.apseshopping.app.ui.support.TicketsScreen
import com.apseshopping.app.ui.theme.ApseTheme
import com.apseshopping.app.ui.vendor.SellerOrderScreen
import com.apseshopping.app.ui.vendor.SellerOrdersScreen
import java.io.File
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private class Screen(val name: String, val shows: String, val content: @Composable () -> Unit)

private val BUYER_SCREENS = listOf(
    Screen("home", "Featured") { HomeScreen() },
    Screen("categories", "Agriculture") { CategoriesScreen() },
    Screen("products", "₹2,499") { ProductsScreen(Route.Products(title = "All products")) },
    Screen("search", "Search products") { SearchScreen() },
    Screen("product", "Specifications") { ProductScreen(Route.ProductDetail(EARPHONES)) },
    Screen("wishlist", "₹14,999") { WishlistScreen() },
    Screen("cart", "Check out") { CartScreen() },
    Screen("checkout", "Place order for ₹2,548") { CheckoutScreen() },
    Screen("payment", "Waiting for your payment") { PaymentScreen(Route.PaymentStatus(PAYMENT)) },
    Screen("orders", "ORD-2612-000001") { OrdersScreen() },
    Screen("order", "Returns and refunds") { OrderScreen(Route.OrderDetail(COD_ORDER)) },
    Screen("return", "What is wrong?") { ReturnScreen(Route.RequestReturn(COD_ORDER, "5378b7b4-d618-4a71-adb3-d70e13068b5e")) },
    Screen("review", "Earphones") { ReviewScreen(Route.WriteReview("p", "Earphones")) },
    Screen("services", "Fixture camera cleaning") { ServicesScreen() },
    Screen("service", "Book a time") { ServiceScreen(Route.ServiceDetail("fixture-camera-cleaning")) },
    Screen("bookings", "Fixture camera cleaning") { BookingsScreen() },
    Screen("booking", "BKG-2612-000001") { BookingScreen(Route.BookingDetail(BOOKING)) },
    Screen("rfqs", "Test request") { RfqsScreen() },
    Screen("rfq", "Accept offer") { RfqScreen(Route.RfqDetail(RFQ)) },
    Screen("rfq-new", "What do you need?") { NewRfqScreen() },
    Screen("tickets", "Test ticket") { TicketsScreen() },
    Screen("ticket", "Fixture ticket body") { TicketScreen(Route.TicketDetail(TICKET)) },
    Screen("ticket-new", "About order ORD-1") { NewTicketScreen(Route.NewTicket("o", "ORD-1")) },
    Screen("account", "buyer@fixtures.test") { AccountScreen() },
    Screen("notifications", "Order ORD-2612-000002 confirmed") { NotificationsScreen() },
    Screen("notification-settings", "Offers and news") { NotificationSettingsScreen() },
    Screen("profile", "Full name") { ProfileScreen() },
    Screen("addresses", "You have no saved addresses.") { AddressesScreen() },
    Screen("security", "Signed-in devices") { SecurityScreen() },
    Screen("invoices", "INV-2612-000001") { InvoicesScreen() },
    Screen("privacy", "Delete your account") { PrivacyScreen() },
    Screen("wholesale", "Show wholesale prices") { WholesaleScreen() },
    Screen("sign-in", "Forgot your password?") { SignInScreen(Route.SignIn()) },
    Screen("register", "Create account") { RegisterScreen() },
    Screen("forgot", "Send link") { ForgotPasswordScreen(Route.ForgotPassword()) },
)

private val SELLER_SCREENS = listOf(
    Screen("seller-orders", "ORD-2612-000001-V01") { SellerOrdersScreen() },
    Screen("seller-order", "You receive") { SellerOrderScreen(Route.SellerOrder(SELLER_ORDER)) },
)

/** Draws every screen from captured data, and checks that each control is large enough and has a name. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "en-rIN-w411dp-h891dp-xhdpi")
class ScreensTest {
    @get:Rule
    val compose = createComposeRule()
    private val server = MockWebServer()

    @After
    fun stop() = server.shutdown()

    private fun container(me: String): AppContainer {
        server.dispatcher = shopRoutes(me)
        return testContainer(server.url("/api/v1/").toString(), signedInAs(if (me == "me_seller") seller else buyer))
    }

    @Test
    fun `every screen shows its data and is accessible`() = walk("light", container("me_buyer"), BUYER_SCREENS)

    @Test
    @Config(qualifiers = "+night")
    fun `every screen draws in the dark theme`() = walk("dark", container("me_buyer"), BUYER_SCREENS)

    @Test
    fun `every screen still works with very large text`() {
        org.robolectric.RuntimeEnvironment.setFontScale(2f)
        walk("large", container("me_buyer"), BUYER_SCREENS)
    }

    @Test
    fun `seller screens show their data and are accessible`() = walk("seller", container("me_seller"), SELLER_SCREENS)

    private fun walk(variant: String, container: AppContainer, screens: List<Screen>) {
        var current by mutableStateOf(screens.first())
        compose.setContent {
            ApseTheme {
                CompositionLocalProvider(
                    LocalContainer provides container,
                    LocalNavigator provides Navigator(rememberNavController()),
                    LocalMoney provides MoneyFormatter("INR", "en-IN"),
                ) {
                    Surface(color = MaterialTheme.colorScheme.background) { key(current.name) { current.content() } }
                }
            }
        }
        val problems = mutableListOf<String>()
        for (screen in screens) {
            current = screen
            val shown = runCatching {
                compose.waitUntil(10_000) { compose.onAllNodesWithText(screen.shows, substring = true).fetchSemanticsNodes().isNotEmpty() }
            }.isSuccess
            compose.waitForIdle()
            if (!shown) problems += "${screen.name}: does not show \"${screen.shows}\""
            problems += compose.onAllNodes(hasClickAction()).fetchSemanticsNodes().mapNotNull { it.problem() }.map { "${screen.name}: $it" }
            save(variant, screen.name)
        }
        assertTrue(problems.joinToString("\n", "\n"), problems.isEmpty())
    }

    /** A control needs a spoken name and a touch area of 48dp. Ones scrolled partly out of view are measured by their full size. */
    private fun SemanticsNode.problem(): String? {
        val name = (config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() + config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text })
            .joinToString().ifBlank { null }
        val editable = config.contains(SemanticsActions.SetText)
        if (name == null && !editable) return "a control at $boundsInRoot has no name"
        val minimum = with(layoutInfo.density) { 48f * density - 1 }
        val touch = touchBoundsInRoot
        val onScreen = boundsInRoot.width >= size.width && boundsInRoot.height >= size.height
        if (onScreen && (touch.width < minimum || touch.height < minimum)) return "\"$name\" is only ${touch.width / layoutInfo.density.density} × ${touch.height / layoutInfo.density.density} dp"
        return null
    }

    /** Pictures for a person to look at, written only with -PscreenshotDir=... */
    private fun save(variant: String, name: String) {
        val dir = System.getProperty("screenshot.dir") ?: return
        val file = File(dir, "$variant-$name.png").apply { parentFile!!.mkdirs() }
        val view = (compose.onRoot().fetchSemanticsNode().root as ViewRootForTest).view
        val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        compose.runOnUiThread { view.draw(Canvas(bitmap)) }
        file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 90, it) }
    }
}
