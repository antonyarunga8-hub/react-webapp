package com.apseshopping.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.apseshopping.app.core.DeepLink
import com.apseshopping.app.core.DeepLinks
import com.apseshopping.app.ui.ApseApp
import com.apseshopping.app.ui.theme.ApseTheme
import kotlinx.coroutines.flow.MutableStateFlow

class MainActivity : ComponentActivity() {
    private val pendingLink = MutableStateFlow<DeepLink?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) receive(intent)
        val container = (application as ApseApplication).container
        setContent {
            ApseTheme {
                ApseApp(container, pendingLink, onLinkOpened = { pendingLink.value = null })
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        receive(intent)
    }

    private fun receive(intent: Intent?) {
        // A push message shown by Android itself opens the app with its "link" as an extra.
        val link = if (intent?.action == Intent.ACTION_VIEW) intent.dataString else intent?.getStringExtra("link")
        DeepLinks.parse(link, BuildConfig.APP_LINK_HOST)?.let { pendingLink.value = it }
    }
}
