package com.gametrade.model

import kotlinx.serialization.Serializable

@Serializable
data class AdminUsersResponse(
    val users: List<UserProfile>,
)

@Serializable
data class UpdateUserStatusRequest(
    val accountStatus: String,
)
