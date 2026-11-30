package com.gametrade.repository

import com.gametrade.config.getIsoTimestamp
import com.gametrade.config.getNullableIsoTimestamp
import com.gametrade.config.getNullableLong
import com.gametrade.config.withConnection
import com.gametrade.config.withTransaction
import com.gametrade.model.ApiException
import com.gametrade.model.OrderDetail
import com.gametrade.model.OrderItemDto
import com.gametrade.model.OrderRatingDto
import io.ktor.http.HttpStatusCode
import java.math.BigDecimal
import java.math.RoundingMode
import java.sql.Connection
import javax.sql.DataSource

class OrderRepository(private val dataSource: DataSource) {
    private data class LockedProductRow(
        val productId: Long,
        val sellerId: Long,
        val sellerAccountStatus: String,
        val title: String,
        val price: BigDecimal,
        val stock: Int,
        val status: String,
    )

    private data class OrderHeaderRow(
        val orderId: Long,
        val buyerId: Long,
        val buyerUsername: String,
        val sellerId: Long,
        val sellerUsername: String,
        val totalAmount: Double,
        val status: String,
        val createdAt: String,
        val simulatedPaidAt: String?,
        val deliveredAt: String?,
        val completedAt: String?,
        val cancelledAt: String?,
        val cancelledBy: Long?,
        val cancelReason: String?,
        val rating: OrderRatingDto?,
    )

    fun createOrder(buyerId: Long, mergedItems: Map<Long, Int>): OrderDetail {
        if (mergedItems.isEmpty()) {
            throw ApiException(HttpStatusCode.BadRequest, "訂單明細不可為空")
        }
        for ((_, qty) in mergedItems) {
            if (qty <= 0) {
                throw ApiException(HttpStatusCode.BadRequest, "商品數量必須大於 0")
            }
        }

        val sortedIds = mergedItems.keys.sorted()

        return dataSource.withTransaction { conn ->
            val productsById = loadAndLockProducts(conn, sortedIds)
            if (productsById.size != sortedIds.size) {
                throw ApiException(HttpStatusCode.NotFound, "部分商品不存在")
            }

            val orderedProducts = sortedIds.map { productsById.getValue(it) }
            val sellerIds = orderedProducts.map { it.sellerId }.toSet()
            if (sellerIds.size != 1) {
                throw ApiException(HttpStatusCode.BadRequest, "單筆訂單僅能包含同一賣家的商品")
            }

            val sellerId = sellerIds.first()
            if (buyerId == sellerId) {
                throw ApiException(HttpStatusCode.BadRequest, "不可購買自己刊登的商品")
            }

            val sellerStatus = orderedProducts.first().sellerAccountStatus
            if (sellerStatus != "active") {
                throw ApiException(HttpStatusCode.Forbidden, "賣家帳號已停權，無法建立訂單")
            }

            for (product in orderedProducts) {
                if (product.status != "active") {
                    throw ApiException(HttpStatusCode.Conflict, "庫存不足或商品已下架")
                }
            }

            val deductSql = """
                UPDATE products
                SET stock = stock - ?
                WHERE product_id = ? AND status = 'active' AND stock >= ?
            """.trimIndent()

            var totalAmount = BigDecimal.ZERO
            conn.prepareStatement(deductSql).use { stmt ->
                for (product in orderedProducts) {
                    val qty = mergedItems.getValue(product.productId)
                    stmt.setInt(1, qty)
                    stmt.setLong(2, product.productId)
                    stmt.setInt(3, qty)
                    val updated = stmt.executeUpdate()
                    if (updated != 1) {
                        throw ApiException(HttpStatusCode.Conflict, "庫存不足或商品已下架")
                    }
                    totalAmount = totalAmount.add(
                        product.price.multiply(BigDecimal.valueOf(qty.toLong()))
                    )
                }
            }

            totalAmount = totalAmount.setScale(2, RoundingMode.HALF_UP)

            val insertOrderSql = """
                INSERT INTO orders (buyer_id, seller_id, total_amount, status)
                VALUES (?, ?, ?, 'pending_payment')
                RETURNING order_id
            """.trimIndent()

            val orderId = conn.prepareStatement(insertOrderSql).use { stmt ->
                stmt.setLong(1, buyerId)
                stmt.setLong(2, sellerId)
                stmt.setBigDecimal(3, totalAmount)
                stmt.executeQuery().use { rs ->
                    rs.next()
                    rs.getLong("order_id")
                }
            }

            val insertItemSql = """
                INSERT INTO order_items (order_id, product_id, quantity, unit_price, title_snapshot)
                VALUES (?, ?, ?, ?, ?)
            """.trimIndent()

            conn.prepareStatement(insertItemSql).use { stmt ->
                for (product in orderedProducts) {
                    val qty = mergedItems.getValue(product.productId)
                    stmt.setLong(1, orderId)
                    stmt.setLong(2, product.productId)
                    stmt.setInt(3, qty)
                    stmt.setBigDecimal(4, product.price)
                    stmt.setString(5, product.title)
                    stmt.executeUpdate()
                }
            }

            fetchOrderDetail(conn, orderId)
                ?: throw ApiException(HttpStatusCode.InternalServerError, "無法載入新建訂單")
        }
    }

