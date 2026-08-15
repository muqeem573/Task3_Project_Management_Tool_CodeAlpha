FROM node:18-alpine
WORKDIR /usr/src/app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY src ./src
ENV PORT=5003
EXPOSE 5003
CMD ["node", "src/server.js"]
