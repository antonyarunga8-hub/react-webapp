package com.apseshopping.app.core

import java.io.IOException

/** An error the server explained. [message] is written for the customer and is safe to show. */
class ApiException(
    val status: Int,
    val code: String,
    override val message: String,
    val fields: Map<String, String> = emptyMap(),
) : IOException(message)

/** The request never got an answer, so its outcome is unknown. */
class NoConnectionException(cause: IOException? = null) :
    IOException("No connection. Check your internet and try again.", cause)

val Throwable.userMessage: String
    get() = when (this) {
        is ApiException -> message
        is NoConnectionException -> message.orEmpty()
        is IOException -> "We could not reach ApseShopping. Check your internet and try again."
        else -> "Something went wrong. Try again."
    }

/** True when the server never answered, as opposed to refusing the request. */
val Throwable.isConnectionProblem: Boolean get() = this is IOException && this !is ApiException
