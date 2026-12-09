FROM node:current-alpine AS deps

WORKDIR /app

COPY package*.json ./
RUN npm ci

FROM node:current-alpine AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG VITE_API_URL
ARG VITE_APP_NAME
ARG HRIS_BUILD_ID=manual

ENV VITE_API_URL=$VITE_API_URL
ENV VITE_APP_NAME=$VITE_APP_NAME
ENV HRIS_BUILD_ID=$HRIS_BUILD_ID

RUN node --test build-tools/production-assets-check.mjs && npm run build && node build-tools/verify-dist.mjs

FROM nginx:alpine AS runner

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY build-tools/smoke-nginx.sh /tmp/smoke-nginx.sh
RUN sh /tmp/smoke-nginx.sh && rm /tmp/smoke-nginx.sh

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
