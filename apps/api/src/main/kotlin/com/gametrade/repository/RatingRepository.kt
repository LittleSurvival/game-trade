package com.gametrade.repository

import com.gametrade.config.getIsoTimestamp
import com.gametrade.config.withConnection
import com.gametrade.config.withTransaction
import com.gametrade.model.ApiException
import com.gametrade.model.CreatedRatingDto
import com.gametrade.model.SellerRatingItemDto
import com.gametrade.model.SellerRatingsResponse
import io.ktor.http.HttpStatusCode
import org.postgresql.util.PSQLException
import javax.sql.DataSource

class RatingRepository(private val dataSource: DataSource) {
    fun createRating(
        orderId: Long,
        buyerId: Long,
        score: Int,
        comment: String?,
    ): CreatedRatingDto {
        if (score !in 1..5) {
            throw ApiException(HttpStatusCode.BadRequest, "評分必須介於 1 至 5 分")
        }

        return try {
            dataSource.withTransaction { conn ->
                val orderSql = "SELECT buyer_id, status FROM orders WHERE order_id = ?"
                val (orderBuyerId, orderStatus) = conn.prepareStatement(orderSql).use { stmt ->
                    stmt.setLong(1, orderId)
                    stmt.executeQuery().use { rs ->
                        if (rs.next()) {
                            Pair(rs.getLong("buyer_id"), rs.getString("status"))
                        } else {
                            null
                        }
                    }
                } ?: throw ApiException(HttpStatusCode.NotFound, "找不到指定訂單")

                if (orderBuyerId != buyerId) {
                    throw ApiException(HttpStatusCode.Forbidden, "僅該訂單買家可新增評價")
                }
                if (orderStatus != "completed") {
                    throw ApiException(HttpStatusCode.Conflict, "僅已完成的訂單可進行評價")
                }

                val insertSql = """
                    INSERT INTO ratings (order_id, score, comment)
                    VALUES (?, ?, ?)
                    RETURNING rating_id, order_id, score, comment, created_at
                """.trimIndent()

                conn.prepareStatement(insertSql).use { stmt ->
                    stmt.setLong(1, orderId)
                    stmt.setShort(2, score.toShort())
                    stmt.setString(3, comment?.trim()?.takeIf { it.isNotEmpty() })
                    stmt.executeQuery().use { rs ->
                        rs.next()
                        CreatedRatingDto(
                            ratingId = rs.getLong("rating_id"),
                            orderId = rs.getLong("order_id"),
                            score = rs.getInt("score"),
                            comment = rs.getString("comment"),
                            createdAt = rs.getIsoTimestamp("created_at"),
                        )
                    }
                }
            }
        } catch (ex: PSQLException) {
            when (ex.sqlState) {
                "23505" -> throw ApiException(HttpStatusCode.Conflict, "此訂單已評價過")
                "23514" -> throw ApiException(HttpStatusCode.BadRequest, "評分必須介於 1 至 5 分")
                else -> throw ex
            }
        }
    }

    fun getSellerRatings(sellerId: Long): SellerRatingsResponse {
        val sql = """
            SELECT r.rating_id, r.order_id, buyer.username AS buyer_username,
                   r.score, r.comment, r.created_at
            FROM ratings r
            JOIN orders o ON o.order_id = r.order_id
            JOIN users buyer ON buyer.user_id = o.buyer_id
            WHERE o.seller_id = ?
            ORDER BY r.created_at DESC, r.rating_id DESC
        """.trimIndent()

        val ratings = dataSource.withConnection { conn ->
            conn.prepareStatement(sql).use { stmt ->
                stmt.setLong(1, sellerId)
                stmt.executeQuery().use { rs ->
                    val list = mutableListOf<SellerRatingItemDto>()
                    while (rs.next()) {
                        list.add(
                            SellerRatingItemDto(
                                ratingId = rs.getLong("rating_id"),
                                orderId = rs.getLong("order_id"),
                                buyerUsername = rs.getString("buyer_username"),
                                score = rs.getInt("score"),
                                comment = rs.getString("comment"),
                                createdAt = rs.getIsoTimestamp("created_at"),
                            )
                        )
                    }
                    list
                }
            }
        }

        val averageScore = if (ratings.isEmpty()) null else ratings.map { it.score }.average()
        return SellerRatingsResponse(
            averageScore = averageScore,
            totalCount = ratings.size,
            ratings = ratings,
        )
    }
}
