package com.gametrade.security

import com.auth0.jwt.JWT
import com.auth0.jwt.JWTVerifier
import com.auth0.jwt.algorithms.Algorithm
import com.gametrade.config.AppConfig
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.Date
import java.util.UUID
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

class JwtService(private val config: AppConfig) {
    private val algorithm: Algorithm = Algorithm.HMAC256(config.jwtSecret)
    private val secretBytes: ByteArray = config.jwtSecret.toByteArray(StandardCharsets.UTF_8)

    val verifier: JWTVerifier = JWT.require(algorithm)
        .withIssuer(config.jwtIssuer)
        .withAudience(config.jwtAudience)
        .build()

    fun generateToken(userId: Long, username: String, passwordHash: String): String {
        val now = System.currentTimeMillis()
        return JWT.create()
            .withJWTId(UUID.randomUUID().toString())
            .withIssuer(config.jwtIssuer)
            .withAudience(config.jwtAudience)
            .withSubject(userId.toString())
            .withClaim("username", username)
            .withClaim("pfp", passwordFingerprint(passwordHash))
            .withIssuedAt(Date(now))
            .withExpiresAt(Date(now + config.jwtExpirationMs))
            .sign(algorithm)
    }

    fun passwordFingerprint(passwordHash: String): String {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(secretBytes, "HmacSHA256"))
        val digest = mac.doFinal(passwordHash.toByteArray(StandardCharsets.UTF_8))
        return digest.take(16).joinToString("") { "%02x".format(it) }
    }

    fun verifyPasswordFingerprint(tokenClaim: String?, currentPasswordHash: String): Boolean {
        if (tokenClaim.isNullOrBlank()) {
            return false
        }
        val expected = passwordFingerprint(currentPasswordHash)
        return MessageDigest.isEqual(
            tokenClaim.toByteArray(StandardCharsets.UTF_8),
            expected.toByteArray(StandardCharsets.UTF_8),
        )
    }
}
