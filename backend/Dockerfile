# ============ Build stage ============
FROM maven:3.9-eclipse-temurin-21 AS builder
WORKDIR /build

# 先拷 pom 拉依赖，利用 layer 缓存
COPY pom.xml ./
RUN mvn -B -q dependency:go-offline

# 再拷源码打包
COPY src ./src
RUN mvn -B -q clean package -DskipTests \
    && cp target/*.jar app.jar

# ============ Runtime stage ============
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk add --no-cache tzdata busybox-extras \
    && cp /usr/share/zoneinfo/Asia/Shanghai /etc/localtime \
    && echo "Asia/Shanghai" > /etc/timezone \
    && addgroup -S app && adduser -S app -G app

COPY --from=builder /build/app.jar /app/app.jar
RUN chown -R app:app /app

USER app
EXPOSE 8080

# 容器内 JVM 默认值；可在 compose 里通过 JAVA_OPTS 覆盖
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75.0 -XX:+UseG1GC -XX:+ExitOnOutOfMemoryError"

# 项目未引入 actuator，用 TCP 端口探活（busybox-extras 里的 nc）
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=5 \
  CMD nc -z localhost 8080 || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -Djava.security.egd=file:/dev/./urandom -jar /app/app.jar"]
