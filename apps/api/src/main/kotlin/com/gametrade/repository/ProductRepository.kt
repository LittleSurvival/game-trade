package com.gametrade.repository

import com.gametrade.config.withConnection
import com.gametrade.config.withTransaction
import com.gametrade.model.ApiException
import com.gametrade.model.ProductSummary
import com.gametrade.model.UpsertProductRequest
import io.ktor.http.HttpStatusCode
import org.postgresql.util.PSQLException
import java.math.BigDecimal
import java.math.RoundingMode
import java.sql.Connection
import javax.sql.DataSource

class ProductRepository(private val dataSource: DataSource) {
    private val sellerAllowedStatuses = setOf("draft", "active", "inactive")

    fun listSellerProducts(sellerId: Long): List<ProductSummary> {
        val sql = """
            SELECT p.product_id, p.seller_id, u.username AS seller_username,
                   p.game_id, g.name AS game_name,
                   p.category_id, c.name AS category_name,
                   p.title, p.description, p.price, p.stock, p.status, p.created_at
            FROM products p
            JOIN users u ON u.user_id = p.seller_id
            LEFT JOIN games g ON g.game_id = p.game_id
            JOIN categories c ON c.category_id = p.category_id
            WHERE p.seller_id = ?
            ORDER BY p.created_at DESC, p.product_id DESC
        """.trimIndent()

        return dataSource.withConnection { conn ->
            conn.prepareStatement(sql).use { stmt ->
                stmt.setLong(1, sellerId)
                stmt.executeQuery().use { rs ->
                    val list = mutableListOf<ProductSummary>()
                    while (rs.next()) {
                        list.add(rs.toProductSummary())
                    }
                    list
                }
            }
        }
    }

    fun createProduct(sellerId: Long, request: UpsertProductRequest): ProductSummary {
        val title = validateTitle(request.title)
        val price = validatePrice(request.price)
        validateStock(request.stock)
        val status = (request.status ?: "draft").trim()
        if (status !in sellerAllowedStatuses) {
            throw ApiException(HttpStatusCode.BadRequest, "商品狀態僅允許 draft、active 或 inactive")
        }

        val insertSql = """
            INSERT INTO products (seller_id, game_id, category_id, title, description, price, stock, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            RETURNING product_id
        """.trimIndent()

        return try {
            dataSource.withTransaction { conn ->
                val productId = conn.prepareStatement(insertSql).use { stmt ->
                    stmt.setLong(1, sellerId)
                    stmt.setLong(2, request.gameId)
                    stmt.setLong(3, request.categoryId)
                    stmt.setString(4, title)
                    stmt.setString(5, request.description?.trim()?.takeIf { it.isNotEmpty() })
                    stmt.setBigDecimal(6, price)
                    stmt.setInt(7, request.stock)
                    stmt.setString(8, status)
                    stmt.executeQuery().use { rs ->
                        rs.next()
                        rs.getLong("product_id")
                    }
                }
                findProductSummaryById(conn, productId)
                    ?: throw ApiException(HttpStatusCode.InternalServerError, "無法載入新建商品")
            }
        } catch (ex: PSQLException) {
            when (ex.sqlState) {
                "23503" -> throw ApiException(HttpStatusCode.BadRequest, "指定的遊戲、分類或賣家不存在")
                "23514" -> throw ApiException(HttpStatusCode.BadRequest, "商品欄位不符合規範")
                else -> throw ex
            }
        }
    }

