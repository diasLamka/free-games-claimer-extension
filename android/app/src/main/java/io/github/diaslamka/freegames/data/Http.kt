package io.github.diaslamka.freegames.data

import io.github.diaslamka.freegames.sources.Fetcher
import io.github.diaslamka.freegames.sources.HttpResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import okhttp3.Call
import okhttp3.Callback
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/**
 * Le reseau de l'appli. `cookies` rend la session des pages de connexion pour
 * une adresse : elle n'est jointe qu'aux requetes qui la demandent (ce que le
 * compte possede), jamais aux sources de decouverte.
 */
class Http(private val userAgent: () -> String, private val cookies: (String) -> String?) : Fetcher {
    val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .callTimeout(40, TimeUnit.SECONDS)
        .followRedirects(true)
        .build()

    private fun request(url: String, withCookies: Boolean, accept: String): Request {
        val b = Request.Builder().url(url)
            .header("User-Agent", userAgent())
            .header("Accept", accept)
            .header("Accept-Language", "fr-FR,fr;q=0.9,en;q=0.8")
        if (withCookies) cookies(url)?.takeIf { it.isNotBlank() }?.let { b.header("Cookie", it) }
        return b.build()
    }

    override suspend fun get(url: String, withCookies: Boolean, accept: String): HttpResult = withContext(Dispatchers.IO) {
        client.newCall(request(url, withCookies, accept)).result()
    }

    override suspend fun post(url: String, json: String, accept: String): HttpResult = withContext(Dispatchers.IO) {
        val req = Request.Builder().url(url)
            .header("User-Agent", userAgent())
            .header("Accept", accept)
            .post(json.toRequestBody("application/json; charset=utf-8".toMediaType()))
            .build()
        client.newCall(req).result()
    }

    /** Un passage arrete (par le systeme, ou parce que l'annonce n'attend plus) coupe l'appel au lieu d'attendre ses delais. */
    private suspend fun Call.result(): HttpResult = suspendCancellableCoroutine { c ->
        c.invokeOnCancellation { cancel() }
        enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) = c.resumeWithException(e)

            override fun onResponse(call: Call, response: Response) {
                try {
                    c.resume(response.use { r -> HttpResult(r.code, r.body.string(), r.request.url.toString()) })
                } catch (e: Exception) {
                    c.resumeWithException(e)
                }
            }
        })
    }

    /** Une image, sans cookies, bornee a 4 Mo. `timeoutMs` (> 0) borne l'appel ENTIER, en dessous des delais du client. */
    suspend fun bytes(url: String, max: Int = 4 * 1024 * 1024, timeoutMs: Long = 0L): ByteArray? = withContext(Dispatchers.IO) {
        try {
            val call = client.newCall(request(url, false, "image/*"))
            if (timeoutMs > 0) call.timeout().timeout(timeoutMs, TimeUnit.MILLISECONDS)
            call.execute().use { r ->
                if (!r.isSuccessful) return@use null
                val len = r.body.contentLength()
                if (len > max) return@use null
                r.body.bytes().takeIf { it.size <= max }
            }
        } catch (_: Exception) {
            null
        }
    }
}
