# Linux 服务器部署指南

面向单台 Linux 服务器（Ubuntu 22.04+ / Debian 12+ / CentOS Stream / Rocky 9 等）的 docker compose 部署流程。

## 1. 服务器准备

```bash
# 安装 Docker（官方一键脚本，国内可换成阿里云镜像）
curl -fsSL https://get.docker.com | sh
sudo systemctl enable --now docker

# 把当前用户加入 docker 组（免 sudo）
sudo usermod -aG docker "$USER" && newgrp docker

# 验证
docker --version && docker compose version
```

防火墙放行你打算暴露的端口。直暴露 compose 用 80，用宿主 nginx 反代用 80/443：

```bash
# Ubuntu/Debian (ufw)
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable

# CentOS/Rocky (firewalld)
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-service=https
sudo firewall-cmd --reload
```

## 2. 拉代码 + 配 .env

```bash
git clone <你的仓库地址> notepia && cd notepia
cp .env.example .env
```

**`.env` 必须改的项**：

| 变量 | 说明 |
|---|---|
| `MYSQL_ROOT_PASSWORD` | 强密码 |
| `REDIS_PASSWORD` | 强密码 |
| `JWT_ADMIN_SECRET` / `JWT_USER_SECRET` | **≥ 32 字节随机串**，下面有生成命令 |
| `AI_API_KEY` | 通义千问 / OpenAI 兼容 key（不用 AI 可留空） |
| `MAIL_USERNAME` / `MAIL_PASSWORD` | 发邮件用 |
| `OAUTH_FRONTEND_CALLBACK_URL` | `http://你的域名/oauth/callback` |
| `GITHUB_REDIRECT_URI` | `http://你的域名/api/oauth/callback/github` |
| `GITHUB_CLIENT_ID/SECRET` | GitHub OAuth App 配出来的 |

生成 JWT 密钥：

```bash
openssl rand -base64 48     # 各跑一次，分别填到 admin / user 的 secret
```

收紧 `.env` 权限：

```bash
chmod 600 .env
```

## 3. 启动

### 方案 A：直接对外暴露 80（最简单，无 HTTPS）

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f backend
```

访问 `http://服务器IP/`。

### 方案 B：宿主机 nginx 反代 + HTTPS（推荐）

`docker-compose.prod.yml` 已经把前端只绑到 `127.0.0.1:8088`。再装宿主机 nginx + certbot：

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

宿主机 nginx 配置示例 `/etc/nginx/sites-available/notepia.conf`：

```nginx
server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    client_max_body_size 100m;

    location / {
        proxy_pass http://127.0.0.1:8088;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade           $http_upgrade;
        proxy_set_header Connection        "upgrade";

        # AI 流式接口
        proxy_buffering         off;
        proxy_request_buffering off;
        proxy_read_timeout      600s;
    }
}
```

签证书：

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
sudo ln -s /etc/nginx/sites-available/notepia.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d your-domain.com
```

记得回 `.env` 把 `OAUTH_FRONTEND_CALLBACK_URL`、`GITHUB_REDIRECT_URI` 改成 `https://your-domain.com/...`，并到 GitHub OAuth App 设置同步更新，然后 `docker compose up -d` 重启 backend。

## 4. 日常维护

```bash
docker compose ps                    # 看状态
docker compose logs -f backend       # 实时日志
docker compose restart backend       # 重启单个服务
docker compose pull && docker compose up -d --build   # 更新
docker compose down                  # 停（数据保留）
docker compose down -v               # 停 + 清掉数据卷（小心）
```

数据库备份：

```bash
# 备份
docker compose exec mysql mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" notes \
  | gzip > "backup-$(date +%F).sql.gz"

# 还原
gunzip < backup-2026-06-01.sql.gz \
  | docker compose exec -T mysql mysql -uroot -p"$MYSQL_ROOT_PASSWORD" notes
```

## 5. 常见排错

- `JWT_ADMIN_SECRET 必须设置` → `.env` 没填或 compose 没读到，确认 `.env` 在 compose 文件同目录。
- `Communications link failure` → MySQL 未就绪；compose 已设了 `service_healthy` 依赖，多等 30s 再看 `docker compose logs mysql`。
- 前端访问 `/api/...` 502 → `docker compose logs backend` 看启动是否完成；backend 容器 `expose:8080` 不会暴露到宿主机，前端走 docker 内网名 `backend:8080`。
- Flyway 报 baseline 失败 → 现有数据库有表但 Flyway 历史空：`docker compose exec mysql mysql -uroot -p$MYSQL_ROOT_PASSWORD notes -e "DROP TABLE flyway_schema_history;"` 后重启 backend；或干脆 `docker compose down -v` 重来。
- 镜像拉不动（国内）→ `/etc/docker/daemon.json` 加 registry mirror（如阿里云个人版），`sudo systemctl restart docker`。
- 端口 80 被占 → `sudo ss -tlnp | grep :80`，停掉占用方或改 `.env` 的 `FRONTEND_PORT`。

## 6. 资源占用参考

`docker-compose.prod.yml` 里设的 memory limit：mysql 768M / redis 320M / backend 1280M / frontend 128M，整体 ~2.5G。1 核 2G 的轻量服务器跑得动但比较紧；推荐 2 核 4G。
