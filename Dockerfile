# 构建阶段：用仓库里的资源数据生成 site/data.json
FROM node:22-alpine AS builder
WORKDIR /app
COPY resources/ ./resources/
COPY reports/ ./reports/
COPY scripts/build-site.mjs ./scripts/build-site.mjs
RUN node scripts/build-site.mjs

# 运行阶段：纯静态站点，用 nginx 提供服务
FROM nginx:1.27-alpine
COPY site/ /usr/share/nginx/html/
COPY --from=builder /app/site/data.json /usr/share/nginx/html/data.json
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
