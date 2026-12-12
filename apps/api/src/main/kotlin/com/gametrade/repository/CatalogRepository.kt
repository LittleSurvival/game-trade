package com.gametrade.repository

import com.gametrade.config.getIsoTimestamp
import com.gametrade.config.getNullableLong
import com.gametrade.config.withConnection
import com.gametrade.config.withTransaction
import com.gametrade.model.AdminGame
import com.gametrade.model.ApiException
import com.gametrade.model.CatalogFiltersResponse
import com.gametrade.model.CategoryDto
import com.gametrade.model.ForceDeleteGameRequest
import com.gametrade.model.GameDto
import com.gametrade.model.ProductDetail
import com.gametrade.model.ProductSummary
import io.ktor.http.HttpStatusCode
import java.math.BigDecimal
import java.sql.Connection
import java.sql.ResultSet
import java.sql.SQLException
import javax.sql.DataSource

class CatalogRepository(private val dataSource: DataSource) {
    fun listAdminGames(): List<AdminGame> = dataSource.withConnection { conn ->
        val sql = """
            SELECT g.game_id, g.name, COUNT(p.product_id) AS product_count,
                   COUNT(*) FILTER (WHERE p.status = 'active' AND u.account_status = 'active') AS active_count
            FROM games g
            LEFT JOIN products p ON p.game_id = g.game_id
            LEFT JOIN users u ON u.user_id = p.seller_id
            GROUP BY g.game_id
            ORDER BY g.game_id
        """.trimIndent()
        conn.prepareStatement(sql).use { stmt ->
            stmt.executeQuery().use { rs ->
                buildList {
                    while (rs.next()) {
                        add(AdminGame(
                            gameId = rs.getLong("game_id"),
                            name = rs.getString("name"),
                            productCount = rs.getLong("product_count"),
                            activeProductCount = rs.getLong("active_count"),
                        ))
                    }
                }
            }
        }
    }

    fun saveGame(rawName: String, gameId: Long? = null): GameDto {
        val name = rawName.trim()
        if (name.isEmpty() || name.codePointCount(0, name.length) > 100 || name.any { it.isISOControl() }) {
            throw ApiException(HttpStatusCode.BadRequest, "請輸入 1 至 100 個字的遊戲名稱，不可包含控制字元")
        }
        val sql = if (gameId == null) {
            "INSERT INTO games (name) VALUES (?) RETURNING game_id, name"
        } else {
            "UPDATE games SET name = ? WHERE game_id = ? RETURNING game_id, name"
        }
        try {
            return dataSource.withConnection { conn ->
                conn.prepareStatement(sql).use { stmt ->
                    stmt.setString(1, name)
                    if (gameId != null) stmt.setLong(2, gameId)
                    stmt.executeQuery().use { rs ->
                        if (!rs.next()) throw ApiException(HttpStatusCode.NotFound, "找不到指定遊戲")
                        GameDto(rs.getLong("game_id"), rs.getString("name"))
                    }
                }
            }
        } catch (ex: SQLException) {
            if (ex.sqlState == "23505") throw ApiException(HttpStatusCode.Conflict, "此遊戲名稱已存在")
            throw ex
        }
    }

    fun deleteGame(gameId: Long, confirmation: ForceDeleteGameRequest? = null) {
        try {
            dataSource.withTransaction { conn ->
                if (confirmation != null) detachGameProducts(conn, gameId, confirmation)
                conn.prepareStatement("DELETE FROM games WHERE game_id = ?").use { stmt ->
                    stmt.setLong(1, gameId)
                    if (stmt.executeUpdate() == 0) throw ApiException(HttpStatusCode.NotFound, "找不到指定遊戲")
                }
            }
        } catch (ex: SQLException) {
            if (ex.sqlState == "23503") throw ApiException(HttpStatusCode.Conflict, "此遊戲已有關聯商品，請關閉視窗後重新確認。")
            throw ex
        }
    }

