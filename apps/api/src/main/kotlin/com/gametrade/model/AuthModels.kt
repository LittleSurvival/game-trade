package com.gametrade.model

import kotlinx.serialization.Serializable

@Serializable
data class RegisterRequest(
    val username: String,
    val email: String,
    val password: String,
)

@Serializable
data class LoginRequest(
    val identifier: String,
    val password: String,
)

@Serializable
data class UserProfile(
    val userId: Long,
    val username: String,
    val email: String,
    val accountStatus: String,
    val isAdmin: Boolean,
    val isSeller: Boolean,
    val sellerEnabledAt: String? = null,
    val createdAt: String,
)

@Serializable
data class AuthResponse(
    val token: String,
    val user: UserProfile,
)

@Serializable
data class UserResponse(
    val user: UserProfile,
)

@Serializable
data class UpdateProfileRequest(
    val username: String,
    val email: String,
)

@Serializable
data class ChangePasswordRequest(
    val currentPassword: String,
    val newPassword: String,
)

@Serializable
data class ChangePasswordResponse(
    val ok: Boolean,
    val token: String,
)
