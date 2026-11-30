package com.gametrade.model

import io.ktor.http.HttpStatusCode
import kotlinx.serialization.Serializable

class ApiException(
    val status: HttpStatusCode,
    override val message: String,
) : RuntimeException(message)

@Serializable
data class ErrorResponse(
    val error: String,
)

@Serializable
data class HealthResponse(
    val status: String,
)

@Serializable
data class OkResponse(
    val ok: Boolean,
)
