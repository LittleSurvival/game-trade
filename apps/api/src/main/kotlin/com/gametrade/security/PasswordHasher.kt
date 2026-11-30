package com.gametrade.security

import at.favre.lib.crypto.bcrypt.BCrypt

object PasswordHasher {
    private const val BCRYPT_COST = 10

    fun hash(plainPassword: String): String {
        return BCrypt.with(BCrypt.Version.VERSION_2A)
            .hashToString(BCRYPT_COST, plainPassword.toCharArray())
    }

    fun verify(plainPassword: String, passwordHash: String): Boolean {
        if (passwordHash.isBlank()) {
            return false
        }
        return BCrypt.verifyer()
            .verify(plainPassword.toCharArray(), passwordHash)
            .verified
    }
}
