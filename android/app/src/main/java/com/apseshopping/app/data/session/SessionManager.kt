package com.apseshopping.app.data.session

import com.apseshopping.app.data.api.TokenSource
import com.apseshopping.app.data.api.User
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow

/** Who is signed in. The single owner of the bearer token. */
class SessionManager(private val store: SessionStore) : TokenSource {
    @Volatile
    private var saved: SavedSession? = store.read()

    @Volatile
    private var candidate: String? = null

    private val _user = MutableStateFlow(saved?.user)
    val user: StateFlow<User?> = _user.asStateFlow()

    private val _expired = MutableSharedFlow<Unit>(extraBufferCapacity = 1, onBufferOverflow = BufferOverflow.DROP_OLDEST)

    /** Emits when the server ended the session, so the interface can go to sign-in. */
    val expired: SharedFlow<Unit> = _expired.asSharedFlow()

    /** Runs after any sign-out, chosen or forced. */
    var onEnded: () -> Unit = {}

    override val token: String? get() = candidate ?: saved?.token
    val userId: String? get() = saved?.user?.id
    val signedIn: Boolean get() = saved != null

    /** Uses a new token to load the profile. The session starts only when both have worked. */
    suspend fun begin(token: String, loadUser: suspend () -> User): User {
        candidate = token
        try {
            val user = loadUser()
            synchronized(this) {
                saved = SavedSession(token, user).also(store::write)
                _user.value = user
            }
            return user
        } finally {
            candidate = null
        }
    }

    /** Stores a fresh profile, unless the session changed while it was being fetched. */
    @Synchronized
    fun update(forToken: String, user: User) {
        val current = saved?.takeIf { it.token == forToken } ?: return
        saved = current.copy(user = user).also(store::write)
        _user.value = user
    }

    @Synchronized
    fun end() {
        if (saved == null) return
        saved = null
        store.clear()
        _user.value = null
        onEnded()
    }

    /** Ignores a refusal of an older token, so a late response cannot end a new session. */
    @Synchronized
    override fun onRejected(rejected: String) {
        if (saved?.token != rejected) return
        end()
        _expired.tryEmit(Unit)
    }
}
