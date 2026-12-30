package com.apseshopping.app.ui.nav

import androidx.compose.runtime.Composable
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.toRoute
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
import com.apseshopping.app.ui.vendor.SellerOrderScreen
import com.apseshopping.app.ui.vendor.SellerOrdersScreen

@Composable
fun ApseNavHost(controller: NavHostController) = NavHost(controller, startDestination = Route.Home) {
    composable<Route.Home> { HomeScreen() }
    composable<Route.Categories> { CategoriesScreen() }
    composable<Route.Cart> { CartScreen() }
    composable<Route.Orders> { OrdersScreen() }
    composable<Route.Account> { AccountScreen() }

    composable<Route.Products> { ProductsScreen(it.toRoute()) }
    composable<Route.Search> { SearchScreen() }
    composable<Route.ProductDetail> { ProductScreen(it.toRoute()) }
    composable<Route.Wishlist> { WishlistScreen() }

    composable<Route.SignIn> { SignInScreen(it.toRoute()) }
    composable<Route.Register> { RegisterScreen() }
    composable<Route.ForgotPassword> { ForgotPasswordScreen(it.toRoute()) }

    composable<Route.Checkout> { CheckoutScreen() }
    composable<Route.PaymentStatus> { PaymentScreen(it.toRoute()) }
    composable<Route.OrderDetail> { OrderScreen(it.toRoute()) }
    composable<Route.RequestReturn> { ReturnScreen(it.toRoute()) }
    composable<Route.WriteReview> { ReviewScreen(it.toRoute()) }

    composable<Route.Services> { ServicesScreen() }
    composable<Route.ServiceDetail> { ServiceScreen(it.toRoute()) }
    composable<Route.Bookings> { BookingsScreen() }
    composable<Route.BookingDetail> { BookingScreen(it.toRoute()) }

    composable<Route.Rfqs> { RfqsScreen() }
    composable<Route.NewRfq> { NewRfqScreen() }
    composable<Route.RfqDetail> { RfqScreen(it.toRoute()) }
    composable<Route.Wholesale> { WholesaleScreen() }

    composable<Route.Tickets> { TicketsScreen() }
    composable<Route.NewTicket> { NewTicketScreen(it.toRoute()) }
    composable<Route.TicketDetail> { TicketScreen(it.toRoute()) }

    composable<Route.Notifications> { NotificationsScreen() }
    composable<Route.NotificationSettings> { NotificationSettingsScreen() }
    composable<Route.Profile> { ProfileScreen() }
    composable<Route.Addresses> { AddressesScreen() }
    composable<Route.Security> { SecurityScreen() }
    composable<Route.Invoices> { InvoicesScreen() }
    composable<Route.Privacy> { PrivacyScreen() }

    composable<Route.SellerOrders> { SellerOrdersScreen() }
    composable<Route.SellerOrder> { SellerOrderScreen(it.toRoute()) }
}
