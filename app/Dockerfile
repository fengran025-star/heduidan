FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node package.json server.mjs ./
COPY --chown=node:node lib ./lib
COPY --chown=node:node public ./public
ENV HOST=0.0.0.0 PORT=8080
USER node
EXPOSE 8080
CMD ["node","server.mjs"]
