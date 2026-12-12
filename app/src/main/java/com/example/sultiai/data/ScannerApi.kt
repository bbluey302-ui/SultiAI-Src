package com.example.sultiai.data

import com.example.sultiai.BuildConfig
import com.example.sultiai.auth.SupabaseClient
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.engine.android.Android
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsChannel
import io.ktor.client.statement.bodyAsText
import io.ktor.utils.io.toByteArray
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import io.ktor.serialization.kotlinx.json.json
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

private const val BASE_URL = BuildConfig.API_BASE_URL.trimEnd('/')

@Serializable
data class ScannerTranslationResult(
    val translation: String = "",
    val sourceLanguage: String = "",
    @SerialName("detectedSourceLanguage") val detectedSourceLanguage: String? = null,
    val targetLanguage: String = "",
    val literalMeaning: String = "",
    val register: String = "",
    val notes: String = "",
    val pronunciation: String? = null,
    val provider: String = "",
    val model: String = "",
)

@Serializable
private data class TranslateRequest(
    val text: String,
    val sourceLanguage: String,
    val targetLanguage: String,
    val includeLearningDetails: Boolean = true,
)

@Serializable
private data class TtsRequest(
    val text: String,
    val agentId: String = "jen",
    val language: String = "english",
)

class ScannerApiException(
    message: String,
    val code: String? = null,
    val retryAfterSeconds: Int = 0,
) : Exception(message)

object ScannerApi {
    private val client = HttpClient(Android) {
        install(ContentNegotiation) {
            json(Json { ignoreUnknownKeys = true; isLenient = true })
        }
    }

    private suspend fun accessToken(): String? {
        return runCatching {
            SupabaseClient.auth.currentSessionOrNull()?.accessToken
        }.getOrNull()
    }

    private suspend fun apiError(response: HttpResponse): ScannerApiException {
        val raw = runCatching { response.bodyAsText() }.getOrDefault("")
        var message = "Request failed (${response.status.value})"
        var code: String? = null
        var retryAfter = 0
        runCatching {
            val obj = Json.parseToJsonElement(raw).jsonObject
            message = obj["error"]?.jsonPrimitive?.content ?: message
            code = obj["code"]?.jsonPrimitive?.content
            retryAfter = obj["retryAfterSeconds"]?.jsonPrimitive?.content?.toIntOrNull() ?: 0
        }
        return ScannerApiException(message, code, retryAfter)
    }

    private fun HttpResponse.isError() = !status.isSuccess()

    suspend fun translate(
        text: String,
        sourceLanguage: String,
        targetLanguage: String,
    ): ScannerTranslationResult {
        val token = accessToken()
        val response = client.post("$BASE_URL/api/single/translate") {
            contentType(ContentType.Application.Json)
            if (token != null) header(HttpHeaders.Authorization, "Bearer $token")
            setBody(
                TranslateRequest(
                    text = text,
                    sourceLanguage = sourceLanguage,
                    targetLanguage = targetLanguage,
                )
            )
        }
        if (response.isError()) throw apiError(response)
        return response.body()
    }

    /** Returns MP3 bytes for the given text, or null when TTS is unavailable. */
    suspend fun synthesizeSpeech(text: String, language: String): ByteArray? {
        val token = accessToken()
        val response = client.post("$BASE_URL/api/single/tts") {
            contentType(ContentType.Application.Json)
            if (token != null) header(HttpHeaders.Authorization, "Bearer $token")
            setBody(TtsRequest(text = text, language = language))
        }
        if (response.isError()) return null
        return runCatching { response.bodyAsChannel().toByteArray() }.getOrNull()
    }
}
