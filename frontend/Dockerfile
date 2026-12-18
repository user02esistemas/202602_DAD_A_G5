# ============================================================
#  ERP Foto Arte — frontend (React + Vite)
#  Compila con Node y sirve los estáticos con Nginx
# ============================================================

# ── 1. Compilar ────────────────────────────────────────────
FROM node:20-alpine AS build
WORKDIR /app

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

# ── 2. Servir ──────────────────────────────────────────────
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
