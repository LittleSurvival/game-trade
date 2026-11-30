package com.gametrade.security

import java.util.concurrent.ConcurrentHashMap

class TokenRevocationStore {
    private val revokedTokens = ConcurrentHashMap<String, Long>()

    fun revoke(tokenId: String, expiresAtMs: Long) {
        val now = System.currentTimeMillis()
        cleanupExpired(now)
        if (expiresAtMs > now) {
            revokedTokens[tokenId] = expiresAtMs
        }
    }

    fun isRevoked(tokenId: String): Boolean {
        val expiresAtMs = revokedTokens[tokenId] ?: return false
        val now = System.currentTimeMillis()
        if (expiresAtMs <= now) {
            revokedTokens.remove(tokenId, expiresAtMs)
            return false
        }
        return true
    }

    private fun cleanupExpired(nowMs: Long) {
        if (revokedTokens.size < 256) {
            return
        }
        for ((jti, exp) in revokedTokens.entries) {
            if (exp <= nowMs) {
                revokedTokens.remove(jti, exp)
            }
        }
    }
}
