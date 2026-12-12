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

@Serializable
data class AdminGame(
    val gameId: Long,
    val name: String,
    val productCount: Long,
    val activeProductCount: Long,
)

@Serializable
data class AdminGamesResponse(val games: List<AdminGame>)

@Serializable
data class GameNameRequest(val name: String)

@Serializable
data class ForceDeleteGameRequest(
    val name: String,
    val productCount: Long,
    val activeProductCount: Long,
)

@Serializable
data class GameResponse(val game: GameDto)
