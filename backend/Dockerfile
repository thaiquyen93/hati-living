FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app

COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN chmod +x mvnw && ./mvnw dependency:go-offline -B

COPY src src
RUN ./mvnw package -DskipTests -B

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN addgroup -S hati && adduser -S hati -G hati \
  && mkdir -p /app/data/media \
  && chown -R hati:hati /app/data

COPY --from=build /app/target/hati-backend-1.0.0.jar /app/app.jar

USER hati
EXPOSE 8080
ENV PORT=8080 \
    STORAGE_LOCAL_DIR=/app/data/media

ENTRYPOINT ["java", "-XX:+UseContainerSupport", "-XX:MaxRAMPercentage=75.0", "-jar", "/app/app.jar"]
