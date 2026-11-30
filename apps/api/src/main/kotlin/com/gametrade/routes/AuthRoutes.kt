package com.gametrade.routes

import com.gametrade.model.ApiException
import com.gametrade.model.AuthResponse
import com.gametrade.model.ChangePasswordRequest
import com.gametrade.model.ChangePasswordResponse
import com.gametrade.model.LoginRequest
import com.gametrade.model.OkResponse
import com.gametrade.model.RegisterRequest
import com.gametrade.model.UpdateProfileRequest
import com.gametrade.model.UserResponse
import com.gametrade.repository.UserRepository
import com.gametrade.security.JwtService
import com.gametrade.security.PasswordHasher
import com.gametrade.security.TokenRevocationStore
import com.gametrade.security.currentAuth
import com.gametrade.security.currentUser
import com.gametrade.security.requireActiveUser
import io.ktor.http.HttpStatusCode
import io.ktor.server.auth.authenticate
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put

fun Route.authRoutes(
    userRepository: UserRepository,
    jwtService: JwtService,
    tokenRevocationStore: TokenRevocationStore,
) {
    post("/api/auth/register") {
        val request = call.receive<RegisterRequest>()
        val username = request.username.trim()
        val email = request.email.trim().lowercase()
        val password = request.password

        if (username.isEmpty() || username.length > 50) {
            throw ApiException(HttpStatusCode.BadRequest, "帳號名稱不可為空且長度不得超過 50 字")
        }
        if (email.isEmpty() || email.length > 254 || !email.contains("@")) {
            throw ApiException(HttpStatusCode.BadRequest, "請輸入有效的電子郵件地址")
        }
        if (password.length < 6) {
            throw ApiException(HttpStatusCode.BadRequest, "密碼長度至少需要 6 個字元")
        }

        val passwordHash = PasswordHasher.hash(password)
        val user = userRepository.createUser(username, email, passwordHash)
        val token = jwtService.generateToken(user.userId, user.username, passwordHash)
        call.respond(HttpStatusCode.Created, AuthResponse(token = token, user = user))
    }

    post("/api/auth/login") {
        val request = call.receive<LoginRequest>()
        val identifier = request.identifier.trim()
        val password = request.password

        if (identifier.isEmpty() || password.isEmpty()) {
            throw ApiException(HttpStatusCode.BadRequest, "請輸入帳號／電子郵件與密碼")
        }

        val authRecord = userRepository.findAuthRecordByIdentifier(identifier)
            ?: throw ApiException(HttpStatusCode.Unauthorized, "帳號或密碼錯誤")

        if (!PasswordHasher.verify(password, authRecord.passwordHash)) {
            throw ApiException(HttpStatusCode.Unauthorized, "帳號或密碼錯誤")
        }

        val token = jwtService.generateToken(
            authRecord.profile.userId,
            authRecord.profile.username,
            authRecord.passwordHash,
        )
        call.respond(HttpStatusCode.OK, AuthResponse(token = token, user = authRecord.profile))
    }

    authenticate("auth-jwt") {
        post("/api/auth/logout") {
            val auth = call.currentAuth()
            tokenRevocationStore.revoke(auth.tokenId, auth.tokenExpiresAtMs)
            call.respond(HttpStatusCode.OK, OkResponse(ok = true))
        }

        get("/api/auth/me") {
            val user = call.currentUser()
            call.respond(HttpStatusCode.OK, UserResponse(user = user))
        }

        post("/api/account/enable-seller") {
            val user = call.requireActiveUser()
            val updated = userRepository.enableSeller(user.userId)
            call.respond(HttpStatusCode.OK, UserResponse(user = updated))
        }

        put("/api/account/profile") {
            val user = call.currentUser()
            val body = call.receive<UpdateProfileRequest>()
            val cleanUsername = body.username.trim()
            val cleanEmail = body.email.trim().lowercase()

            if (cleanUsername.isEmpty() || cleanUsername.length !in 2..50) {
                throw ApiException(HttpStatusCode.BadRequest, "帳號名稱長度需介於 2 至 50 個字元")
            }
            if (cleanEmail.isEmpty() || cleanEmail.length > 254 || !cleanEmail.contains("@")) {
                throw ApiException(HttpStatusCode.BadRequest, "請輸入有效的電子郵件地址")
            }

            val updatedProfile = userRepository.updateProfile(user.userId, cleanUsername, cleanEmail)
            call.respond(HttpStatusCode.OK, UserResponse(user = updatedProfile))
        }

        put("/api/account/password") {
            val auth = call.currentAuth()
            val user = auth.profile
            val body = call.receive<ChangePasswordRequest>()

            val storedHash = userRepository.findPasswordHashById(user.userId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到會員帳號")

            if (!PasswordHasher.verify(body.currentPassword, storedHash)) {
                throw ApiException(HttpStatusCode.BadRequest, "目前密碼不正確")
            }
            if (body.newPassword.length < 6) {
                throw ApiException(HttpStatusCode.BadRequest, "新密碼長度至少需 6 個字元")
            }
            if (body.newPassword == body.currentPassword) {
                throw ApiException(HttpStatusCode.BadRequest, "新密碼不可與目前密碼相同")
            }

            val newHash = PasswordHasher.hash(body.newPassword)
            userRepository.updatePassword(user.userId, newHash)
            tokenRevocationStore.revoke(auth.tokenId, auth.tokenExpiresAtMs)
            val rotatedToken = jwtService.generateToken(user.userId, user.username, newHash)
            call.respond(HttpStatusCode.OK, ChangePasswordResponse(ok = true, token = rotatedToken))
        }
    }
}
