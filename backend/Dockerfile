# ============================================================
#  ERP Foto Arte — backend (Spring Boot / Java 21)
#  Multi-stage: compila con Maven, ejecuta con JRE
# ============================================================

# ── 1. Compilar ────────────────────────────────────────────
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app

# Primero solo el pom → la caché de dependencias no se invalida
# cada vez que cambia una línea de código
COPY pom.xml .
RUN mvn -q -B -DskipTests dependency:go-offline

COPY src ./src
RUN mvn -q -B -DskipTests package

# ── 2. Ejecutar ────────────────────────────────────────────
FROM eclipse-temurin:21-jre
WORKDIR /app

RUN addgroup --system app \
    && adduser --system --ingroup app app \
    && install -d -o app -g app /datos/fotoarte /datos/fotoarte/galerias

COPY --from=build /app/target/*.jar app.jar

USER app
EXPOSE 8082

ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
