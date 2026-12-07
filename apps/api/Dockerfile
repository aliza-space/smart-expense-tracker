FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN npm ci
COPY apps/api apps/api
RUN npm run db:generate -w @expense/api && npm run build -w @expense/api
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["npm", "start"]
