package com.gametrade.config

data class AppConfig(
    val port: Int,
    val databaseUrl: String,
    val databaseUser: String,
    val databasePassword: String,
    val jwtSecret: String,
    val jwtIssuer: String,
    val jwtAudience: String,
    val jwtExpirationMs: Long,
    val corsOrigins: List<String>,
) {
    companion object {
        fun fromEnv(env: Map<String, String> = System.getenv()): AppConfig {
            val port = env["PORT"]?.toIntOrNull() ?: 8080
            val databaseUrl = env["DATABASE_URL"]
                ?: "jdbc:postgresql://localhost:5432/gametrade"
            val databaseUser = env["DATABASE_USER"] ?: "gametrade"
            val databasePassword = env["DATABASE_PASSWORD"] ?: "gametrade_dev_password"
            val jwtSecret = env["JWT_SECRET"]
                ?: "dev-gametrade-secret-change-in-production-32chars"
            val jwtIssuer = env["JWT_ISSUER"] ?: "gametrade-api"
            val jwtAudience = env["JWT_AUDIENCE"] ?: "gametrade-client"
            val jwtExpirationMs = env["JWT_EXPIRATION_MS"]?.toLongOrNull()
                ?: (7L * 24 * 60 * 60 * 1000)
            val corsOrigins = (env["CORS_ORIGINS"] ?: "http://localhost:5173")
                .split(",")
                .map { it.trim() }
                .filter { it.isNotEmpty() }

            return AppConfig(
                port = port,
                databaseUrl = databaseUrl,
                databaseUser = databaseUser,
                databasePassword = databasePassword,
                jwtSecret = jwtSecret,
                jwtIssuer = jwtIssuer,
                jwtAudience = jwtAudience,
                jwtExpirationMs = jwtExpirationMs,
                corsOrigins = corsOrigins,
            )
        }
    }
}
