package com.apseshopping.app.ui

import com.apseshopping.app.core.userMessage
import com.apseshopping.app.data.local.Loaded
import java.time.Instant
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** What a screen knows about data it asked for. [Ready.savedAt] is set when the data is an earlier, offline copy. */
sealed interface Load<out T> {
    data object Loading : Load<Nothing>
    data class Failed(val message: String) : Load<Nothing>
    data class Ready<T>(val value: T, val savedAt: Instant? = null, val refreshing: Boolean = false) : Load<T>
}

val <T> Load<T>.valueOrNull: T? get() = (this as? Load.Ready)?.value

/** Loads one thing and keeps showing the last good copy while it refreshes. */
class Loader<T>(private val scope: CoroutineScope, private val fetch: suspend () -> Loaded<T>) {
    private val _state = MutableStateFlow<Load<T>>(Load.Loading)
    val state: StateFlow<Load<T>> = _state.asStateFlow()
    private var job: Job? = null

    fun refresh() {
        job?.cancel()
        job = scope.launch {
            _state.update { if (it is Load.Ready) it.copy(refreshing = true) else Load.Loading }
            try {
                val loaded = fetch()
                _state.value = Load.Ready(loaded.value, loaded.savedAt)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.value = Load.Failed(e.userMessage)
            }
        }
    }

    fun set(value: T) {
        job?.cancel()
        _state.value = Load.Ready(value)
    }
}

data class PageState<T>(
    val items: List<T> = emptyList(),
    val total: Int? = null,
    val loading: Boolean = true,
    val error: String? = null,
    val finished: Boolean = false,
    val savedAt: Instant? = null,
)

data class Page<T>(val items: List<T>, val total: Int?)

/** Loads a list a page at a time. [refresh] starts again, for example when a filter changes. */
class Pager<T>(
    private val scope: CoroutineScope,
    private val pageSize: Int,
    private val id: (T) -> Any,
    private val fetch: suspend (offset: Int) -> Loaded<Page<T>>,
) {
    private val _state = MutableStateFlow(PageState<T>())
    val state: StateFlow<PageState<T>> = _state.asStateFlow()
    private var job: Job? = null

    fun refresh() {
        job?.cancel()
        _state.value = PageState()
        load(0)
    }

    /** For coming back to a list: updates the first page in place, so the scroll position is kept. */
    fun revisit() {
        if (_state.value.items.isEmpty()) return refresh()
        if (_state.value.loading) return
        job = scope.launch {
            try {
                val page = fetch(0)
                _state.update { it.copy(items = (page.value.items + it.items).distinctBy(id), total = page.value.total, savedAt = page.savedAt) }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // The list on screen is still good.
            }
        }
    }

    fun more() {
        val now = _state.value
        if (now.loading || now.finished) return
        job?.cancel()
        _state.update { it.copy(loading = true, error = null) }
        load(now.items.size)
    }

    private fun load(offset: Int) {
        job = scope.launch {
            try {
                val page = fetch(offset)
                _state.update {
                    PageState(
                        // An item can move between pages while someone scrolls.
                        items = (it.items + page.value.items).distinctBy(id),
                        total = page.value.total ?: it.total,
                        loading = false,
                        finished = page.value.items.size < pageSize,
                        savedAt = page.savedAt ?: it.savedAt,
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = e.userMessage) }
            }
        }
    }
}

/**
 * Runs one user action at a time, so a double tap cannot send two requests.
 * Failures become a message. A value returned from the action is delivered once through [results].
 */
class Actions(private val scope: CoroutineScope) {
    private val _busy = MutableStateFlow(false)
    val busy: StateFlow<Boolean> = _busy.asStateFlow()

    private val _messages = Channel<String>(Channel.BUFFERED)
    val messages: Flow<String> = _messages.receiveAsFlow()

    private val _results = Channel<Any>(Channel.BUFFERED)
    val results: Flow<Any> = _results.receiveAsFlow()

    fun say(message: String) {
        _messages.trySend(message)
    }

    fun run(onError: (Exception) -> Boolean = { false }, block: suspend () -> Any?) {
        if (!_busy.compareAndSet(expect = false, update = true)) return
        scope.launch {
            try {
                val result = block()
                if (result != null && result != Unit) _results.send(result)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (!onError(e)) say(e.userMessage)
            } finally {
                _busy.value = false
            }
        }
    }
}
