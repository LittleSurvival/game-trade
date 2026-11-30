package com.gametrade.model

import kotlinx.serialization.Serializable

@Serializable
data class CreateRatingRequest(
    val score: Int,
    val comment: String? = null,
)

@Serializable
data class CreatedRatingDto(
    val ratingId: Long,
    val orderId: Long,
    val score: Int,
    val comment: String? = null,
    val createdAt: String,
)

@Serializable
data class RatingResponse(
    val rating: CreatedRatingDto,
)

@Serializable
data class SellerRatingItemDto(
    val ratingId: Long,
    val orderId: Long,
    val buyerUsername: String,
    val score: Int,
    val comment: String? = null,
    val createdAt: String,
)

@Serializable
data class SellerRatingsResponse(
    val averageScore: Double? = null,
    val totalCount: Int,
    val ratings: List<SellerRatingItemDto>,
)
