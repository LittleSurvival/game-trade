package com.gametrade.security

import com.gametrade.model.ApiException
import com.gametrade.model.UserProfile
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.auth.principal

data class AuthenticatedUser(
    val profile: UserProfile,
    val tokenId: String,
    val tokenExpiresAtMs: Long,
)

fun ApplicationCall.currentAuth(): AuthenticatedUser {
    return principal<AuthenticatedUser>()
        ?: throw ApiException(HttpStatusCode.Unauthorized, "未登入或憑證已失效")
}

fun ApplicationCall.currentUser(): UserProfile {
    return currentAuth().profile
}

fun ApplicationCall.requireActiveUser(): UserProfile {
    val user = currentUser()
    if (user.accountStatus != "active") {
        throw ApiException(HttpStatusCode.Forbidden, "帳號已停權，無法執行此操作")
    }
    return user
}

fun ApplicationCall.requireSeller(requireActive: Boolean = false): UserProfile {
    val user = currentUser()
    if (!user.isSeller) {
        throw ApiException(HttpStatusCode.Forbidden, "尚未啟用賣家功能")
    }
    if (requireActive && user.accountStatus != "active") {
        throw ApiException(HttpStatusCode.Forbidden, "帳號已停權，無法執行此賣家操作")
    }
    return user
}

fun ApplicationCall.requireActiveAdmin(): UserProfile {
    val user = currentUser()
    if (!user.isAdmin) {
        throw ApiException(HttpStatusCode.Forbidden, "需要管理員權限")
    }
    if (user.accountStatus != "active") {
        throw ApiException(HttpStatusCode.Forbidden, "管理員帳號已停權，無法執行此操作")
    }
    return user
}
