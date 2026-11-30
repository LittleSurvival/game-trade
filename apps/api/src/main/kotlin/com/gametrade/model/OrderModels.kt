package com.gametrade.model

import kotlinx.serialization.Serializable

@Serializable
data class CreateOrderItemRequest(
    val productId: Long,
    val quantity: Int,
)

@Serializable
data class CreateOrderRequest(
    val items: List<CreateOrderItemRequest>,
)

@Serializable
data class CancelOrderRequest(
    val reason: String,
)

@Serializable
data class OrderItemDto(
    val productId: Long,
    val quantity: Int,
    val unitPrice: Double,
    val titleSnapshot: String,
)

@Serializable
data class OrderRatingDto(
    val ratingId: Long,
    val score: Int,
    val comment: String? = null,
    val createdAt: String,
)

@Serializable
data class OrderDetail(
    val orderId: Long,
    val buyerId: Long,
    val buyerUsername: String,
    val sellerId: Long,
    val sellerUsername: String,
    val totalAmount: Double,
    val status: String,
    val createdAt: String,
    val simulatedPaidAt: String? = null,
    val deliveredAt: String? = null,
    val completedAt: String? = null,
    val cancelledAt: String? = null,
    val cancelledBy: Long? = null,
    val cancelReason: String? = null,
    val items: List<OrderItemDto>,
    val rating: OrderRatingDto? = null,
)

@Serializable
data class OrderResponse(
    val order: OrderDetail,
)

@Serializable
data class OrderListResponse(
    val orders: List<OrderDetail>,
)
