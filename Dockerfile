FROM node:24-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

RUN mkdir -p /app/data

ENV PORT=4000
ENV YOSELL_DB_PATH=/app/data/yosell.db

EXPOSE 4000

CMD ["npm", "start"]
