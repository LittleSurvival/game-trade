package com.gametrade

import com.gametrade.config.AppConfig
import io.ktor.server.application.ApplicationStopped
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres
import java.nio.file.Files
import java.nio.file.Path

fun main() {
    val config = AppConfig.fromEnv()
    val pg = EmbeddedPostgres.builder().start()
    val dataSource = pg.postgresDatabase

    val dbDir = Path.of("..", "..", "database").toAbsolutePath().normalize()
    val schemaSql = Files.readString(dbDir.resolve("schema.sql"))
    val seedSql = Files.readString(dbDir.resolve("seed.sql"))

    dataSource.connection.use { conn ->
        conn.createStatement().use { stmt ->
            stmt.execute(schemaSql)
            stmt.execute(seedSql)
        }
    }

    println("============================================================")
    println("GameTrade Local Dev API ready at http://localhost:${config.port}")
    println("Embedded PostgreSQL running on localhost:${pg.port} (schema + seed loaded)")
    println("============================================================")

    embeddedServer(Netty, port = config.port, host = "0.0.0.0") {
        monitor.subscribe(ApplicationStopped) {
            pg.close()
        }
        configureGameTrade(config, dataSource)
    }.start(wait = true)
}
