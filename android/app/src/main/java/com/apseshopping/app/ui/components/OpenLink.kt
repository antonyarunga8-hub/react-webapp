package com.apseshopping.app.ui.components

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.net.toUri
import com.apseshopping.app.BuildConfig

/**
 * Opens a page in the browser (a Custom Tab where there is one). Payment pages open here because the payment
 * provider hosts them. Only web addresses are accepted, and plain http only in debug builds.
 * Returns false when nothing could open it.
 */
fun Context.openWebPage(url: String?): Boolean {
    val uri = url?.toUri() ?: return false
    val scheme = uri.scheme?.lowercase()
    if (scheme != "https" && !(BuildConfig.DEBUG && scheme == "http")) return false
    return try {
        CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(this, uri)
        true
    } catch (_: ActivityNotFoundException) {
        runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }.isSuccess
    }
}
