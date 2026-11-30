package com.gametrade.routes

import com.gametrade.model.ApiException
import com.gametrade.model.ProductDetailResponse
import com.gametrade.model.ProductListResponse
import com.gametrade.repository.CatalogRepository
import io.ktor.http.HttpStatusCode
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import java.math.BigDecimal

fun Route.catalogRoutes(catalogRepository: CatalogRepository) {
    get("/api/catalog/filters") {
        val filters = catalogRepository.getFilters()
        call.respond(HttpStatusCode.OK, filters)
    }

    get("/api/catalog/products") {
        val gameId = call.request.queryParameters["gameId"]?.trim()?.takeIf { it.isNotEmpty() }?.let {
            it.toLongOrNull() ?: throw ApiException(HttpStatusCode.BadRequest, "無效的 gameId 參數")
        }
        val categoryId = call.request.queryParameters["categoryId"]?.trim()?.takeIf { it.isNotEmpty() }?.let {
            it.toLongOrNull() ?: throw ApiException(HttpStatusCode.BadRequest, "無效的 categoryId 參數")
        }
        val query = call.request.queryParameters["q"]
        val minPrice = call.request.queryParameters["minPrice"]?.trim()?.takeIf { it.isNotEmpty() }?.let {
            it.toBigDecimalOrNull() ?: throw ApiException(HttpStatusCode.BadRequest, "無效的 minPrice 參數")
        }
        val maxPrice = call.request.queryParameters["maxPrice"]?.trim()?.takeIf { it.isNotEmpty() }?.let {
            it.toBigDecimalOrNull() ?: throw ApiException(HttpStatusCode.BadRequest, "無效的 maxPrice 參數")
        }

        if (minPrice != null && minPrice < BigDecimal.ZERO) {
            throw ApiException(HttpStatusCode.BadRequest, "minPrice 不可為負數")
        }
        if (maxPrice != null && maxPrice < BigDecimal.ZERO) {
            throw ApiException(HttpStatusCode.BadRequest, "maxPrice 不可為負數")
        }
        if (minPrice != null && maxPrice != null && minPrice > maxPrice) {
            throw ApiException(HttpStatusCode.BadRequest, "minPrice 不可大於 maxPrice")
        }

        val products = catalogRepository.searchActiveProducts(
            gameId = gameId,
            categoryId = categoryId,
            query = query,
            minPrice = minPrice,
            maxPrice = maxPrice,
        )
        call.respond(HttpStatusCode.OK, ProductListResponse(products = products))
    }

    get("/api/catalog/products/{productId}") {
        val productId = call.parameters["productId"]?.toLongOrNull()
            ?: throw ApiException(HttpStatusCode.BadRequest, "無效的商品識別碼")

        val detail = catalogRepository.getProductDetail(productId)
            ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定商品")

        call.respond(HttpStatusCode.OK, ProductDetailResponse(product = detail))
    }
}
