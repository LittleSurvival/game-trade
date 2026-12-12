package com.gametrade

import com.gametrade.config.AppConfig
import com.gametrade.config.DatabaseFactory
import com.gametrade.model.ApiException
import com.gametrade.model.ErrorResponse
import com.gametrade.model.HealthResponse
import com.gametrade.repository.CatalogRepository
import com.gametrade.repository.OrderRepository
import com.gametrade.repository.ProductRepository
import com.gametrade.repository.RatingRepository
import com.gametrade.repository.UserRepository
import com.gametrade.routes.adminRoutes
import com.gametrade.routes.authRoutes
import com.gametrade.routes.catalogRoutes
import com.gametrade.routes.orderRoutes
import com.gametrade.routes.ratingRoutes
import com.gametrade.routes.sellerRoutes
import com.gametrade.security.AuthenticatedUser
import com.gametrade.security.JwtService
import com.gametrade.security.TokenRevocationStore
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.install
import io.ktor.server.auth.Authentication
import io.ktor.server.auth.jwt.jwt
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.plugins.BadRequestException
import io.ktor.server.plugins.ContentTransformationException
import io.ktor.server.plugins.calllogging.CallLogging
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.plugins.cors.routing.CORS
import io.ktor.server.plugins.statuspages.StatusPages
import io.ktor.server.response.respond
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import org.slf4j.LoggerFactory
import java.net.URI
import javax.sql.DataSource

fun main() {
    val config = AppConfig.fromEnv()
    val dataSource = DatabaseFactory.createDataSource(config)

    embeddedServer(Netty, port = config.port, host = "0.0.0.0") {
        monitor.subscribe(ApplicationStopped) {
            dataSource.close()
        }
        configureGameTrade(config, dataSource)
    }.start(wait = true)
}

fun Application.configureGameTrade(
    config: AppConfig,
    dataSource: DataSource,
) {
    val logger = LoggerFactory.getLogger("com.gametrade.Application")

    val userRepository = UserRepository(dataSource)
    val catalogRepository = CatalogRepository(dataSource)
    val productRepository = ProductRepository(dataSource)
    val orderRepository = OrderRepository(dataSource)
    val ratingRepository = RatingRepository(dataSource)
    val jwtService = JwtService(config)
    val tokenRevocationStore = TokenRevocationStore()

    install(CallLogging)

    install(ContentNegotiation) {
        json(
            Json {
                ignoreUnknownKeys = true
                encodeDefaults = true
            }
        )
    }

    install(CORS) {
        allowMethod(HttpMethod.Get)
        allowMethod(HttpMethod.Post)
        allowMethod(HttpMethod.Put)
        allowMethod(HttpMethod.Patch)
        allowMethod(HttpMethod.Delete)
        allowMethod(HttpMethod.Options)
        allowHeader(HttpHeaders.Authorization)
        allowHeader(HttpHeaders.ContentType)
        allowCredentials = false

        if (config.corsOrigins.any { it == "*" }) {
            anyHost()
        } else {
            for (origin in config.corsOrigins) {
                val parsed = runCatching { URI(origin) }.getOrNull()
                if (parsed != null && !parsed.host.isNullOrBlank()) {
                    val hostPort = if (parsed.port > 0) "${parsed.host}:${parsed.port}" else parsed.host
                    val scheme = parsed.scheme ?: "http"
                    allowHost(hostPort, schemes = listOf(scheme))
                }
            }
        }
    }

    install(StatusPages) {
        exception<ApiException> { call, cause ->
            call.respond(cause.status, ErrorResponse(error = cause.message))
        }
        exception<BadRequestException> { call, cause ->
            call.respond(
                HttpStatusCode.BadRequest,
                ErrorResponse(error = cause.cause?.message ?: cause.message ?: "請求格式錯誤"),
            )
        }
        exception<ContentTransformationException> { call, cause ->
            call.respond(
                HttpStatusCode.BadRequest,
                ErrorResponse(error = cause.message ?: "請求內容無法解析"),
            )
        }
        exception<SerializationException> { call, cause ->
            call.respond(
                HttpStatusCode.BadRequest,
                ErrorResponse(error = cause.message ?: "JSON 欄位格式錯誤"),
            )
        }
        exception<IllegalArgumentException> { call, cause ->
            call.respond(
                HttpStatusCode.BadRequest,
                ErrorResponse(error = cause.message ?: "參數不合法"),
            )
        }
        exception<Throwable> { call, cause ->
            logger.error("Unhandled server exception", cause)
            call.respond(
                HttpStatusCode.InternalServerError,
                ErrorResponse(error = "伺服器內部錯誤"),
            )
        }
    }

    install(Authentication) {
        jwt("auth-jwt") {
            realm = "GameTrade API"
            verifier(jwtService.verifier)
            validate { credential ->
                val tokenId = credential.payload.id?.takeIf { it.isNotBlank() }
                    ?: return@validate null
                if (tokenRevocationStore.isRevoked(tokenId)) {
                    return@validate null
                }
                val userId = credential.payload.subject?.toLongOrNull() ?: return@validate null
                val authRecord = userRepository.findAuthRecordById(userId) ?: return@validate null
                val pfpClaim = credential.payload.getClaim("pfp").asString()
                if (!jwtService.verifyPasswordFingerprint(pfpClaim, authRecord.passwordHash)) {
                    return@validate null
                }
                val expiresAtMs = credential.payload.expiresAt?.time ?: 0L
                AuthenticatedUser(authRecord.profile, tokenId, expiresAtMs)
            }
            challenge { _, _ ->
                call.respond(
                    HttpStatusCode.Unauthorized,
                    ErrorResponse(error = "未登入或憑證已失效"),
                )
            }
        }
    }

    routing {
        get("/api/health") {
            call.respond(HttpStatusCode.OK, HealthResponse(status = "ok"))
        }

        authRoutes(userRepository, jwtService, tokenRevocationStore)
        catalogRoutes(catalogRepository)
        sellerRoutes(productRepository, ratingRepository)
        orderRoutes(orderRepository)
        ratingRoutes(ratingRepository)
        adminRoutes(userRepository, productRepository, orderRepository, catalogRepository)
    }
}