    fun listOrdersByRole(userId: Long, role: String): List<OrderDetail> {
        val whereColumn = when (role) {
            "buyer" -> "o.buyer_id = ?"
            "seller" -> "o.seller_id = ?"
            else -> throw ApiException(HttpStatusCode.BadRequest, "role 參數僅允許 buyer 或 seller")
        }

        return dataSource.withConnection { conn ->
            val headers = fetchOrderHeaders(conn, "WHERE $whereColumn", listOf(userId))
            attachOrderItems(conn, headers)
        }
    }

    fun listAllOrders(status: String?): List<OrderDetail> {
        val trimmedStatus = status?.trim()?.takeIf { it.isNotEmpty() }
        val validStatuses = setOf(
            "pending_payment",
            "pending_delivery",
            "delivered",
            "completed",
            "cancelled",
        )
        if (trimmedStatus != null && trimmedStatus !in validStatuses) {
            throw ApiException(HttpStatusCode.BadRequest, "無效的訂單狀態篩選條件")
        }

        return dataSource.withConnection { conn ->
            val headers = if (trimmedStatus != null) {
                fetchOrderHeaders(conn, "WHERE o.status = ?", listOf(trimmedStatus))
            } else {
                fetchOrderHeaders(conn, "", emptyList())
            }
            attachOrderItems(conn, headers)
        }
    }

    fun getOrderById(orderId: Long): OrderDetail? {
        return dataSource.withConnection { conn ->
            fetchOrderDetail(conn, orderId)
        }
    }

