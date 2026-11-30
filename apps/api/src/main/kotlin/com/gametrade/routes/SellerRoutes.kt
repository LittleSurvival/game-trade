package com.gametrade.routes

import com.gametrade.model.ApiException
import com.gametrade.model.ProductListResponse
import com.gametrade.model.ProductSummaryResponse
import com.gametrade.model.UpdateProductStatusRequest
import com.gametrade.model.UpsertProductRequest
import com.gametrade.repository.ProductRepository
import com.gametrade.repository.RatingRepository
import com.gametrade.security.requireSeller
import io.ktor.http.HttpStatusCode
import io.ktor.server.auth.authenticate
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.patch
import io.ktor.server.routing.post
import io.ktor.server.routing.put

fun Route.sellerRoutes(
    productRepository: ProductRepository,
    ratingRepository: RatingRepository,
) {
    authenticate("auth-jwt") {
        get("/api/seller/products") {
            val seller = call.requireSeller(requireActive = false)
            val products = productRepository.listSellerProducts(seller.userId)
            call.respond(HttpStatusCode.OK, ProductListResponse(products = products))
        }

        post("/api/seller/products") {
            val seller = call.requireSeller(requireActive = true)
            val request = call.receive<UpsertProductRequest>()
            val created = productRepository.createProduct(seller.userId, request)
            call.respond(HttpStatusCode.Created, ProductSummaryResponse(product = created))
        }

        put("/api/seller/products/{productId}") {
            val seller = call.requireSeller(requireActive = true)
            val productId = call.parameters["productId"]?.toLongOrNull()
                ?: throw ApiException(HttpStatusCode.BadRequest, "無效的商品識別碼")
            val request = call.receive<UpsertProductRequest>()
            val updated = productRepository.updateProduct(seller.userId, productId, request)
            call.respond(HttpStatusCode.OK, ProductSummaryResponse(product = updated))
        }

        patch("/api/seller/products/{productId}/status") {
            val seller = call.requireSeller(requireActive = true)
            val productId = call.parameters["productId"]?.toLongOrNull()
                ?: throw ApiException(HttpStatusCode.BadRequest, "無效的商品識別碼")
            val request = call.receive<UpdateProductStatusRequest>()
            val updated = productRepository.updateProductStatus(seller.userId, productId, request.status)
            call.respond(HttpStatusCode.OK, ProductSummaryResponse(product = updated))
        }

        get("/api/seller/ratings") {
            val seller = call.requireSeller(requireActive = false)
            val response = ratingRepository.getSellerRatings(seller.userId)
            call.respond(HttpStatusCode.OK, response)
        }
    }
}
