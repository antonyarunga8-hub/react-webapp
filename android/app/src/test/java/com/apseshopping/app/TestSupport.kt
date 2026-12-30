package com.apseshopping.app

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.apseshopping.app.data.api.MeResponse
import com.apseshopping.app.data.api.ApseJson
import com.apseshopping.app.data.api.User
import com.apseshopping.app.data.local.ApseDatabase
import com.apseshopping.app.data.session.SavedSession
import com.apseshopping.app.data.session.SessionStore
import com.apseshopping.app.push.NoPushRegistrar
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okhttp3.mockwebserver.SocketPolicy

/** Responses captured from the real server with its fixture accounts. */
fun fixture(name: String): String =
    checkNotNull(object {}.javaClass.getResource("/fixtures/$name.json")) { "No fixture $name" }.readText()

fun json(body: String, status: Int = 200): MockResponse =
    MockResponse().setResponseCode(status).setHeader("Content-Type", "application/json; charset=utf-8").setBody(body)

fun fixtureResponse(name: String, status: Int = 200) = json(fixture(name), status)

fun noContent(): MockResponse = MockResponse().setResponseCode(204)

/** The server received the request but the connection dropped before any answer. */
fun lostAnswer(): MockResponse = MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AFTER_REQUEST)

val buyer: User = ApseJson.decodeFromString<MeResponse>(fixture("me_buyer")).user!!
val seller: User = ApseJson.decodeFromString<MeResponse>(fixture("me_seller")).user!!

class MemorySessionStore(var saved: SavedSession? = null) : SessionStore {
    override fun read() = saved
    override fun write(session: SavedSession) {
        saved = session
    }
    override fun clear() {
        saved = null
    }
}

fun signedInAs(user: User, token: String = "token-1") = MemorySessionStore(SavedSession(token, user))

/** Answers by "METHOD /path". Anything not listed is a 404, so a test shows what the app really asked for. */
class Routes(vararg routes: Pair<String, (RecordedRequest) -> MockResponse>) : Dispatcher() {
    private val table = routes.toMap().toMutableMap()

    @Volatile
    var offline = false

    fun set(route: String, answer: (RecordedRequest) -> MockResponse) {
        table[route] = answer
    }

    override fun dispatch(request: RecordedRequest): MockResponse {
        if (offline) return lostAnswer()
        val path = request.requestUrl!!.encodedPath.removePrefix("/api/v1")
        return synchronized(table) { table["${request.method} $path"] }?.invoke(request) ?: fixtureResponse("error_not_found", 404)
    }
}

fun MockWebServer.allRequests(): List<RecordedRequest> =
    generateSequence { takeRequest(50, java.util.concurrent.TimeUnit.MILLISECONDS) }.toList()

val context: Context get() = ApplicationProvider.getApplicationContext()

fun memoryDatabase(): ApseDatabase =
    Room.inMemoryDatabaseBuilder(context, ApseDatabase::class.java).allowMainThreadQueries().build()

fun testContainer(apiUrl: String, store: SessionStore = MemorySessionStore(), database: ApseDatabase = memoryDatabase()) =
    AppContainer(context, apiUrl, store, database, NoPushRegistrar)
