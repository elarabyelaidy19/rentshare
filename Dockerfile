FROM node:22-alpine
RUN apk add --no-cache su-exec tini
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
WORKDIR /app
COPY package.json server.js ./
COPY lib ./lib
COPY public ./public
COPY data/seed.json data/meta.json data/metro.json ./data/
RUN mkdir -p /data && chown -R node:node /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["sh", "-c", "chown -R node:node \"$DATA_DIR\" && exec su-exec node node server.js"]
