FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p data && chown node data
VOLUME /app/data
ENV HOST=0.0.0.0 PORT=8000
EXPOSE 8000
USER node
CMD ["node", "serve.mjs"]
