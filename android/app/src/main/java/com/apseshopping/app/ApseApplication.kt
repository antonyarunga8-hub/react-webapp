package com.apseshopping.app

import android.app.Application
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.request.crossfade

class ApseApplication : Application(), SingletonImageLoader.Factory {
    /** Lazy, so a test can install its own first. */
    val container: AppContainer get() = replaced ?: default
    private val default by lazy { AppContainer(this) }
    private var replaced: AppContainer? = null

    fun useContainer(container: AppContainer) {
        replaced = container
    }

    // Images are fetched without the bearer token: every picture the app shows is public.
    override fun newImageLoader(context: PlatformContext) = ImageLoader.Builder(context).crossfade(true).build()
}
