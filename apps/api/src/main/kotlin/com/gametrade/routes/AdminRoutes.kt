package com.gametrade.routes

import com.gametrade.model.AdminGamesResponse
import com.gametrade.model.AdminUsersResponse
import com.gametrade.model.ApiException
import com.gametrade.model.ForceDeleteGameRequest
import com.gametrade.model.GameNameRequest
import com.gametrade.model.GameResponse
import com.gametrade.model.OkResponse
import com.gametrade.model.OrderListResponse
import com.gametrade.model.ProductListResponse
import com.gametrade.model.ProductSummaryResponse
import com.gametrade.model.UpdateUserStatusRequest
import com.gametrade.model.UserResponse
import com.gametrade.repository.CatalogRepository
import com.gametrade.repository.OrderRepository
import com.gametrade.repository.ProductRepository
import com.gametrade.repository.UserRepository
import com.gametrade.security.requireActiveAdmin
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.auth.authenticate
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.patch
import io.ktor.server.routing.post

fun Route.adminRoutes(
    userRepository: UserRepository,
    productRepository: ProductRepository,
    orderRepository: OrderRepository,
    catalogRepository: CatalogRepository,
) {
    authenticate("auth-jwt") {
        get("/api/admin/games") {
            call.requireActiveAdmin()
            call.respond(AdminGamesResponse(catalogRepository.listAdminGames()))
        }

        post("/api/admin/games") {
            call.requireActiveAdmin()
            val game = catalogRepository.saveGame(call.receive<GameNameRequest>().name)
            call.respond(HttpStatusCode.Created, GameResponse(game))
        }

        patch("/api/admin/games/{gameId}") {
            call.requireActiveAdmin()
            val id = call.gameId()
            val game = catalogRepository.saveGame(call.receive<GameNameRequest>().name, id)
            call.respond(GameResponse(game))
        }

        delete("/api/admin/games/{gameId}") {
            call.requireActiveAdmin()
            catalogRepository.deleteGame(call.gameId())
            call.respond(OkResponse(ok = true))
        }

        post("/api/admin/games/{gameId}/force-delete") {
            call.requireActiveAdmin()
            catalogRepository.deleteGame(call.gameId(), call.receive<ForceDeleteGameRequest>())
            call.respond(OkResponse(ok = true))
        }

        get("/api/admin/users") {
            call.requireActiveAdmin()
            val query = call.request.queryParameters["q"]
            val users = userRepository.listUsers(query)
            call.respond(HttpStatusCode.OK, AdminUsersResponse(users = users))
        }

        patch("/api/admin/users/{userId}/status") {
            val admin = call.requireActiveAdmin()
            val targetUserId = call.parameters["userId"]?.toLongOrNull()
                ?: throw ApiException(HttpStatusCode.BadRequest, "無效的會員識別碼")
            val request = call.receive<UpdateUserStatusRequest>()
            val accountStatus = request.accountStatus.trim()

            if (accountStatus != "active" && accountStatus != "suspended") {
                throw ApiException(HttpStatusCode.BadRequest, "帳號狀態僅允許 active 或 suspended")
            }
            if (targetUserId == admin.userId && accountStatus == "suspended") {
                throw ApiException(HttpStatusCode.BadRequest, "不可停權自己的管理員帳號")
            }

            val updatedUser = userRepository.updateAccountStatus(targetUserId, accountStatus)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定會員")

            call.respond(HttpStatusCode.OK, UserResponse(user = updatedUser))
        }

        get("/api/admin/products") {
            call.requireActiveAdmin()
            val status = call.request.queryParameters["status"]
            val query = call.request.queryParameters["q"]
            val products = productRepository.listAdminProducts(status = status, query = query)
            call.respond(HttpStatusCode.OK, ProductListResponse(products = products))
        }

        post("/api/admin/products/{productId}/block") {
            call.requireActiveAdmin()
            val productId = call.parameters["productId"]?.toLongOrNull()
                ?: throw ApiException(HttpStatusCode.BadRequest, "無效的商品識別碼")

            val blockedProduct = productRepository.blockProduct(productId)
            call.respond(HttpStatusCode.OK, ProductSummaryResponse(product = blockedProduct))
        }

        get("/api/admin/orders") {
            call.requireActiveAdmin()
            val status = call.request.queryParameters["status"]
            val orders = orderRepository.listAllOrders(status = status)
            call.respond(HttpStatusCode.OK, OrderListResponse(orders = orders))
        }
    }
}

private fun ApplicationCall.gameId(): Long =
    parameters["gameId"]?.toLongOrNull()?.takeIf { it > 0 }
        ?: throw ApiException(HttpStatusCode.BadRequest, "無效的遊戲識別碼")
