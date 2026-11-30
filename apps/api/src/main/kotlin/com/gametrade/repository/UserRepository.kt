package com.gametrade.repository

import com.gametrade.config.getIsoTimestamp
import com.gametrade.config.getNullableIsoTimestamp
import com.gametrade.config.withConnection
import com.gametrade.model.ApiException
import com.gametrade.model.UserProfile
import io.ktor.http.HttpStatusCode
import org.postgresql.util.PSQLException
import java.sql.ResultSet
import javax.sql.DataSource

data class UserAuthRecord(
    val profile: UserProfile,
    val passwordHash: String,
)

class UserRepository(private val dataSource: DataSource) {
    fun findUserById(userId: Long): UserProfile? {
        val sql = """
            SELECT u.user_id, u.username, u.email, u.account_status, u.is_admin, u.created_at,
                   sp.enabled_at AS seller_enabled_at
            FROM users u
            LEFT JOIN seller_profiles sp ON sp.user_id = u.user_id
            WHERE u.user_id = ?
        """.trimIndent()

        return dataSource.withConnection { conn ->
            conn.prepareStatement(sql).use { stmt ->
                stmt.setLong(1, userId)
                stmt.executeQuery().use { rs ->
                    if (rs.next()) rs.toUserProfile() else null
                }
            }
        }
    }

    fun findAuthRecordById(userId: Long): UserAuthRecord? {
        val sql = """
            SELECT u.user_id, u.username, u.email, u.password_hash, u.account_status,
                   u.is_admin, u.created_at, sp.enabled_at AS seller_enabled_at
            FROM users u
            LEFT JOIN seller_profiles sp ON sp.user_id = u.user_id
            WHERE u.user_id = ?
        """.trimIndent()

        return dataSource.withConnection { conn ->
            conn.prepareStatement(sql).use { stmt ->
                stmt.setLong(1, userId)
                stmt.executeQuery().use { rs ->
                    if (rs.next()) {
                        UserAuthRecord(
                            profile = rs.toUserProfile(),
                            passwordHash = rs.getString("password_hash"),
                        )
                    } else {
                        null
                    }
                }
            }
        }
    }

    fun findAuthRecordByIdentifier(identifier: String): UserAuthRecord? {
        val sql = """
            SELECT u.user_id, u.username, u.email, u.password_hash, u.account_status,
                   u.is_admin, u.created_at, sp.enabled_at AS seller_enabled_at
            FROM users u
            LEFT JOIN seller_profiles sp ON sp.user_id = u.user_id
            WHERE u.username = ? OR u.email = lower(btrim(?))
        """.trimIndent()

        return dataSource.withConnection { conn ->
            conn.prepareStatement(sql).use { stmt ->
                stmt.setString(1, identifier)
                stmt.setString(2, identifier)
                stmt.executeQuery().use { rs ->
                    if (rs.next()) {
                        UserAuthRecord(
                            profile = rs.toUserProfile(),
                            passwordHash = rs.getString("password_hash"),
                        )
                    } else {
                        null
                    }
                }
            }
        }
    }

    fun createUser(username: String, email: String, passwordHash: String): UserProfile {
        val sql = """
            INSERT INTO users (username, email, password_hash)
            VALUES (?, ?, ?)
            RETURNING user_id, username, email, account_status, is_admin, created_at
        """.trimIndent()

        return try {
            dataSource.withConnection { conn ->
                conn.prepareStatement(sql).use { stmt ->
                    stmt.setString(1, username)
                    stmt.setString(2, email)
                    stmt.setString(3, passwordHash)
                    stmt.executeQuery().use { rs ->
                        rs.next()
                        UserProfile(
                            userId = rs.getLong("user_id"),
                            username = rs.getString("username"),
                            email = rs.getString("email"),
                            accountStatus = rs.getString("account_status"),
                            isAdmin = rs.getBoolean("is_admin"),
                            isSeller = false,
                            sellerEnabledAt = null,
                            createdAt = rs.getIsoTimestamp("created_at"),
                        )
                    }
                }
            }
        } catch (ex: PSQLException) {
            when (ex.sqlState) {
                "23505" -> throw ApiException(HttpStatusCode.Conflict, "帳號或電子郵件已被使用")
                "23514" -> throw ApiException(HttpStatusCode.BadRequest, "註冊資料格式不正確")
                else -> throw ex
            }
        }
    }