    private fun detachGameProducts(conn: Connection, gameId: Long, confirmed: ForceDeleteGameRequest) {
        // Lock the parent first so new foreign-key references cannot slip in during confirmation.
        val name = conn.prepareStatement("SELECT name FROM games WHERE game_id = ? FOR UPDATE").use { stmt ->
            stmt.setLong(1, gameId)
            stmt.executeQuery().use { rs ->
                if (!rs.next()) throw ApiException(HttpStatusCode.NotFound, "找不到指定遊戲")
                rs.getString("name")
            }
        }
        val impact = """
            WITH linked AS (
                SELECT p.status, u.account_status
                FROM products p JOIN users u ON u.user_id = p.seller_id
                WHERE p.game_id = ?
                ORDER BY p.product_id FOR UPDATE OF p
            )
            SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'active' AND account_status = 'active')
            FROM linked
        """.trimIndent()
        conn.prepareStatement(impact).use { stmt ->
            stmt.setLong(1, gameId)
            stmt.executeQuery().use { rs ->
                rs.next()
                if (name != confirmed.name || rs.getLong(1) != confirmed.productCount ||
                    rs.getLong(2) != confirmed.activeProductCount) {
                    throw ApiException(HttpStatusCode.Conflict, "遊戲名稱或商品數量已變更，請關閉視窗後重新確認。")
                }
            }
        }
        val detach = """
            UPDATE products SET game_id = NULL,
                status = CASE WHEN status = 'active' THEN 'inactive' ELSE status END
            WHERE game_id = ?
        """.trimIndent()
        conn.prepareStatement(detach).use { stmt ->
            stmt.setLong(1, gameId)
            stmt.executeUpdate()
        }
    }

    fun getFilters(): CatalogFiltersResponse {
        return dataSource.withConnection { conn ->
            val games = mutableListOf<GameDto>()
            conn.prepareStatement("SELECT game_id, name FROM games ORDER BY game_id ASC").use { stmt ->
                stmt.executeQuery().use { rs ->
                    while (rs.next()) {
                        games.add(
                            GameDto(
                                gameId = rs.getLong("game_id"),
                                name = rs.getString("name"),
                            )
                        )
                    }
                }
            }

            val categories = mutableListOf<CategoryDto>()
            conn.prepareStatement("SELECT category_id, name FROM categories ORDER BY category_id ASC").use { stmt ->
                stmt.executeQuery().use { rs ->
                    while (rs.next()) {
                        categories.add(
                            CategoryDto(
                                categoryId = rs.getLong("category_id"),
                                name = rs.getString("name"),
                            )
                        )
                    }
                }
            }

            CatalogFiltersResponse(games = games, categories = categories)
        }
    }

    fun searchActiveProducts(
        gameId: Long?,
        categoryId: Long?,
        query: String?,
        minPrice: BigDecimal?,
        maxPrice: BigDecimal?,
    ): List<ProductSummary> {
        val conditions = mutableListOf(
            "p.status = 'active'",
            "u.account_status = 'active'",
        )
        val params = mutableListOf<Any>()

        if (gameId != null) {
            conditions.add("p.game_id = ?")
            params.add(gameId)
        }
        if (categoryId != null) {
            conditions.add("p.category_id = ?")
            params.add(categoryId)
        }
        val trimmedQuery = query?.trim()?.takeIf { it.isNotEmpty() }
        if (trimmedQuery != null) {
            val pattern = "%$trimmedQuery%"
            conditions.add(
                "(p.title ILIKE ? OR COALESCE(p.description, '') ILIKE ? OR g.name ILIKE ? OR c.name ILIKE ? OR u.username ILIKE ?)"
            )
            repeat(5) { params.add(pattern) }
        }
        if (minPrice != null) {
            conditions.add("p.price >= ?")
            params.add(minPrice)
        }
        if (maxPrice != null) {
            conditions.add("p.price <= ?")
            params.add(maxPrice)
        }

        val sql = """
            SELECT p.product_id, p.seller_id, u.username AS seller_username,
                   p.game_id, g.name AS game_name,
                   p.category_id, c.name AS category_name,
                   p.title, p.description, p.price, p.stock, p.status, p.created_at
            FROM products p
            JOIN users u ON u.user_id = p.seller_id
            JOIN games g ON g.game_id = p.game_id
            JOIN categories c ON c.category_id = p.category_id
            WHERE ${conditions.joinToString(" AND ")}
            ORDER BY p.created_at DESC, p.product_id DESC
        """.trimIndent()

        return dataSource.withConnection { conn ->
            conn.prepareStatement(sql).use { stmt ->
                params.forEachIndexed { index, param ->
                    when (param) {
                        is Long -> stmt.setLong(index + 1, param)
                        is String -> stmt.setString(index + 1, param)
                        is BigDecimal -> stmt.setBigDecimal(index + 1, param)
                        else -> stmt.setObject(index + 1, param)
                    }
                }
                stmt.executeQuery().use { rs ->
                    val results = mutableListOf<ProductSummary>()
                    while (rs.next()) {
                        results.add(rs.toProductSummary())
                    }
                    results
                }
            }
        }
    }

