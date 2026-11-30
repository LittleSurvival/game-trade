package com.gametrade.config

import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import java.sql.Connection
import java.sql.ResultSet
import java.time.OffsetDateTime
import java.time.ZoneOffset
import javax.sql.DataSource

object DatabaseFactory {
    fun createDataSource(config: AppConfig): HikariDataSource {
        val hikariConfig = HikariConfig().apply {
            jdbcUrl = config.databaseUrl
            username = config.databaseUser
            password = config.databasePassword
            driverClassName = "org.postgresql.Driver"
            maximumPoolSize = 10
            minimumIdle = 2
            connectionTimeout = 10_000
            idleTimeout = 300_000
            maxLifetime = 1_200_000
            isAutoCommit = true
        }
        return HikariDataSource(hikariConfig)
    }
}

fun <T> DataSource.withConnection(block: (Connection) -> T): T {
    return connection.use { conn ->
        block(conn)
    }
}

fun <T> DataSource.withTransaction(block: (Connection) -> T): T {
    return connection.use { conn ->
        val originalAutoCommit = conn.autoCommit
        conn.autoCommit = false
        try {
            val result = block(conn)
            conn.commit()
            result
        } catch (ex: Throwable) {
            try {
                conn.rollback()
            } catch (rollbackEx: Throwable) {
                ex.addSuppressed(rollbackEx)
            }
            throw ex
        } finally {
            try {
                conn.autoCommit = originalAutoCommit
            } catch (_: Throwable) {
                // Ignore cleanup failure when connection is broken
            }
        }
    }
}

fun ResultSet.getIsoTimestamp(column: String): String {
    val odt = getObject(column, OffsetDateTime::class.java)
    return odt.withOffsetSameInstant(ZoneOffset.UTC).toInstant().toString()
}

fun ResultSet.getNullableIsoTimestamp(column: String): String? {
    val odt = getObject(column, OffsetDateTime::class.java) ?: return null
    return odt.withOffsetSameInstant(ZoneOffset.UTC).toInstant().toString()
}

fun ResultSet.getNullableLong(column: String): Long? {
    val value = getLong(column)
    return if (wasNull()) null else value
}
