FROM gradle:8.14.3-jdk21-alpine AS builder
WORKDIR /app

COPY build.gradle.kts settings.gradle.kts gradle.properties ./
COPY gradle ./gradle
COPY gradlew ./
RUN chmod +x gradlew && ./gradlew dependencies --no-daemon || true

COPY src ./src
RUN ./gradlew installDist --no-daemon -x test

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

COPY --from=builder /app/build/install/gametrade-api /app

EXPOSE 8080
ENV PORT=8080

CMD ["/app/bin/gametrade-api"]
