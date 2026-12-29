package com.apseshopping.app.ui.nav

import androidx.lifecycle.Lifecycle
import androidx.navigation.NavController
import androidx.navigation.NavGraph.Companion.findStartDestination
import com.apseshopping.app.core.DeepLink
import kotlinx.serialization.Serializable

/** Every screen. Routes carry ids only; screens load their own data. */
sealed interface Route {
    @Serializable data object Home : Route
    @Serializable data object Categories : Route
    @Serializable data object Cart : Route
    @Serializable data object Orders : Route
    @Serializable data object Account : Route

    @Serializable data class Products(val category: String? = null, val title: String? = null, val query: String = "", val sort: String? = null) : Route
    @Serializable data object Search : Route
    @Serializable data class ProductDetail(val key: String) : Route
    @Serializable data object Wishlist : Route

    @Serializable data class SignIn(val expired: Boolean = false) : Route
    @Serializable data object Register : Route
    @Serializable data class ForgotPassword(val email: String = "") : Route

    @Serializable data object Checkout : Route
    @Serializable data class PaymentStatus(val paymentId: String, val redirectUrl: String? = null) : Route
    @Serializable data class OrderDetail(val id: String, val note: String? = null) : Route
    @Serializable data class RequestReturn(val orderId: String, val itemId: String) : Route
    @Serializable data class WriteReview(val productId: String, val productName: String) : Route

    @Serializable data object Services : Route
    @Serializable data class ServiceDetail(val slug: String) : Route
    @Serializable data object Bookings : Route
    @Serializable data class BookingDetail(val id: String) : Route

    @Serializable data object Rfqs : Route
    @Serializable data object NewRfq : Route
    @Serializable data class RfqDetail(val id: String) : Route
    @Serializable data object Wholesale : Route

    @Serializable data object Tickets : Route
    @Serializable data class NewTicket(val orderId: String? = null, val orderNumber: String? = null) : Route
    @Serializable data class TicketDetail(val id: String) : Route

    @Serializable data object Notifications : Route
    @Serializable data object NotificationSettings : Route
    @Serializable data object Profile : Route
    @Serializable data object Addresses : Route
    @Serializable data object Security : Route
    @Serializable data object Invoices : Route
    @Serializable data object Privacy : Route

    @Serializable data object SellerOrders : Route
    @Serializable data class SellerOrder(val id: String) : Route
}

fun DeepLink.route(): Route = when (this) {
    is DeepLink.Product -> Route.ProductDetail(id)
    is DeepLink.Category -> Route.Products(category = slug)
    is DeepLink.Orders -> orderId?.let { Route.OrderDetail(it) } ?: Route.Orders
    is DeepLink.PaymentReturn -> Route.PaymentStatus(paymentId)
    is DeepLink.Rfq -> Route.RfqDetail(id)
    is DeepLink.Ticket -> Route.TicketDetail(id)
    DeepLink.Bookings -> Route.Bookings
}

class Navigator(private val controller: NavController) {
    /** Opens a screen from a tap. A second tap during the transition is ignored. */
    fun go(route: Route) {
        if (controller.currentBackStackEntry?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED) == true) open(route)
    }

    /** Opens a screen for something other than a tap, such as a link or an ended session. */
    fun open(route: Route) = controller.navigate(route) {
        // Returning from the payment page must land on the waiting screen, not stack a second one.
        launchSingleTop = route is Route.PaymentStatus || route is Route.SignIn
    }

    fun back() {
        if (!controller.popBackStack()) home()
    }

    /** Opens a bottom-bar tab, keeping each tab's own history. */
    fun tab(route: Route) = controller.navigate(route) {
        popUpTo(controller.graph.findStartDestination().id) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }

    /** Opens [route] in place of the current screen, so Back does not return to a finished step. */
    fun replace(route: Route) {
        controller.popBackStack()
        controller.navigate(route)
    }

    /** Leaves sign-in (and registration above it) and returns to where the person was. */
    fun finishSignIn() {
        if (!controller.popBackStack<Route.SignIn>(inclusive = true)) back()
    }

    fun home() = controller.navigate(Route.Home) {
        popUpTo(controller.graph.findStartDestination().id)
        launchSingleTop = true
    }
}
