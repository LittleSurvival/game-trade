package com.gametrade.model

import kotlinx.serialization.Serializable

@Serializable
data class GameDto(
    val gameId: Long,
    val name: String,
)

@Serializable
data class CategoryDto(
    val categoryId: Long,
    val name: String,
)

@Serializable
data class CatalogFiltersResponse(
    val games: List<GameDto>,
    val categories: List<CategoryDto>,
)

@Serializable
data class ProductSummary(
    val productId: Long,
    val sellerId: Long,
    val sellerUsername: String,
    val gameId: Long?,
    val gameName: String,
    val categoryId: Long,
    val categoryName: String,
    val title: String,
    val description: String? = null,
    val price: Double,
    val stock: Int,
    val status: String,
    val createdAt: String,
)

@Serializable
data class ProductDetail(
    val productId: Long,
    val sellerId: Long,
    val sellerUsername: String,
    val sellerAccountStatus: String,
    val sellerRatingAvg: Double? = null,
    val sellerRatingCount: Int,
    val gameId: Long?,
    val gameName: String,
    val categoryId: Long,
    val categoryName: String,
    val title: String,
    val description: String? = null,
    val price: Double,
    val stock: Int,
    val status: String,
    val createdAt: String,
)

@Serializable
data class ProductListResponse(
    val products: List<ProductSummary>,
)

@Serializable
data class ProductSummaryResponse(
    val product: ProductSummary,
)

@Serializable
data class ProductDetailResponse(
    val product: ProductDetail,
)

@Serializable
data class UpsertProductRequest(
    val gameId: Long,
    val categoryId: Long,
    val title: String,
    val description: String? = null,
    val price: Double,
    val stock: Int,
    val status: String? = null,
)

@Serializable
data class UpdateProductStatusRequest(
    val status: String,
)
