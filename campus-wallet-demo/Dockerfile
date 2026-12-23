# Build stage
FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Build the application
RUN npm run build

# Production stage
FROM nginx:alpine

RUN apk add --no-cache openssl

# Copy built assets
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# The nginx image runs these scripts before it starts
COPY docker/40-certificates.sh /docker-entrypoint.d/
RUN chmod +x /docker-entrypoint.d/40-certificates.sh

EXPOSE 80 443

CMD ["nginx", "-g", "daemon off;"]
