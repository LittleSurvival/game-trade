plugins {
    kotlin("jvm") version "2.1.20"
    kotlin("plugin.serialization") version "2.1.20"
    application
}

group = "com.gametrade"
version = "1.0.0"

application {
    mainClass.set("com.gametrade.ApplicationKt")
}

repositories {
    mavenCentral()
}

val ktorVersion = "3.1.2"
val logbackVersion = "1.5.18"
val postgresVersion = "42.7.5"
val hikariVersion = "6.3.0"
val bcryptVersion = "0.10.2"
val embeddedPostgresVersion = "2.1.0"

dependencies {
    implementation("io.ktor:ktor-server-core-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-netty-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-content-negotiation-jvm:$ktorVersion")
    implementation("io.ktor:ktor-serialization-kotlinx-json-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-auth-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-auth-jwt-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-cors-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-status-pages-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-call-logging-jvm:$ktorVersion")

    implementation("org.postgresql:postgresql:$postgresVersion")
    implementation("com.zaxxer:HikariCP:$hikariVersion")
    implementation("at.favre.lib:bcrypt:$bcryptVersion")
    implementation("ch.qos.logback:logback-classic:$logbackVersion")

    testImplementation(kotlin("test"))
    testImplementation("io.ktor:ktor-server-test-host-jvm:$ktorVersion")
    testImplementation("io.zonky.test:embedded-postgres:$embeddedPostgresVersion")
}

kotlin {
    jvmToolchain(21)
}

tasks.test {
    useJUnitPlatform()
}

tasks.register<JavaExec>("runLocal") {
    group = "application"
    description = "Run Ktor API locally with an embedded PostgreSQL instance (no Docker required)."
    classpath = sourceSets.test.get().runtimeClasspath
    mainClass.set("com.gametrade.LocalDevServerKt")
}
