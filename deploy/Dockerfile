# syntax=docker/dockerfile:1
# The gallery and the web server in front of the registry. Build from the repository root:
#   docker build -f deploy/Dockerfile -t vela-packages-web .

FROM --platform=$BUILDPLATFORM node:24.24.0-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
# No dependency needs its install script, and not running them keeps a compromised one out of the build.
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY angular.json tsconfig.json tsconfig.app.json ./
COPY public ./public
COPY src ./src
COPY scripts/prepare-vps.mjs scripts/preload.mjs ./scripts/
RUN npm run build:vps && node scripts/prepare-vps.mjs dist/vela-gallery/browser

FROM caddy:2.11.9-alpine
# Docker lets any user open ports 80 and 443 inside the container, so Caddy needs neither root nor a capability.
RUN setcap -r /usr/bin/caddy && chown -R 1000:1000 /data /config
COPY --from=build /app/dist/vela-gallery/browser /srv
COPY deploy/caddy/Caddyfile /etc/caddy/Caddyfile
USER 1000:1000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --start-interval=1s CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:2020/"]
