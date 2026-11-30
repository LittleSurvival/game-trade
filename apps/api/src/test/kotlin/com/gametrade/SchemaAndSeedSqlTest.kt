package com.gametrade

import at.favre.lib.crypto.bcrypt.BCrypt
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres
import org.junit.jupiter.api.Test
import java.nio.file.Files
import java.nio.file.Path
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class SchemaAndSeedSqlTest {
    @Test
    fun `schema and seed sql execute cleanly with expected tables counts and bcrypt hashes`() {
        val dbDir = Path.of("..", "..", "database").normalize().toAbsolutePath()
        val schemaSql = Files.readString(dbDir.resolve("schema.sql"))
        val seedSql = Files.readString(dbDir.resolve("seed.sql"))

        EmbeddedPostgres.builder().start().use { pg ->
            pg.postgresDatabase.connection.use { conn ->
                conn.createStatement().use { stmt ->
                    stmt.execute(schemaSql)
                    stmt.execute(seedSql)
                }

                val expectedTables = mapOf(
                    "users" to 6,
                    "seller_profiles" to 3,
                    "games" to 4,
                    "categories" to 4,
                    "products" to 8,
                    "orders" to 5,
                    "order_items" to 6,
                    "ratings" to 1,
                )

                val existingTables = mutableSetOf<String>()
                conn.prepareStatement(
                    """
                    SELECT table_name
                    FROM information_schema.tables
                    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
                    """.trimIndent()
                ).use { stmt ->
                    stmt.executeQuery().use { rs ->
                        while (rs.next()) {
                            existingTables.add(rs.getString("table_name"))
                        }
                    }
                }

                for ((tableName, expectedCount) in expectedTables) {
                    assertTrue(
                        existingTables.contains(tableName),
                        "Expected table '$tableName' to exist in public schema",
                    )
                    conn.prepareStatement("SELECT COUNT(*) FROM $tableName").use { stmt ->
                        stmt.executeQuery().use { rs ->
                            rs.next()
                            assertEquals(
                                expectedCount,
                                rs.getInt(1),
                                "Unexpected row count for table '$tableName'",
                            )
                        }
                    }
                }

                var checkedUsers = 0
                conn.prepareStatement("SELECT username, password_hash FROM users ORDER BY user_id ASC").use { stmt ->
                    stmt.executeQuery().use { rs ->
                        while (rs.next()) {
                            val username = rs.getString("username")
                            val hash = rs.getString("password_hash")
                            assertTrue(
                                hash.startsWith("\$2a\$10\$"),
                                "Expected BCrypt \$2a\$10\$ hash for $username, got: $hash",
                            )
                            val verified = BCrypt.verifyer()
                                .verify("password123".toCharArray(), hash)
                                .verified
                            assertTrue(
                                verified,
                                "BCrypt hash for $username failed to verify against 'password123'",
                            )
                            checkedUsers++
                        }
                    }
                }
                assertEquals(6, checkedUsers)
            }
        }
    }
}