    fun getProductDetail(productId: Long): ProductDetail? {
        val sql = """
            SELECT p.product_id, p.seller_id, u.username AS seller_username,
                   u.account_status AS seller_account_status,
                   p.game_id, g.name AS game_name,
                   p.category_id, c.name AS category_name,
                   p.title, p.description, p.price, p.stock, p.status, p.created_at,
                   (
                       SELECT AVG(r.score)::double precision
                       FROM ratings r
                       JOIN orders o ON o.order_id = r.order_id
                       WHERE o.seller_id = p.seller_id
                   ) AS seller_rating_avg,
                   (
                       SELECT COUNT(r.rating_id)::int
                       FROM ratings r
                       JOIN orders o ON o.order_id = r.order_id
                       WHERE o.seller_id = p.seller_id
                   ) AS seller_rating_count
            FROM products p
            JOIN users u ON u.user_id = p.seller_id
            LEFT JOIN games g ON g.game_id = p.game_id
            JOIN categories c ON c.category_id = p.category_id
            WHERE p.product_id = ?
        """.trimIndent()

        return dataSource.withConnection { conn ->
            conn.prepareStatement(sql).use { stmt ->
                stmt.setLong(1, productId)
                stmt.executeQuery().use { rs ->
                    if (!rs.next()) {
                        return@withConnection null
                    }
                    val avgValue = rs.getDouble("seller_rating_avg")
                    val sellerRatingAvg = if (rs.wasNull()) null else avgValue
                    ProductDetail(
                        productId = rs.getLong("product_id"),
                        sellerId = rs.getLong("seller_id"),
                        sellerUsername = rs.getString("seller_username"),
                        sellerAccountStatus = rs.getString("seller_account_status"),
                        sellerRatingAvg = sellerRatingAvg,
                        sellerRatingCount = rs.getInt("seller_rating_count"),
                        gameId = rs.getNullableLong("game_id"),
                        gameName = rs.getString("game_name") ?: "原遊戲已刪除",
                        categoryId = rs.getLong("category_id"),
                        categoryName = rs.getString("category_name"),
                        title = rs.getString("title"),
                        description = rs.getString("description"),
                        price = rs.getBigDecimal("price").toDouble(),
                        stock = rs.getInt("stock"),
                        status = rs.getString("status"),
                        createdAt = rs.getIsoTimestamp("created_at"),
                    )
                }
            }
        }
    }
}

internal fun ResultSet.toProductSummary(): ProductSummary {
    return ProductSummary(
        productId = getLong("product_id"),
        sellerId = getLong("seller_id"),
        sellerUsername = getString("seller_username"),
        gameId = getNullableLong("game_id"),
        gameName = getString("game_name") ?: "原遊戲已刪除",
        categoryId = getLong("category_id"),
        categoryName = getString("category_name"),
        title = getString("title"),
        description = getString("description"),
        price = getBigDecimal("price").toDouble(),
        stock = getInt("stock"),
        status = getString("status"),
        createdAt = getIsoTimestamp("created_at"),
    )
}
