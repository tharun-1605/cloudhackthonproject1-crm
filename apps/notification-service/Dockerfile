FROM node:20-alpine
WORKDIR /app
COPY package.json ./
COPY apps/notification-service/package.json apps/notification-service/package.json
RUN npm install
COPY apps/notification-service apps/notification-service
WORKDIR /app/apps/notification-service
EXPOSE 4003
CMD ["npm", "start"]

