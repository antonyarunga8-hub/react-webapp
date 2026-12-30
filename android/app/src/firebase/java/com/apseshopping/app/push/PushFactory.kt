package com.apseshopping.app.push

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.apseshopping.app.ApseApplication
import com.apseshopping.app.MainActivity
import com.apseshopping.app.R
import com.apseshopping.app.data.api.DeviceToken
import com.google.android.gms.tasks.Tasks
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

fun createPushRegistrar(context: Context): PushRegistrar = FirebasePushRegistrar(context.applicationContext)

private class FirebasePushRegistrar(private val context: Context) : PushRegistrar {
    override val status = PushStatus.READY

    override fun onSignedIn() {
        FirebaseMessaging.getInstance().token.addOnSuccessListener { PushTokenWorker.enqueue(context, it) }
    }

    /** Tells the server first, then destroys the token, which also stops messages when the server cannot be reached. */
    override suspend fun onSigningOut() {
        PushTokenWorker.cancel(context)
        withContext(Dispatchers.IO) {
            val messaging = FirebaseMessaging.getInstance()
            runCatching {
                val token = Tasks.await(messaging.token, 5, TimeUnit.SECONDS)
                withTimeoutOrNull(5_000) { (context as ApseApplication).container.api.removeDevice(DeviceToken(token)) }
            }
            runCatching { Tasks.await(messaging.deleteToken(), 5, TimeUnit.SECONDS) }
        }
    }
}

class ApseMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        if ((application as ApseApplication).container.session.signedIn) PushTokenWorker.enqueue(this, token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val title = message.notification?.title ?: message.data["title"] ?: return
        val body = message.notification?.body ?: message.data["body"].orEmpty()
        val allowed = Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        if (!allowed) return
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "Orders and account", NotificationManager.IMPORTANCE_DEFAULT))
        // The link is a site path such as /my-orders?order=…; MainActivity ignores anything it does not recognise.
        val open = Intent(this, MainActivity::class.java).setAction(Intent.ACTION_VIEW)
            .setData(message.data["link"]?.takeIf { it.startsWith("/") }?.let { Uri.parse("apse:/$it") })
        val pending = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val notification = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_monochrome)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(pending)
            .setAutoCancel(true)
            .build()
        NotificationManagerCompat.from(this).notify(message.messageId.hashCode(), notification)
    }

    private companion object {
        const val CHANNEL = "orders"
    }
}
