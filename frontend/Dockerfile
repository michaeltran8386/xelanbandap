# Build context: repository root (frontend imports ../shared)
FROM node:24-alpine AS build

WORKDIR /app
# Root deps provide `zod` for shared/ sources
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

WORKDIR /app
COPY shared ./shared
COPY frontend ./frontend

WORKDIR /app/frontend
# Unit tests are not shipped, and their test-only deps (vitest, @testing-library/*)
# are not declared in frontend/package.json, so they would break `tsc` here.
RUN rm -rf src/__tests__
# Use the real backend instead of the in-browser mock store
ARG VITE_USE_MOCK_API=false
ENV VITE_USE_MOCK_API=${VITE_USE_MOCK_API}
# Shows the demo account buttons (shared demo password) on the login page. Off for real deployments.
ARG VITE_SHOW_DEMO_LOGINS=false
ENV VITE_SHOW_DEMO_LOGINS=${VITE_SHOW_DEMO_LOGINS}
RUN npm run build

FROM nginx:1.27-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
