FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm install --no-save tsx
COPY server ./server
ENV NODE_ENV=production PORT=2567
EXPOSE 2567
CMD ["node", "--import", "tsx", "server/index.ts"]
