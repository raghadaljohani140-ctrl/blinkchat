# BLINKCHAT needs Node only: no packages are installed, so nothing is fetched here except the base image.
FROM node:22-slim
ENV NODE_ENV=production
RUN mkdir /data && chown node:node /data
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY public ./public
USER node
VOLUME ["/data"]
EXPOSE 8097
CMD ["node", "--disable-warning=ExperimentalWarning", "--max-old-space-size=300", "server/index.js"]