    fun enableSeller(userId: Long): UserProfile {
        val insertSql = """
            INSERT INTO seller_profiles (user_id)
            VALUES (?)
            ON CONFLICT (user_id) DO NOTHING
        """.trimIndent()

        dataSource.withConnection { conn ->
            conn.prepareStatement(insertSql).use { stmt ->
                stmt.setLong(1, userId)
                stmt.executeUpdate()
            }
        }

        return findUserById(userId)
            ?: throw ApiException(HttpStatusCode.NotFound, "找不到會員帳號")
    }

    fun findPasswordHashById(userId: Long): String? {
        val sql = "SELECT password_hash FROM users WHERE user_id = ?"
        return dataSource.withConnection { conn ->
            conn.prepareStatement(sql).use { stmt ->
                stmt.setLong(1, userId)
                stmt.executeQuery().use { rs ->
                    if (rs.next()) rs.getString("password_hash") else null
                }
            }
        }
    }

    fun updateProfile(userId: Long, username: String, email: String): UserProfile {
        val sql = "UPDATE users SET username = ?, email = ? WHERE user_id = ?"
        val updated = try {
            dataSource.withConnection { conn ->
                conn.prepareStatement(sql).use { stmt ->
                    stmt.setString(1, username)
                    stmt.setString(2, email)
                    stmt.setLong(3, userId)
                    stmt.executeUpdate()
                }
            }
        } catch (ex: PSQLException) {
            when (ex.sqlState) {
                "23505" -> throw ApiException(HttpStatusCode.Conflict, "此帳號名稱或 Email 已被其他會員使用")
                "23514" -> throw ApiException(HttpStatusCode.BadRequest, "會員資料格式不正確")
                else -> throw ex
            }
        }

        if (updated == 0) {
            throw ApiException(HttpStatusCode.NotFound, "找不到會員帳號")
        }

        return findUserById(userId)
            ?: throw ApiException(HttpStatusCode.NotFound, "找不到會員帳號")
    }

    fun updatePassword(userId: Long, passwordHash: String) {
        val sql = "UPDATE users SET password_hash = ? WHERE user_id = ?"
        val updated = dataSource.withConnection { conn ->
            conn.prepareStatement(sql).use { stmt ->
                stmt.setString(1, passwordHash)
                stmt.setLong(2, userId)
                stmt.executeUpdate()
            }
        }

        if (updated == 0) {
            throw ApiException(HttpStatusCode.NotFound, "找不到會員帳號")
        }
    }

    fun listUsers(query: String?): List<UserProfile> {
        val trimmedQuery = query?.trim()?.takeIf { it.isNotEmpty() }
        val sql = buildString {
            append(
                """
                SELECT u.user_id, u.username, u.email, u.account_status, u.is_admin, u.created_at,
                       sp.enabled_at AS seller_enabled_at
                FROM users u
                LEFT JOIN seller_profiles sp ON sp.user_id = u.user_id
                """.trimIndent()
            )
            if (trimmedQuery != null) {
                append(" WHERE u.username ILIKE ? OR u.email ILIKE ?")
            }
            append(" ORDER BY u.user_id ASC")
        }

        return dataSource.withConnection { conn ->
            conn.prepareStatement(sql).use { stmt ->
                if (trimmedQuery != null) {
                    val pattern = "%$trimmedQuery%"
                    stmt.setString(1, pattern)
                    stmt.setString(2, pattern)
                }
                stmt.executeQuery().use { rs ->
                    val users = mutableListOf<UserProfile>()
                    while (rs.next()) {
                        users.add(rs.toUserProfile())
                    }
                    users
                }
            }
        }
    }

    fun updateAccountStatus(userId: Long, accountStatus: String): UserProfile? {
        val updateSql = "UPDATE users SET account_status = ? WHERE user_id = ?"
        val updated = dataSource.withConnection { conn ->
            conn.prepareStatement(updateSql).use { stmt ->
                stmt.setString(1, accountStatus)
                stmt.setLong(2, userId)
                stmt.executeUpdate()
            }
        }
        if (updated == 0) {
            return null
        }
        return findUserById(userId)
    }

    private fun ResultSet.toUserProfile(): UserProfile {
        val sellerEnabledAt = getNullableIsoTimestamp("seller_enabled_at")
        return UserProfile(
            userId = getLong("user_id"),
            username = getString("username"),
            email = getString("email"),
            accountStatus = getString("account_status"),
            isAdmin = getBoolean("is_admin"),
            isSeller = sellerEnabledAt != null,
            sellerEnabledAt = sellerEnabledAt,
            createdAt = getIsoTimestamp("created_at"),
        )
    }
}
