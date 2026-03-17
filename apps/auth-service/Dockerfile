FROM node:20-alpine
WORKDIR /app
COPY package.json ./
COPY apps/auth-service/package.json apps/auth-service/package.json
RUN npm install
COPY apps/auth-service apps/auth-service
WORKDIR /app/apps/auth-service
EXPOSE 4001
CMD ["npm", "start"]

