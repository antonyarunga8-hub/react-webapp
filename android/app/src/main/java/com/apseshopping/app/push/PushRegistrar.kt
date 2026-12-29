package com.apseshopping.app.push

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.apseshopping.app.ApseApplication
import com.apseshopping.app.core.ApiException
import com.apseshopping.app.data.api.DeviceToken
import java.io.IOException
import java.util.concurrent.TimeUnit

enum class PushStatus { NOT_CONFIGURED, READY }

/** Connects this device to push notifications for the signed-in person. */
interface PushRegistrar {
    val status: PushStatus
    fun onSignedIn()

    /** Must stop messages for this person from reaching this device. */
    suspend fun onSigningOut()
}

/** Used when the app was built without google-services.json. In-app notifications still work. */
object NoPushRegistrar : PushRegistrar {
    override val status = PushStatus.NOT_CONFIGURED
    override fun onSignedIn() = Unit
    override suspend fun onSigningOut() = Unit
}

/** Sends a push token to the server, waiting for a network and retrying, because a lost token means silent failure. */
class PushTokenWorker(context: Context, parameters: WorkerParameters) : CoroutineWorker(context, parameters) {
    override suspend fun doWork(): Result {
        val container = (applicationContext as ApseApplication).container
        val token = inputData.getString(TOKEN) ?: return Result.failure()
        if (!container.session.signedIn) return Result.success()
        return try {
            container.api.registerDevice(DeviceToken(token))
            Result.success()
        } catch (e: ApiException) {
            if (e.status >= 500 || e.status == 429) Result.retry() else Result.failure()
        } catch (_: IOException) {
            Result.retry()
        }
    }

    companion object {
        private const val TOKEN = "token"
        private const val NAME = "register-push-token"

        fun enqueue(context: Context, token: String) {
            val request = OneTimeWorkRequestBuilder<PushTokenWorker>()
                .setInputData(workDataOf(TOKEN to token))
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(NAME, ExistingWorkPolicy.REPLACE, request)
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(NAME)
        }
    }
}
