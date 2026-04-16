FROM node:24-alpine

WORKDIR /app

# Copy veeam-intelligence-mcp src directory (needed for imports during build)
COPY veeam-intelligence-mcp/src /app/veeam-intelligence-mcp/src

# Copy wrapper files (paths relative to build context which is repo root)
COPY wrapper/package*.json ./wrapper/
COPY wrapper/tsconfig.json ./wrapper/
COPY wrapper/esbuild.config.js ./wrapper/
COPY wrapper/src ./wrapper/src

# Install dependencies and build
WORKDIR /app/wrapper
RUN npm ci
RUN npm run build

# Runtime
EXPOSE 3000
ENV NODE_ENV=production

CMD ["node", "build/index.js"]
