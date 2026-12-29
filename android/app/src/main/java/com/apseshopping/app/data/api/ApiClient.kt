package com.apseshopping.app.data.api

import com.apseshopping.app.core.ApiException
import com.apseshopping.app.core.NoConnectionException
import java.io.IOException
import java.lang.reflect.Type
import java.util.concurrent.TimeUnit
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Response
import okhttp3.ResponseBody
import retrofit2.Converter
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory

val ApseJson = Json {
    ignoreUnknownKeys = true // the server may add fields
    explicitNulls = false
    encodeDefaults = true // so client="android" is sent
    coerceInputValues = true
}

/** What the HTTP layer needs from the session, kept small so tests can supply their own. */
interface TokenSource {
    val token: String?

    /** Called when the server refuses [rejected]. */
    fun onRejected(rejected: String)
}

/** Adds the bearer token, and reports it when the server no longer accepts it. */
class AuthInterceptor(private val api: HttpUrl, private val tokens: TokenSource) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val sameServer = request.url.host == api.host && request.url.port == api.port && request.url.scheme == api.scheme
        val token = tokens.token.takeIf { sameServer && !request.url.encodedPath.endsWith("/auth/login") }
            ?: return chain.proceed(request)
        val response = chain.proceed(request.newBuilder().header("Authorization", "Bearer $token").build())
        if (response.code == 401) tokens.onRejected(token)
        return response
    }
}

/** Turns every failure into [ApiException] (the server answered) or [NoConnectionException] (it did not). */
class ErrorInterceptor : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val response = try {
            chain.proceed(chain.request())
        } catch (e: IOException) {
            throw if (chain.call().isCanceled()) e else NoConnectionException(e)
        }
        if (response.isSuccessful) return response
        val error = response.use {
            runCatching { ApseJson.decodeFromString<ErrorEnvelope>(it.body!!.string()).error }.getOrNull()
        }
        throw ApiException(
            status = response.code,
            code = error?.code ?: "http_${response.code}",
            message = error?.message ?: "Something went wrong on our side. Try again.",
            fields = error?.fields.orEmpty(),
        )
    }

    @Serializable
    private data class ErrorEnvelope(val error: Body) {
        @Serializable
        data class Body(
            val code: String,
            val message: String,
            @SerialName("fields") val fields: Map<String, String> = emptyMap(),
        )
    }
}

/**
 * A success whose body is not what the API sends, such as a Wi-Fi sign-in page, is a failed request and not a crash.
 * It counts as a gateway error, so saved copies are used and a checkout stays "unanswered".
 */
private class SafeConverterFactory(private val json: Converter.Factory) : Converter.Factory() {
    override fun requestBodyConverter(type: Type, parameters: Array<Annotation>, methods: Array<Annotation>, retrofit: Retrofit) =
        json.requestBodyConverter(type, parameters, methods, retrofit)

    override fun responseBodyConverter(type: Type, annotations: Array<Annotation>, retrofit: Retrofit): Converter<ResponseBody, *>? {
        val converter = json.responseBodyConverter(type, annotations, retrofit) ?: return null
        return Converter<ResponseBody, Any?> { body ->
            try {
                converter.convert(body)
            } catch (e: SerializationException) {
                throw ApiException(502, "unreadable_answer", "We could not read the answer from ApseShopping. Try again.").apply { initCause(e) }
            }
        }
    }
}

object ApiClient {
    fun okHttp(baseUrl: String, tokens: TokenSource, userAgent: String): OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .addInterceptor(ErrorInterceptor())
        .addInterceptor { it.proceed(it.request().newBuilder().header("User-Agent", userAgent).build()) }
        .addInterceptor(AuthInterceptor(baseUrl.toHttpUrl(), tokens))
        .build()

    fun create(baseUrl: String, client: OkHttpClient): ApseApi = Retrofit.Builder()
        .baseUrl(baseUrl)
        .client(client)
        .addConverterFactory(SafeConverterFactory(ApseJson.asConverterFactory("application/json".toMediaType())))
        .build()
        .create(ApseApi::class.java)
}
