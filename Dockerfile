FROM node:24-bookworm-slim
WORKDIR /opt/nexora
COPY --chown=node:node runtime ./runtime
COPY --chown=node:node migrations ./migrations
COPY --chown=node:node dist ./dist
RUN mkdir data backups && chown node:node data backups
USER node
ENV HOST=0.0.0.0 PORT=4317
EXPOSE 4317
CMD ["node","runtime/index.mjs"]
