package com.gametrade.routes

import com.gametrade.model.ApiException
import com.gametrade.model.CreateRatingRequest
import com.gametrade.model.RatingResponse
import com.gametrade.repository.RatingRepository
import com.gametrade.security.currentUser
import io.ktor.http.HttpStatusCode
import io.ktor.server.auth.authenticate
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.post

fun Route.ratingRoutes(ratingRepository: RatingRepository) {
    authenticate("auth-jwt") {
        post("/api/orders/{orderId}/rating") {
            val user = call.currentUser()
            val orderId = call.parameters["orderId"]?.toLongOrNull()
                ?: throw ApiException(HttpStatusCode.BadRequest, "無效的訂單識別碼")
            val request = call.receive<CreateRatingRequest>()

            val rating = ratingRepository.createRating(
                orderId = orderId,
                buyerId = user.userId,
                score = request.score,
                comment = request.comment,
            )
            call.respond(HttpStatusCode.Created, RatingResponse(rating = rating))
        }
    }
}
