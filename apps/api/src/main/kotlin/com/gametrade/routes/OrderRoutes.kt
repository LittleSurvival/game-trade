package com.gametrade.routes

import com.gametrade.model.ApiException
import com.gametrade.model.CancelOrderRequest
import com.gametrade.model.CreateOrderRequest
import com.gametrade.model.OrderListResponse
import com.gametrade.model.OrderResponse
import com.gametrade.repository.OrderRepository
import com.gametrade.security.currentUser
import com.gametrade.security.requireActiveUser
import io.ktor.http.HttpStatusCode
import io.ktor.server.auth.authenticate
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post

fun Route.orderRoutes(orderRepository: OrderRepository) {
    authenticate("auth-jwt") {
        post("/api/orders") {
            val buyer = call.requireActiveUser()
            val request = call.receive<CreateOrderRequest>()
            if (request.items.isEmpty()) {
                throw ApiException(HttpStatusCode.BadRequest, "訂單明細不可為空")
            }

            val merged = LinkedHashMap<Long, Int>()
            for (item in request.items) {
                if (item.quantity <= 0) {
                    throw ApiException(HttpStatusCode.BadRequest, "商品購買數量必須大於 0")
                }
                val current = merged[item.productId] ?: 0
                val next = try {
                    Math.addExact(current, item.quantity)
                } catch (_: ArithmeticException) {
                    throw ApiException(HttpStatusCode.BadRequest, "商品數量超出上限")
                }
                merged[item.productId] = next
            }

            val order = orderRepository.createOrder(buyer.userId, merged)
            call.respond(HttpStatusCode.Created, OrderResponse(order = order))
        }

        get("/api/orders") {
            val user = call.currentUser()
            val role = call.request.queryParameters["role"]?.trim()?.lowercase()?.ifEmpty { "buyer" }
                ?: "buyer"
            if (role != "buyer" && role != "seller") {
                throw ApiException(HttpStatusCode.BadRequest, "role 參數僅允許 buyer 或 seller")
            }

            val orders = orderRepository.listOrdersByRole(user.userId, role)
            call.respond(HttpStatusCode.OK, OrderListResponse(orders = orders))
        }

        get("/api/orders/{orderId}") {
            val user = call.currentUser()
            val orderId = call.parameters["orderId"]?.toLongOrNull()
                ?: throw ApiException(HttpStatusCode.BadRequest, "無效的訂單識別碼")

            val order = orderRepository.getOrderById(orderId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定訂單")

            val isParticipant = user.userId == order.buyerId || user.userId == order.sellerId
            if (!isParticipant && !user.isAdmin) {
                throw ApiException(HttpStatusCode.Forbidden, "無權檢視此訂單")
            }

            call.respond(HttpStatusCode.OK, OrderResponse(order = order))
        }

        post("/api/orders/{orderId}/pay") {
            val user = call.currentUser()
            val orderId = call.parameters["orderId"]?.toLongOrNull()
                ?: throw ApiException(HttpStatusCode.BadRequest, "無效的訂單識別碼")

            val order = orderRepository.payOrder(orderId, user.userId)
            call.respond(HttpStatusCode.OK, OrderResponse(order = order))
        }

        post("/api/orders/{orderId}/deliver") {
            val user = call.currentUser()
            val orderId = call.parameters["orderId"]?.toLongOrNull()
                ?: throw ApiException(HttpStatusCode.BadRequest, "無效的訂單識別碼")

            val order = orderRepository.deliverOrder(orderId, user.userId)
            call.respond(HttpStatusCode.OK, OrderResponse(order = order))
        }

        post("/api/orders/{orderId}/complete") {
            val user = call.currentUser()
            val orderId = call.parameters["orderId"]?.toLongOrNull()
                ?: throw ApiException(HttpStatusCode.BadRequest, "無效的訂單識別碼")

            val order = orderRepository.completeOrder(orderId, user.userId)
            call.respond(HttpStatusCode.OK, OrderResponse(order = order))
        }

        post("/api/orders/{orderId}/cancel") {
            val user = call.currentUser()
            val orderId = call.parameters["orderId"]?.toLongOrNull()
                ?: throw ApiException(HttpStatusCode.BadRequest, "無效的訂單識別碼")
            val request = call.receive<CancelOrderRequest>()

            val order = orderRepository.cancelOrder(orderId, user.userId, request.reason)
            call.respond(HttpStatusCode.OK, OrderResponse(order = order))
        }
    }
}
