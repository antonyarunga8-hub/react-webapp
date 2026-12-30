package com.apseshopping.app

import android.content.Context
import android.os.Build
import androidx.room.Room
import com.apseshopping.app.core.ConnectivityMonitor
import com.apseshopping.app.data.api.ApiClient
import com.apseshopping.app.data.api.ApseApi
import com.apseshopping.app.data.local.ApseDatabase
import com.apseshopping.app.data.local.ResponseCache
import com.apseshopping.app.data.repo.AccountRepository
import com.apseshopping.app.data.repo.AuthRepository
import com.apseshopping.app.data.repo.CartRepository
import com.apseshopping.app.data.repo.CatalogueRepository
import com.apseshopping.app.data.repo.OrderRepository
import com.apseshopping.app.data.repo.ShoppingMode
import com.apseshopping.app.data.repo.TradeRepository
import com.apseshopping.app.data.repo.WishlistRepository
import com.apseshopping.app.data.session.EncryptedSessionStore
import com.apseshopping.app.data.session.SessionManager
import com.apseshopping.app.data.session.SessionStore
import com.apseshopping.app.domain.CheckoutAttempts
import com.apseshopping.app.domain.PaymentPoller
import com.apseshopping.app.push.PushRegistrar
import com.apseshopping.app.push.createPushRegistrar
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient

/** Builds the app's long-lived objects once. Tests pass their own address, store and database. */
class AppContainer(
    context: Context,
    val apiUrl: String = BuildConfig.API_URL,
    store: SessionStore = EncryptedSessionStore(context),
    database: ApseDatabase = Room.databaseBuilder(context, ApseDatabase::class.java, "apse.db").build(),
    val push: PushRegistrar = createPushRegistrar(context),
    val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default),
) {
    private val prefs = context.getSharedPreferences("app", Context.MODE_PRIVATE)
    private val userAgent = "ApseShopping-Android/${BuildConfig.VERSION_NAME} (Android ${Build.VERSION.RELEASE}; ${asciiModel()})"

    val session = SessionManager(store)
    private val http: OkHttpClient = ApiClient.okHttp(apiUrl, session, userAgent)
    val api: ApseApi = ApiClient.create(apiUrl, http)
    val connectivity = ConnectivityMonitor(context, scope)
    private val cache = ResponseCache(database.cache(), currentUserId = { session.userId })
    private val attempts = CheckoutAttempts(prefs)

    val mode = ShoppingMode(prefs, session, scope)
    val catalogue = CatalogueRepository(api, cache, mode, session)
    val cart = CartRepository(api, database.guestCart(), session, mode, scope)
    val wishlist = WishlistRepository(api, cache, catalogue)
    val orders = OrderRepository(api, cache, cart, attempts)
    val account = AccountRepository(api, cache)
    val trade = TradeRepository(api, cache)
    val auth = AuthRepository(api, session, cart, wishlist, push)
    val payments = PaymentPoller(orders::payment)

    init {
        session.onEnded = {
            cart.reset()
            wishlist.reset()
            account.reset()
            attempts.finished()
            mode.setWholesale(false)
            scope.launch { cache.clearPersonal() }
        }
        scope.launch {
            cache.prune()
            if (!session.signedIn) cache.clearPersonal() // finishes a clean-up that was cut short
        }
    }

    /** Pictures come as full addresses or as paths on the server that answers the API. */
    fun imageUrl(path: String?): String? = path?.takeIf { it.isNotBlank() }?.let { apiUrl.toHttpUrl().resolve(it)?.toString() }

    private fun asciiModel() = Build.MODEL.orEmpty().filter { it in ' '..'~' }
}