    fun payOrder(orderId: Long, buyerId: Long): OrderDetail {
        return dataSource.withTransaction { conn ->
            val (existingBuyerId, _) = fetchOrderParties(conn, orderId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定訂單")
            if (existingBuyerId != buyerId) {
                throw ApiException(HttpStatusCode.Forbidden, "僅該訂單買家可執行模擬付款")
            }

            val sql = """
                UPDATE orders
                SET status = 'pending_delivery',
                    simulated_paid_at = GREATEST(CURRENT_TIMESTAMP, created_at)
                WHERE order_id = ?
                  AND buyer_id = ?
                  AND status = 'pending_payment'
            """.trimIndent()

            val updated = conn.prepareStatement(sql).use { stmt ->
                stmt.setLong(1, orderId)
                stmt.setLong(2, buyerId)
                stmt.executeUpdate()
            }
            if (updated != 1) {
                throw ApiException(HttpStatusCode.Conflict, "目前訂單狀態無法進行付款")
            }

            fetchOrderDetail(conn, orderId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定訂單")
        }
    }

    fun deliverOrder(orderId: Long, sellerId: Long): OrderDetail {
        return dataSource.withTransaction { conn ->
            val (_, existingSellerId) = fetchOrderParties(conn, orderId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定訂單")
            if (existingSellerId != sellerId) {
                throw ApiException(HttpStatusCode.Forbidden, "僅該訂單賣家可標記已交付")
            }

            val sql = """
                UPDATE orders
                SET status = 'delivered',
                    delivered_at = GREATEST(CURRENT_TIMESTAMP, simulated_paid_at)
                WHERE order_id = ?
                  AND seller_id = ?
                  AND status = 'pending_delivery'
            """.trimIndent()

            val updated = conn.prepareStatement(sql).use { stmt ->
                stmt.setLong(1, orderId)
                stmt.setLong(2, sellerId)
                stmt.executeUpdate()
            }
            if (updated != 1) {
                throw ApiException(HttpStatusCode.Conflict, "目前訂單狀態無法標記已交付")
            }

            fetchOrderDetail(conn, orderId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定訂單")
        }
    }

    fun completeOrder(orderId: Long, buyerId: Long): OrderDetail {
        return dataSource.withTransaction { conn ->
            val (existingBuyerId, _) = fetchOrderParties(conn, orderId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定訂單")
            if (existingBuyerId != buyerId) {
                throw ApiException(HttpStatusCode.Forbidden, "僅該訂單買家可確認完成")
            }

            val sql = """
                UPDATE orders
                SET status = 'completed',
                    completed_at = GREATEST(CURRENT_TIMESTAMP, delivered_at)
                WHERE order_id = ?
                  AND buyer_id = ?
                  AND status = 'delivered'
            """.trimIndent()

            val updated = conn.prepareStatement(sql).use { stmt ->
                stmt.setLong(1, orderId)
                stmt.setLong(2, buyerId)
                stmt.executeUpdate()
            }
            if (updated != 1) {
                throw ApiException(HttpStatusCode.Conflict, "目前訂單狀態無法確認完成")
            }

            fetchOrderDetail(conn, orderId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定訂單")
        }
    }

    fun cancelOrder(orderId: Long, actorId: Long, rawReason: String): OrderDetail {
        val reason = rawReason.trim()
        if (reason.isEmpty()) {
            throw ApiException(HttpStatusCode.BadRequest, "取消原因不可為空")
        }

        return dataSource.withTransaction { conn ->
            val (existingBuyerId, existingSellerId) = fetchOrderParties(conn, orderId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定訂單")
            if (actorId != existingBuyerId && actorId != existingSellerId) {
                throw ApiException(HttpStatusCode.Forbidden, "僅該訂單買家或賣家可取消訂單")
            }

            val cancelSql = """
                UPDATE orders
                SET status = 'cancelled',
                    cancelled_at = GREATEST(CURRENT_TIMESTAMP, created_at, COALESCE(simulated_paid_at, created_at)),
                    cancelled_by = ?,
                    cancel_reason = ?
                WHERE order_id = ?
                  AND (buyer_id = ? OR seller_id = ?)
                  AND status IN ('pending_payment', 'pending_delivery')
                RETURNING order_id
            """.trimIndent()

            val cancelledOrderId = conn.prepareStatement(cancelSql).use { stmt ->
                stmt.setLong(1, actorId)
                stmt.setString(2, reason)
                stmt.setLong(3, orderId)
                stmt.setLong(4, actorId)
                stmt.setLong(5, actorId)
                stmt.executeQuery().use { rs ->
                    if (rs.next()) rs.getLong("order_id") else null
                }
            }

            if (cancelledOrderId == null) {
                throw ApiException(HttpStatusCode.Conflict, "目前訂單狀態無法取消")
            }

            val itemsToRestock = mutableListOf<Pair<Long, Int>>()
            val itemsSql = """
                SELECT product_id, quantity
                FROM order_items
                WHERE order_id = ?
                ORDER BY product_id ASC
            """.trimIndent()
            conn.prepareStatement(itemsSql).use { stmt ->
                stmt.setLong(1, orderId)
                stmt.executeQuery().use { rs ->
                    while (rs.next()) {
                        itemsToRestock.add(Pair(rs.getLong("product_id"), rs.getInt("quantity")))
                    }
                }
            }

            val restockSql = "UPDATE products SET stock = stock + ? WHERE product_id = ?"
            conn.prepareStatement(restockSql).use { stmt ->
                for ((productId, quantity) in itemsToRestock) {
                    stmt.setInt(1, quantity)
                    stmt.setLong(2, productId)
                    stmt.executeUpdate()
                }
            }

            fetchOrderDetail(conn, orderId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定訂單")
        }
    }

    private fun loadAndLockProducts(
        conn: Connection,
        sortedIds: List<Long>,
    ): Map<Long, LockedProductRow> {
        val sql = """
            SELECT p.product_id, p.seller_id, u.account_status AS seller_account_status,
                   p.title, p.price, p.stock, p.status
            FROM products p
            JOIN users u ON u.user_id = p.seller_id
            WHERE p.product_id = ANY(?)
            ORDER BY p.product_id ASC
            FOR UPDATE OF p
        """.trimIndent()

        val result = LinkedHashMap<Long, LockedProductRow>()
        val sqlArray = conn.createArrayOf("bigint", sortedIds.toTypedArray())
        try {
            conn.prepareStatement(sql).use { stmt ->
                stmt.setArray(1, sqlArray)
                stmt.executeQuery().use { rs ->
                    while (rs.next()) {
                        val row = LockedProductRow(
                            productId = rs.getLong("product_id"),
                            sellerId = rs.getLong("seller_id"),
                            sellerAccountStatus = rs.getString("seller_account_status"),
                            title = rs.getString("title"),
                            price = rs.getBigDecimal("price"),
                            stock = rs.getInt("stock"),
                            status = rs.getString("status"),
                        )
                        result[row.productId] = row
                    }
                }
            }
        } finally {
            sqlArray.free()
        }
        return result
    }

    private fun fetchOrderParties(conn: Connection, orderId: Long): Pair<Long, Long>? {
        val sql = "SELECT buyer_id, seller_id FROM orders WHERE order_id = ?"
        return conn.prepareStatement(sql).use { stmt ->
            stmt.setLong(1, orderId)
            stmt.executeQuery().use { rs ->
                if (rs.next()) {
                    Pair(rs.getLong("buyer_id"), rs.getLong("seller_id"))
                } else {
                    null
                }
            }
        }
    }

    private fun fetchOrderDetail(conn: Connection, orderId: Long): OrderDetail? {
        val headers = fetchOrderHeaders(conn, "WHERE o.order_id = ?", listOf(orderId))
        if (headers.isEmpty()) {
            return null
        }
        return attachOrderItems(conn, headers).firstOrNull()
    }

    private fun fetchOrderHeaders(
        conn: Connection,
        whereClause: String,
        params: List<Any>,
    ): List<OrderHeaderRow> {
        val sql = """
            SELECT o.order_id, o.buyer_id, buyer.username AS buyer_username,
                   o.seller_id, seller.username AS seller_username,
                   o.total_amount, o.status, o.created_at,
                   o.simulated_paid_at, o.delivered_at, o.completed_at,
                   o.cancelled_at, o.cancelled_by, o.cancel_reason,
                   r.rating_id, r.score AS rating_score, r.comment AS rating_comment,
                   r.created_at AS rating_created_at
            FROM orders o
            JOIN users buyer ON buyer.user_id = o.buyer_id
            JOIN users seller ON seller.user_id = o.seller_id
            LEFT JOIN ratings r ON r.order_id = o.order_id
            $whereClause
            ORDER BY o.created_at DESC, o.order_id DESC
        """.trimIndent()

        return conn.prepareStatement(sql).use { stmt ->
            params.forEachIndexed { idx, param ->
                when (param) {
                    is Long -> stmt.setLong(idx + 1, param)
                    is String -> stmt.setString(idx + 1, param)
                    else -> stmt.setObject(idx + 1, param)
                }
            }
            stmt.executeQuery().use { rs ->
                val list = mutableListOf<OrderHeaderRow>()
                while (rs.next()) {
                    val ratingId = rs.getNullableLong("rating_id")
                    val rating = if (ratingId != null) {
                        OrderRatingDto(
                            ratingId = ratingId,
                            score = rs.getInt("rating_score"),
                            comment = rs.getString("rating_comment"),
                            createdAt = rs.getIsoTimestamp("rating_created_at"),
                        )
                    } else {
                        null
                    }
                    list.add(
                        OrderHeaderRow(
                            orderId = rs.getLong("order_id"),
                            buyerId = rs.getLong("buyer_id"),
                            buyerUsername = rs.getString("buyer_username"),
                            sellerId = rs.getLong("seller_id"),
                            sellerUsername = rs.getString("seller_username"),
                            totalAmount = rs.getBigDecimal("total_amount").toDouble(),
                            status = rs.getString("status"),
                            createdAt = rs.getIsoTimestamp("created_at"),
                            simulatedPaidAt = rs.getNullableIsoTimestamp("simulated_paid_at"),
                            deliveredAt = rs.getNullableIsoTimestamp("delivered_at"),
                            completedAt = rs.getNullableIsoTimestamp("completed_at"),
                            cancelledAt = rs.getNullableIsoTimestamp("cancelled_at"),
                            cancelledBy = rs.getNullableLong("cancelled_by"),
                            cancelReason = rs.getString("cancel_reason"),
                            rating = rating,
                        )
                    )
                }
                list
            }
        }
    }

    private fun attachOrderItems(
        conn: Connection,
        headers: List<OrderHeaderRow>,
    ): List<OrderDetail> {
        if (headers.isEmpty()) {
            return emptyList()
        }

        val orderIds = headers.map { it.orderId }
        val itemsByOrderId = HashMap<Long, MutableList<OrderItemDto>>()
        val sql = """
            SELECT order_id, product_id, quantity, unit_price, title_snapshot
            FROM order_items
            WHERE order_id = ANY(?)
            ORDER BY order_id ASC, product_id ASC
        """.trimIndent()

        val sqlArray = conn.createArrayOf("bigint", orderIds.toTypedArray())
        try {
            conn.prepareStatement(sql).use { stmt ->
                stmt.setArray(1, sqlArray)
                stmt.executeQuery().use { rs ->
                    while (rs.next()) {
                        val oid = rs.getLong("order_id")
                        itemsByOrderId.computeIfAbsent(oid) { mutableListOf() }.add(
                            OrderItemDto(
                                productId = rs.getLong("product_id"),
                                quantity = rs.getInt("quantity"),
                                unitPrice = rs.getBigDecimal("unit_price").toDouble(),
                                titleSnapshot = rs.getString("title_snapshot"),
                            )
                        )
                    }
                }
            }
        } finally {
            sqlArray.free()
        }

        return headers.map { h ->
            OrderDetail(
                orderId = h.orderId,
                buyerId = h.buyerId,
                buyerUsername = h.buyerUsername,
                sellerId = h.sellerId,
                sellerUsername = h.sellerUsername,
                totalAmount = h.totalAmount,
                status = h.status,
                createdAt = h.createdAt,
                simulatedPaidAt = h.simulatedPaidAt,
                deliveredAt = h.deliveredAt,
                completedAt = h.completedAt,
                cancelledAt = h.cancelledAt,
                cancelledBy = h.cancelledBy,
                cancelReason = h.cancelReason,
                items = itemsByOrderId[h.orderId] ?: emptyList(),
                rating = h.rating,
            )
        }
    }
}
