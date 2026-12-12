package com.gametrade

import com.gametrade.config.AppConfig
import com.gametrade.model.AdminGamesResponse
import com.gametrade.model.AdminUsersResponse
import com.gametrade.model.GameResponse
import com.gametrade.model.AuthResponse
import com.gametrade.model.CatalogFiltersResponse
import com.gametrade.model.ChangePasswordResponse
import com.gametrade.model.OrderListResponse
import com.gametrade.model.OrderResponse
import com.gametrade.model.ProductDetailResponse
import com.gametrade.model.ProductListResponse
import com.gametrade.model.ProductSummaryResponse
import com.gametrade.model.RatingResponse
import com.gametrade.model.SellerRatingsResponse
import com.gametrade.model.UserResponse
import io.ktor.client.HttpClient
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.testApplication
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres
import kotlinx.serialization.json.Json
import org.junit.jupiter.api.Test
import java.nio.file.Files
import java.nio.file.Path
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class ApiIntegrationTest {
    private val json = Json { ignoreUnknownKeys = true }

    private fun testConfig() = AppConfig(
        port = 8080,
        databaseUrl = "jdbc:postgresql://localhost:5432/postgres",
        databaseUser = "postgres",
        databasePassword = "",
        jwtSecret = "test-gametrade-secret-key-at-least-32-chars",
        jwtIssuer = "gametrade-api",
        jwtAudience = "gametrade-client",
        jwtExpirationMs = 3_600_000,
        corsOrigins = listOf("http://localhost:5173"),
    )

    private fun withSeededPostgres(block: (EmbeddedPostgres) -> Unit) {
        val dbDir = Path.of("..", "..", "database").normalize().toAbsolutePath()
        val schemaSql = Files.readString(dbDir.resolve("schema.sql"))
        val seedSql = Files.readString(dbDir.resolve("seed.sql"))

        EmbeddedPostgres.builder().start().use { pg ->
            pg.postgresDatabase.connection.use { conn ->
                conn.createStatement().use { stmt ->
                    stmt.execute(schemaSql)
                    stmt.execute(seedSql)
                }
            }
            block(pg)
        }
    }

    private suspend fun HttpClient.login(identifier: String, password: String = "password123"): AuthResponse {
        val res = post("/api/auth/login") {
            contentType(ContentType.Application.Json)
            setBody("""{"identifier":"$identifier","password":"$password"}""")
        }
        assertEquals(HttpStatusCode.OK, res.status, "Login failed for $identifier: ${res.bodyAsText()}")
        return json.decodeFromString(res.bodyAsText())
    }

    @Test
    fun `only active admins can maintain games and referenced games are protected`() = withSeededPostgres { pg ->
        testApplication {
            application { configureGameTrade(testConfig(), pg.postgresDatabase) }
            val url = "/api/admin/games"
            val admin = "Bearer ${client.login("Admin01").token}"
            val buyer = "Bearer ${client.login("Buyer01").token}"
            suspend fun create(name: String, auth: String = admin) = client.post(url) {
                header(HttpHeaders.Authorization, auth)
                contentType(ContentType.Application.Json)
                setBody("""{"name":"$name"}""")
            }
            suspend fun rename(id: Long, name: String, auth: String = admin) = client.patch("$url/$id") {
                header(HttpHeaders.Authorization, auth)
                contentType(ContentType.Application.Json)
                setBody("""{"name":"$name"}""")
            }
            suspend fun remove(id: Long, auth: String = admin) = client.delete("$url/$id") {
                header(HttpHeaders.Authorization, auth)
            }
            suspend fun catalog() = json.decodeFromString<CatalogFiltersResponse>(
                client.get("/api/catalog/filters").bodyAsText(),
            ).games

            assertEquals(HttpStatusCode.Unauthorized, client.get(url).status)
            assertEquals(HttpStatusCode.Forbidden, client.get(url) { header(HttpHeaders.Authorization, buyer) }.status)
            assertEquals(HttpStatusCode.Forbidden, create("禁止新增", buyer).status)
            val res = client.get(url) { header(HttpHeaders.Authorization, admin) }
            assertEquals(HttpStatusCode.OK, res.status)
            val games = json.decodeFromString<AdminGamesResponse>(res.bodyAsText()).games
            val draftGame = games.single { it.name == "Valorant" }
            assertEquals(2L, draftGame.productCount)
            assertEquals(0L, draftGame.activeProductCount)
            assertEquals(1L, games.single { it.name == "Elden Ring" }.activeProductCount)
            assertEquals(HttpStatusCode.Conflict, remove(draftGame.gameId).status)
            assertEquals(HttpStatusCode.BadRequest, create("  ").status)
            assertEquals(HttpStatusCode.BadRequest, create("遊".repeat(101)).status)
            assertEquals(HttpStatusCode.Conflict, create(" MapleStory ").status)

            val created = create("  星之谷  ")
            assertEquals(HttpStatusCode.Created, created.status)
            val game = json.decodeFromString<GameResponse>(created.bodyAsText()).game
            assertEquals("星之谷", game.name)
            assertTrue(game in catalog())
            assertEquals(HttpStatusCode.Forbidden, rename(game.gameId, "禁止改名", buyer).status)
            assertEquals(HttpStatusCode.Forbidden, remove(game.gameId, buyer).status)
            assertEquals(HttpStatusCode.Conflict, rename(game.gameId, draftGame.name).status)
            assertEquals(HttpStatusCode.OK, rename(game.gameId, "星之谷 Online").status)
            assertEquals("星之谷 Online", catalog().single { it.gameId == game.gameId }.name)
            assertEquals(HttpStatusCode.OK, remove(game.gameId).status)
            assertFalse(catalog().any { it.gameId == game.gameId })
            assertEquals(HttpStatusCode.NotFound, remove(game.gameId).status)
            assertEquals(HttpStatusCode.NotFound, rename(game.gameId, "不存在").status)
            assertEquals(HttpStatusCode.BadRequest, remove(0).status)
            pg.postgresDatabase.connection.use { conn ->
                conn.createStatement().use { it.executeUpdate("UPDATE users SET account_status = 'suspended' WHERE is_admin") }
            }
            assertEquals(HttpStatusCode.Forbidden, create("停權管理員").status)
        }
    }

    @Test
    fun `forced game removal preserves listings and orders and requires reassignment before sale`() = withSeededPostgres { pg ->
        testApplication {
            application { configureGameTrade(testConfig(), pg.postgresDatabase) }
            val admin = "Bearer ${client.login("Admin01").token}"
            val seller = "Bearer ${client.login("Player01").token}"
            val buyer = "Bearer ${client.login("Buyer01").token}"
            suspend fun force(id: Long, name: String, count: Int, active: Int, auth: String = admin) =
                client.post("/api/admin/games/$id/force-delete") {
                    header(HttpHeaders.Authorization, auth)
                    contentType(ContentType.Application.Json)
                    setBody("""{"name":"$name","productCount":$count,"activeProductCount":$active}""")
                }.status
            suspend fun inventory() = json.decodeFromString<ProductListResponse>(
                client.get("/api/admin/products") { header(HttpHeaders.Authorization, admin) }.bodyAsText(),
            ).products.associateBy { it.productId }
            suspend fun orders() = json.decodeFromString<OrderListResponse>(
                client.get("/api/admin/orders") { header(HttpHeaders.Authorization, admin) }.bodyAsText(),
            )
            val before = inventory()
            val history = orders()
            assertEquals(HttpStatusCode.Forbidden, force(1, "MapleStory", 3, 3, seller))
            assertEquals(HttpStatusCode.Conflict, force(1, "old name", 3, 3))
            assertEquals(HttpStatusCode.Conflict, force(1, "MapleStory", 2, 2))
            assertEquals(HttpStatusCode.Conflict, force(1, "MapleStory", 3, 2))
            assertEquals(before, inventory())
            assertEquals(HttpStatusCode.OK, force(1, "MapleStory", 3, 3))
            assertEquals(HttpStatusCode.NotFound, force(1, "MapleStory", 3, 3))
            assertEquals(HttpStatusCode.OK, force(4, "Valorant", 2, 0))

            val after = inventory()
            assertEquals(before.keys, after.keys)
            for ((id, product) in before) {
                val expected = if (product.gameId == 1L || product.gameId == 4L) {
                    product.copy(gameId = null, gameName = "原遊戲已刪除",
                        status = if (product.status == "active") "inactive" else product.status)
                } else product
                assertEquals(expected, after[id])
            }
            assertEquals(history, orders())
            val filters = json.decodeFromString<CatalogFiltersResponse>(client.get("/api/catalog/filters").bodyAsText())
            assertEquals(listOf(2L, 3L), filters.games.map { it.gameId })
            val listed = json.decodeFromString<ProductListResponse>(client.get("/api/catalog/products").bodyAsText())
            assertFalse(listed.products.any { it.gameId == 1L || it.gameId == null })
            val sellerItems = json.decodeFromString<ProductListResponse>(
                client.get("/api/seller/products") { header(HttpHeaders.Authorization, seller) }.bodyAsText(),
            )
            assertEquals(null, sellerItems.products.single { it.productId == 1L }.gameId)
            assertEquals(HttpStatusCode.Conflict, client.patch("/api/seller/products/1/status") {
                header(HttpHeaders.Authorization, seller)
                contentType(ContentType.Application.Json)
                setBody("""{"status":"active"}""")
            }.status)
            assertEquals(HttpStatusCode.OK, client.post("/api/orders/4/cancel") {
                header(HttpHeaders.Authorization, buyer)
                contentType(ContentType.Application.Json)
                setBody("""{"reason":"取消測試"}""")
            }.status)
            assertEquals(before.getValue(6L).stock + 1, inventory().getValue(6L).stock)
            assertEquals(HttpStatusCode.OK, client.put("/api/seller/products/1") {
                header(HttpHeaders.Authorization, seller)
                contentType(ContentType.Application.Json)
                setBody("""{"gameId":2,"categoryId":1,"title":"冒險補給組","price":120,"stock":10,"status":"active"}""")
            }.status)
            assertEquals(2L, inventory().getValue(1L).gameId)
        }
    }

    @Test
    fun `full api workflow across AMS SMS PMS OMS RMS and ADMS`() = withSeededPostgres { pg ->
        testApplication {
            application {
                configureGameTrade(testConfig(), pg.postgresDatabase)
            }

            // 1. Health check
            val healthRes = client.get("/api/health")
            assertEquals(HttpStatusCode.OK, healthRes.status)
            assertTrue(healthRes.bodyAsText().contains("\"status\":\"ok\""))

            // 2. AMS: Register + duplicate conflict + Login (including suspended user)
            val regRes = client.post("/api/auth/register") {
                contentType(ContentType.Application.Json)
                setBody("""{"username":" NewUser01 ","email":" NewUser01@Example.COM ","password":"password123"}""")
            }
            assertEquals(HttpStatusCode.Created, regRes.status)
            val regAuth = json.decodeFromString<AuthResponse>(regRes.bodyAsText())
            assertEquals("NewUser01", regAuth.user.username)
            assertEquals("newuser01@example.com", regAuth.user.email)
            assertFalse(regAuth.user.isSeller)

            val dupRes = client.post("/api/auth/register") {
                contentType(ContentType.Application.Json)
                setBody("""{"username":"NewUser01","email":"other@example.com","password":"password123"}""")
            }
            assertEquals(HttpStatusCode.Conflict, dupRes.status)

            val adminAuth = client.login("ADMIN@GAMETRADE.LOCAL")
            val seller1Auth = client.login("Player01")
            val buyer1Auth = client.login("Buyer01")
            val suspendedAuth = client.login("Suspended1")
            assertEquals("suspended", suspendedAuth.user.accountStatus)

            // Enable seller for Buyer01; Suspended1 is blocked from enabling seller
            val enableSuspendedRes = client.post("/api/account/enable-seller") {
                header(HttpHeaders.Authorization, "Bearer ${suspendedAuth.token}")
            }
            assertEquals(HttpStatusCode.Forbidden, enableSuspendedRes.status)

            val enableBuyerRes = client.post("/api/account/enable-seller") {
                header(HttpHeaders.Authorization, "Bearer ${buyer1Auth.token}")
            }
            assertEquals(HttpStatusCode.OK, enableBuyerRes.status)
            val enabledBuyer = json.decodeFromString<UserResponse>(enableBuyerRes.bodyAsText()).user
            assertTrue(enabledBuyer.isSeller)
            assertNotNull(enabledBuyer.sellerEnabledAt)

            // 3. SMS: Filters + active catalog (excludes draft, blocked, suspended seller's item)
            val filtersRes = client.get("/api/catalog/filters")
            assertEquals(HttpStatusCode.OK, filtersRes.status)
            val filters = json.decodeFromString<CatalogFiltersResponse>(filtersRes.bodyAsText())
            assertEquals(4, filters.games.size)
            assertEquals(4, filters.categories.size)

            val catalogRes = client.get("/api/catalog/products")
            assertEquals(HttpStatusCode.OK, catalogRes.status)
            val catalog = json.decodeFromString<ProductListResponse>(catalogRes.bodyAsText())
            // Seeded products: 8 total -> 1 draft, 1 blocked, 1 suspended seller's active => 5 visible
            assertEquals(5, catalog.products.size)
            assertTrue(catalog.products.all { it.status == "active" && it.sellerUsername != "Suspended1" })

            val firstProductId = catalog.products.first { it.sellerUsername == "Player01" }.productId
            val detailRes = client.get("/api/catalog/products/$firstProductId")
            assertEquals(HttpStatusCode.OK, detailRes.status)
            val detail = json.decodeFromString<ProductDetailResponse>(detailRes.bodyAsText()).product
            assertEquals("active", detail.sellerAccountStatus)
            assertEquals(1, detail.sellerRatingCount)
            assertEquals(5.0, detail.sellerRatingAvg)

            // 4. PMS: Create, update, status transition, blocked protection, seller ratings
            val createProdRes = client.post("/api/seller/products") {
                header(HttpHeaders.Authorization, "Bearer ${seller1Auth.token}")
                contentType(ContentType.Application.Json)
                setBody(
                    """
                    {
                        "gameId": 1,
                        "categoryId": 1,
                        "title": "測試上架商品",
                        "description": "整合測試用",
                        "price": 80.5,
                        "stock": 5,
                        "status": "draft"
                    }
                    """.trimIndent()
                )
            }
            assertEquals(HttpStatusCode.Created, createProdRes.status)
            val createdProd = json.decodeFromString<ProductSummaryResponse>(createProdRes.bodyAsText()).product
            assertEquals("draft", createdProd.status)

            val activateRes = client.patch("/api/seller/products/${createdProd.productId}/status") {
                header(HttpHeaders.Authorization, "Bearer ${seller1Auth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"status":"active"}""")
            }
            assertEquals(HttpStatusCode.OK, activateRes.status)

            val seller2Auth = client.login("Player02")
            // Product 7 in seed is Player02's blocked product; cannot change away from blocked
            val unblockAttempt = client.patch("/api/seller/products/7/status") {
                header(HttpHeaders.Authorization, "Bearer ${seller2Auth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"status":"active"}""")
            }
            assertEquals(HttpStatusCode.Forbidden, unblockAttempt.status)

            val putUnblockAttempt = client.put("/api/seller/products/7") {
                header(HttpHeaders.Authorization, "Bearer ${seller2Auth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"gameId":4,"categoryId":1,"title":"嘗試解封","price":500,"stock":3,"status":"active"}""")
            }
            assertEquals(HttpStatusCode.Forbidden, putUnblockAttempt.status)

            val sellerRatingsRes = client.get("/api/seller/ratings") {
                header(HttpHeaders.Authorization, "Bearer ${seller1Auth.token}")
            }
            assertEquals(HttpStatusCode.OK, sellerRatingsRes.status)
            val sellerRatings = json.decodeFromString<SellerRatingsResponse>(sellerRatingsRes.bodyAsText())
            assertEquals(1, sellerRatings.totalCount)
            assertEquals(5.0, sellerRatings.averageScore)

            // 5. OMS: Atomic order creation (merging duplicate productId) + full lifecycle + RMS
            val createOrderRes = client.post("/api/orders") {
                header(HttpHeaders.Authorization, "Bearer ${regAuth.token}")
                contentType(ContentType.Application.Json)
                setBody(
                    """
                    {
                        "items": [
                            {"productId": ${createdProd.productId}, "quantity": 1},
                            {"productId": ${createdProd.productId}, "quantity": 2}
                        ]
                    }
                    """.trimIndent()
                )
            }
            assertEquals(HttpStatusCode.Created, createOrderRes.status)
            val createdOrder = json.decodeFromString<OrderResponse>(createOrderRes.bodyAsText()).order
            assertEquals("pending_payment", createdOrder.status)
            assertEquals(1, createdOrder.items.size)
            assertEquals(3, createdOrder.items.first().quantity)
            assertEquals(241.5, createdOrder.totalAmount)

            // Verify stock dropped from 5 to 2
            val afterOrderProd = json.decodeFromString<ProductDetailResponse>(
                client.get("/api/catalog/products/${createdProd.productId}").bodyAsText()
            ).product
            assertEquals(2, afterOrderProd.stock)

            // Insufficient stock fails with 409 and preserves stock = 2
            val overOrderRes = client.post("/api/orders") {
                header(HttpHeaders.Authorization, "Bearer ${regAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"items":[{"productId":${createdProd.productId},"quantity":3}]}""")
            }
            assertEquals(HttpStatusCode.Conflict, overOrderRes.status)

            // Pay -> Deliver -> Complete -> Rate (and duplicate rate = 409)
            assertEquals(
                HttpStatusCode.OK,
                client.post("/api/orders/${createdOrder.orderId}/pay") {
                    header(HttpHeaders.Authorization, "Bearer ${regAuth.token}")
                }.status
            )
            assertEquals(
                HttpStatusCode.OK,
                client.post("/api/orders/${createdOrder.orderId}/deliver") {
                    header(HttpHeaders.Authorization, "Bearer ${seller1Auth.token}")
                }.status
            )
            assertEquals(
                HttpStatusCode.OK,
                client.post("/api/orders/${createdOrder.orderId}/complete") {
                    header(HttpHeaders.Authorization, "Bearer ${regAuth.token}")
                }.status
            )

            val rateRes = client.post("/api/orders/${createdOrder.orderId}/rating") {
                header(HttpHeaders.Authorization, "Bearer ${regAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"score":4,"comment":"交易順利"}""")
            }
            assertEquals(HttpStatusCode.Created, rateRes.status)
            val ratingBody = json.decodeFromString<RatingResponse>(rateRes.bodyAsText())
            assertEquals(4, ratingBody.rating.score)

            val dupRateRes = client.post("/api/orders/${createdOrder.orderId}/rating") {
                header(HttpHeaders.Authorization, "Bearer ${regAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"score":5,"comment":"重複評價"}""")
            }
            assertEquals(HttpStatusCode.Conflict, dupRateRes.status)

            // Cancel order & verify stock restocked once only
            val cancelableOrder = json.decodeFromString<OrderResponse>(
                client.post("/api/orders") {
                    header(HttpHeaders.Authorization, "Bearer ${regAuth.token}")
                    contentType(ContentType.Application.Json)
                    setBody("""{"items":[{"productId":${createdProd.productId},"quantity":2}]}""")
                }.bodyAsText()
            ).order
            assertEquals(
                0,
                json.decodeFromString<ProductDetailResponse>(
                    client.get("/api/catalog/products/${createdProd.productId}").bodyAsText()
                ).product.stock
            )

            val cancelRes = client.post("/api/orders/${cancelableOrder.orderId}/cancel") {
                header(HttpHeaders.Authorization, "Bearer ${regAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"reason":"買錯數量"}""")
            }
            assertEquals(HttpStatusCode.OK, cancelRes.status)
            assertEquals(
                2,
                json.decodeFromString<ProductDetailResponse>(
                    client.get("/api/catalog/products/${createdProd.productId}").bodyAsText()
                ).product.stock
            )

            // Second cancel returns 409 and does NOT double-restock
            val secondCancelRes = client.post("/api/orders/${cancelableOrder.orderId}/cancel") {
                header(HttpHeaders.Authorization, "Bearer ${regAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"reason":"再次取消"}""")
            }
            assertEquals(HttpStatusCode.Conflict, secondCancelRes.status)
            assertEquals(
                2,
                json.decodeFromString<ProductDetailResponse>(
                    client.get("/api/catalog/products/${createdProd.productId}").bodyAsText()
                ).product.stock
            )

            // Suspended user can still finish existing order #3 (Player01 delivers -> Suspended1 completes)
            val deliverOrder3 = client.post("/api/orders/3/deliver") {
                header(HttpHeaders.Authorization, "Bearer ${seller1Auth.token}")
            }
            assertEquals(HttpStatusCode.OK, deliverOrder3.status)
            val completeOrder3 = client.post("/api/orders/3/complete") {
                header(HttpHeaders.Authorization, "Bearer ${suspendedAuth.token}")
            }
            assertEquals(HttpStatusCode.OK, completeOrder3.status)

            // 6. ADMS: Non-admin rejected; admin lists users/products/orders, blocks product, suspends user immediately
            assertEquals(
                HttpStatusCode.Forbidden,
                client.get("/api/admin/users") {
                    header(HttpHeaders.Authorization, "Bearer ${buyer1Auth.token}")
                }.status
            )

            val adminUsersRes = client.get("/api/admin/users") {
                header(HttpHeaders.Authorization, "Bearer ${adminAuth.token}")
            }
            assertEquals(HttpStatusCode.OK, adminUsersRes.status)
            assertEquals(7, json.decodeFromString<AdminUsersResponse>(adminUsersRes.bodyAsText()).users.size)

            // Self-suspension prevented
            assertEquals(
                HttpStatusCode.BadRequest,
                client.patch("/api/admin/users/${adminAuth.user.userId}/status") {
                    header(HttpHeaders.Authorization, "Bearer ${adminAuth.token}")
                    contentType(ContentType.Application.Json)
                    setBody("""{"accountStatus":"suspended"}""")
                }.status
            )

            // Suspend NewUser01 -> immediate effect on next JWT-authenticated request
            val suspendRes = client.patch("/api/admin/users/${regAuth.user.userId}/status") {
                header(HttpHeaders.Authorization, "Bearer ${adminAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"accountStatus":"suspended"}""")
            }
            assertEquals(HttpStatusCode.OK, suspendRes.status)

            val blockedOrderAttempt = client.post("/api/orders") {
                header(HttpHeaders.Authorization, "Bearer ${regAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"items":[{"productId":${createdProd.productId},"quantity":1}]}""")
            }
            assertEquals(HttpStatusCode.Forbidden, blockedOrderAttempt.status)

            // Admin blocks product
            val blockProdRes = client.post("/api/admin/products/${createdProd.productId}/block") {
                header(HttpHeaders.Authorization, "Bearer ${adminAuth.token}")
            }
            assertEquals(HttpStatusCode.OK, blockProdRes.status)
            assertEquals(
                "blocked",
                json.decodeFromString<ProductSummaryResponse>(blockProdRes.bodyAsText()).product.status
            )

            // Admin reads orders
            val adminOrdersRes = client.get("/api/admin/orders") {
                header(HttpHeaders.Authorization, "Bearer ${adminAuth.token}")
            }
            assertEquals(HttpStatusCode.OK, adminOrdersRes.status)
            assertTrue(json.decodeFromString<OrderListResponse>(adminOrdersRes.bodyAsText()).orders.size >= 7)
        }
    }

    @Test
    fun `account profile update and password change workflow`() = withSeededPostgres { pg ->
        testApplication {
            application {
                configureGameTrade(testConfig(), pg.postgresDatabase)
            }

            val buyerAuth = client.login("Buyer01")

            // Invalid profile inputs -> 400
            val shortUsernameRes = client.put("/api/account/profile") {
                header(HttpHeaders.Authorization, "Bearer ${buyerAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"username":"A","email":"buyer01@example.com"}""")
            }
            assertEquals(HttpStatusCode.BadRequest, shortUsernameRes.status)

            val invalidEmailRes = client.put("/api/account/profile") {
                header(HttpHeaders.Authorization, "Bearer ${buyerAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"username":"Buyer01New","email":"invalid-email"}""")
            }
            assertEquals(HttpStatusCode.BadRequest, invalidEmailRes.status)

            // Valid profile update -> 200 with trimmed username & lowercased email
            val updateProfileRes = client.put("/api/account/profile") {
                header(HttpHeaders.Authorization, "Bearer ${buyerAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"username":" Buyer01Updated ","email":" Buyer01.Updated@Example.COM "}""")
            }
            assertEquals(HttpStatusCode.OK, updateProfileRes.status)
            val updatedUser = json.decodeFromString<UserResponse>(updateProfileRes.bodyAsText()).user
            assertEquals("Buyer01Updated", updatedUser.username)
            assertEquals("buyer01.updated@example.com", updatedUser.email)

            // Verify persisted via /api/auth/me
            val meRes = client.get("/api/auth/me") {
                header(HttpHeaders.Authorization, "Bearer ${buyerAuth.token}")
            }
            assertEquals(HttpStatusCode.OK, meRes.status)
            val meUser = json.decodeFromString<UserResponse>(meRes.bodyAsText()).user
            assertEquals("Buyer01Updated", meUser.username)
            assertEquals("buyer01.updated@example.com", meUser.email)

            // Duplicate username -> 409 Conflict
            val dupUsernameRes = client.put("/api/account/profile") {
                header(HttpHeaders.Authorization, "Bearer ${buyerAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"username":"Player01","email":"buyer01.updated@example.com"}""")
            }
            assertEquals(HttpStatusCode.Conflict, dupUsernameRes.status)
            assertTrue(dupUsernameRes.bodyAsText().contains("此帳號名稱或 Email 已被其他會員使用"))

            // Duplicate email -> 409 Conflict
            val dupEmailRes = client.put("/api/account/profile") {
                header(HttpHeaders.Authorization, "Bearer ${buyerAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"username":"Buyer01Updated","email":"ADMIN@GAMETRADE.LOCAL"}""")
            }
            assertEquals(HttpStatusCode.Conflict, dupEmailRes.status)
            assertTrue(dupEmailRes.bodyAsText().contains("此帳號名稱或 Email 已被其他會員使用"))

            // Change password: wrong current password -> 400
            val wrongPwdRes = client.put("/api/account/password") {
                header(HttpHeaders.Authorization, "Bearer ${buyerAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"currentPassword":"wrongpassword","newPassword":"newpassword123"}""")
            }
            assertEquals(HttpStatusCode.BadRequest, wrongPwdRes.status)
            assertTrue(wrongPwdRes.bodyAsText().contains("目前密碼不正確"))

            // Change password: too short new password -> 400
            val shortPwdRes = client.put("/api/account/password") {
                header(HttpHeaders.Authorization, "Bearer ${buyerAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"currentPassword":"password123","newPassword":"12345"}""")
            }
            assertEquals(HttpStatusCode.BadRequest, shortPwdRes.status)
            assertTrue(shortPwdRes.bodyAsText().contains("新密碼長度至少需 6 個字元"))

            // Change password: same as current password -> 400
            val samePwdRes = client.put("/api/account/password") {
                header(HttpHeaders.Authorization, "Bearer ${buyerAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"currentPassword":"password123","newPassword":"password123"}""")
            }
            assertEquals(HttpStatusCode.BadRequest, samePwdRes.status)
            assertTrue(samePwdRes.bodyAsText().contains("新密碼不可與目前密碼相同"))

            // Obtain a second concurrent session token before changing password
            val secondSessionBeforeChange = client.login("Buyer01Updated", "password123")

            // Change password: valid -> 200 OK with rotated token
            val changePwdRes = client.put("/api/account/password") {
                header(HttpHeaders.Authorization, "Bearer ${buyerAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"currentPassword":"password123","newPassword":"newSecurePass99"}""")
            }
            assertEquals(HttpStatusCode.OK, changePwdRes.status)
            val changePwdPayload = json.decodeFromString<ChangePasswordResponse>(changePwdRes.bodyAsText())
            assertTrue(changePwdPayload.ok)
            assertTrue(changePwdPayload.token.isNotBlank())

            // Both old session tokens are immediately rejected (401) after password change
            assertEquals(
                HttpStatusCode.Unauthorized,
                client.get("/api/auth/me") {
                    header(HttpHeaders.Authorization, "Bearer ${buyerAuth.token}")
                }.status,
            )
            assertEquals(
                HttpStatusCode.Unauthorized,
                client.get("/api/auth/me") {
                    header(HttpHeaders.Authorization, "Bearer ${secondSessionBeforeChange.token}")
                }.status,
            )

            // Rotated token returned from password change works immediately (200)
            assertEquals(
                HttpStatusCode.OK,
                client.get("/api/auth/me") {
                    header(HttpHeaders.Authorization, "Bearer ${changePwdPayload.token}")
                }.status,
            )

            // Logout immediately revokes the active token server-side
            val logoutRes = client.post("/api/auth/logout") {
                header(HttpHeaders.Authorization, "Bearer ${changePwdPayload.token}")
            }
            assertEquals(HttpStatusCode.OK, logoutRes.status)
            assertEquals(
                HttpStatusCode.Unauthorized,
                client.get("/api/auth/me") {
                    header(HttpHeaders.Authorization, "Bearer ${changePwdPayload.token}")
                }.status,
            )

            // Old password no longer works
            val oldPwdLoginRes = client.post("/api/auth/login") {
                contentType(ContentType.Application.Json)
                setBody("""{"identifier":"Buyer01Updated","password":"password123"}""")
            }
            assertEquals(HttpStatusCode.Unauthorized, oldPwdLoginRes.status)

            // New password works for login
            val newPwdLogin = client.login("Buyer01Updated", "newSecurePass99")
            assertEquals("Buyer01Updated", newPwdLogin.user.username)
            assertEquals("buyer01.updated@example.com", newPwdLogin.user.email)

            // Suspended user can also update their own profile
            val suspendedAuth = client.login("Suspended1")
            val suspendedUpdateRes = client.put("/api/account/profile") {
                header(HttpHeaders.Authorization, "Bearer ${suspendedAuth.token}")
                contentType(ContentType.Application.Json)
                setBody("""{"username":"Suspended1Renamed","email":"suspended1.renamed@example.com"}""")
            }
            assertEquals(HttpStatusCode.OK, suspendedUpdateRes.status)
            val suspendedUpdated = json.decodeFromString<UserResponse>(suspendedUpdateRes.bodyAsText()).user
            assertEquals("Suspended1Renamed", suspendedUpdated.username)
            assertEquals("suspended1.renamed@example.com", suspendedUpdated.email)
        }
    }
}