    fun updateProduct(sellerId: Long, productId: Long, request: UpsertProductRequest): ProductSummary {
        val title = validateTitle(request.title)
        val price = validatePrice(request.price)
        validateStock(request.stock)

        return try {
            dataSource.withTransaction { conn ->
                val (ownerId, currentStatus) = lockProductOwnerAndStatus(conn, productId)
                    ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定商品")
                if (ownerId != sellerId) {
                    throw ApiException(HttpStatusCode.Forbidden, "僅商品所屬賣家可編輯此商品")
                }

                val targetStatus = request.status?.trim()?.takeIf { it.isNotEmpty() } ?: currentStatus
                if (currentStatus == "blocked" && targetStatus != "blocked") {
                    throw ApiException(HttpStatusCode.Forbidden, "遭管理員封鎖的商品不可更改狀態")
                }
                if (currentStatus != "blocked" && targetStatus !in sellerAllowedStatuses) {
                    throw ApiException(HttpStatusCode.BadRequest, "商品狀態僅允許 draft、active 或 inactive")
                }

                val updateSql = """
                    UPDATE products
                    SET game_id = ?, category_id = ?, title = ?, description = ?,
                        price = ?, stock = ?, status = ?
                    WHERE product_id = ?
                """.trimIndent()

                conn.prepareStatement(updateSql).use { stmt ->
                    stmt.setLong(1, request.gameId)
                    stmt.setLong(2, request.categoryId)
                    stmt.setString(3, title)
                    stmt.setString(4, request.description?.trim()?.takeIf { it.isNotEmpty() })
                    stmt.setBigDecimal(5, price)
                    stmt.setInt(6, request.stock)
                    stmt.setString(7, targetStatus)
                    stmt.setLong(8, productId)
                    stmt.executeUpdate()
                }

                findProductSummaryById(conn, productId)
                    ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定商品")
            }
        } catch (ex: PSQLException) {
            when (ex.sqlState) {
                "23503" -> throw ApiException(HttpStatusCode.BadRequest, "指定的遊戲或分類不存在")
                "23514" -> throw ApiException(HttpStatusCode.BadRequest, "商品欄位不符合規範")
                else -> throw ex
            }
        }
    }

