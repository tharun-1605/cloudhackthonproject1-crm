FROM node:20-alpine
WORKDIR /app
COPY package.json ./
COPY apps/crm-service/package.json apps/crm-service/package.json
RUN npm install
COPY apps/crm-service apps/crm-service
WORKDIR /app/apps/crm-service
EXPOSE 4002
CMD ["npm", "start"]

