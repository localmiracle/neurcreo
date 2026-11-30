FROM node:24-bookworm-slim
WORKDIR /srv/studio
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && mkdir -p .local/assets && chown -R node:node .next .local
USER node
EXPOSE 3000
CMD ["npm","start","--","--hostname","0.0.0.0"]