    fun updateProductStatus(sellerId: Long, productId: Long, requestedStatus: String): ProductSummary {
        val targetStatus = requestedStatus.trim()

        return dataSource.withTransaction { conn ->
            val (ownerId, currentStatus, hasGame) = lockProductOwnerAndStatus(conn, productId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定商品")
            if (ownerId != sellerId) {
                throw ApiException(HttpStatusCode.Forbidden, "僅商品所屬賣家可更改此商品狀態")
            }
            if (currentStatus == "blocked") {
                throw ApiException(HttpStatusCode.Forbidden, "遭管理員封鎖的商品不可由賣家重新上架或更改狀態")
            }
            if (targetStatus == "active" && !hasGame) {
                throw ApiException(HttpStatusCode.Conflict, "原遊戲已刪除，請先編輯商品並選擇遊戲再上架。")
            }
            if (targetStatus == "blocked") {
                throw ApiException(HttpStatusCode.Forbidden, "賣家不可自行設定 blocked 狀態")
            }
            if (targetStatus !in sellerAllowedStatuses) {
                throw ApiException(HttpStatusCode.BadRequest, "商品狀態僅允許 draft、active 或 inactive")
            }

            conn.prepareStatement("UPDATE products SET status = ? WHERE product_id = ?").use { stmt ->
                stmt.setString(1, targetStatus)
                stmt.setLong(2, productId)
                stmt.executeUpdate()
            }

            findProductSummaryById(conn, productId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定商品")
        }
    }

    fun listAdminProducts(status: String?, query: String?): List<ProductSummary> {
        val conditions = mutableListOf<String>()
        val params = mutableListOf<Any>()

        val trimmedStatus = status?.trim()?.takeIf { it.isNotEmpty() }
        if (trimmedStatus != null) {
            if (trimmedStatus !in setOf("draft", "active", "inactive", "blocked")) {
                throw ApiException(HttpStatusCode.BadRequest, "無效的商品狀態篩選條件")
            }
            conditions.add("p.status = ?")
            params.add(trimmedStatus)
        }

        val trimmedQuery = query?.trim()?.takeIf { it.isNotEmpty() }
        if (trimmedQuery != null) {
            val pattern = "%$trimmedQuery%"
            conditions.add("(p.title ILIKE ? OR u.username ILIKE ? OR g.name ILIKE ? OR c.name ILIKE ?)")
            repeat(4) { params.add(pattern) }
        }

        val whereClause = if (conditions.isEmpty()) "" else "WHERE ${conditions.joinToString(" AND ")}"
        val sql = """
            SELECT p.product_id, p.seller_id, u.username AS seller_username,
                   p.game_id, g.name AS game_name,
                   p.category_id, c.name AS category_name,
                   p.title, p.description, p.price, p.stock, p.status, p.created_at
            FROM products p
            JOIN users u ON u.user_id = p.seller_id
            LEFT JOIN games g ON g.game_id = p.game_id
            JOIN categories c ON c.category_id = p.category_id
            $whereClause
            ORDER BY p.created_at DESC, p.product_id DESC
        """.trimIndent()

        return dataSource.withConnection { conn ->
            conn.prepareStatement(sql).use { stmt ->
                params.forEachIndexed { idx, value ->
                    stmt.setString(idx + 1, value as String)
                }
                stmt.executeQuery().use { rs ->
                    val list = mutableListOf<ProductSummary>()
                    while (rs.next()) {
                        list.add(rs.toProductSummary())
                    }
                    list
                }
            }
        }
    }

    fun blockProduct(productId: Long): ProductSummary {
        return dataSource.withTransaction { conn ->
            val updated = conn.prepareStatement(
                "UPDATE products SET status = 'blocked' WHERE product_id = ?"
            ).use { stmt ->
                stmt.setLong(1, productId)
                stmt.executeUpdate()
            }
            if (updated == 0) {
                throw ApiException(HttpStatusCode.NotFound, "找不到指定商品")
            }
            findProductSummaryById(conn, productId)
                ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定商品")
        }
    }

    private data class LockedProduct(val sellerId: Long, val status: String, val hasGame: Boolean)

    private fun lockProductOwnerAndStatus(conn: Connection, productId: Long): LockedProduct? {
        val sql = "SELECT seller_id, status, game_id IS NOT NULL AS has_game FROM products WHERE product_id = ? FOR UPDATE"
        return conn.prepareStatement(sql).use { stmt ->
            stmt.setLong(1, productId)
            stmt.executeQuery().use { rs ->
                if (rs.next()) {
                    LockedProduct(rs.getLong("seller_id"), rs.getString("status"), rs.getBoolean("has_game"))
                } else {
                    null
                }
            }
        }
    }

    private fun findProductSummaryById(conn: Connection, productId: Long): ProductSummary? {
        val sql = """
            SELECT p.product_id, p.seller_id, u.username AS seller_username,
                   p.game_id, g.name AS game_name,
                   p.category_id, c.name AS category_name,
                   p.title, p.description, p.price, p.stock, p.status, p.created_at
            FROM products p
            JOIN users u ON u.user_id = p.seller_id
            LEFT JOIN games g ON g.game_id = p.game_id
            JOIN categories c ON c.category_id = p.category_id
            WHERE p.product_id = ?
        """.trimIndent()

        return conn.prepareStatement(sql).use { stmt ->
            stmt.setLong(1, productId)
            stmt.executeQuery().use { rs ->
                if (rs.next()) rs.toProductSummary() else null
            }
        }
    }

    private fun validateTitle(rawTitle: String): String {
        val title = rawTitle.trim()
        if (title.isEmpty() || title.length > 200) {
            throw ApiException(HttpStatusCode.BadRequest, "商品標題不可為空且長度不得超過 200 字")
        }
        return title
    }

    private fun validatePrice(rawPrice: Double): BigDecimal {
        if (!rawPrice.isFinite() || rawPrice <= 0.0) {
            throw ApiException(HttpStatusCode.BadRequest, "商品價格必須大於 0")
        }
        val scaled = BigDecimal.valueOf(rawPrice).setScale(2, RoundingMode.HALF_UP)
        if (scaled <= BigDecimal.ZERO) {
            throw ApiException(HttpStatusCode.BadRequest, "商品價格必須大於 0")
        }
        return scaled
    }

    private fun validateStock(stock: Int) {
        if (stock < 0) {
            throw ApiException(HttpStatusCode.BadRequest, "商品庫存不可小於 0")
        }
    }
}
