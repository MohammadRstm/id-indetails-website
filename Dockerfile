# The website as a container: built with Node, served by an unprivileged nginx on port 8080.
#
#   check    type-checks, lints and runs the unit tests (CI builds this stage; nothing from it is kept)
#   runtime  the static build behind nginx (deploy/nginx.conf), which also proxies the public website API and puts
#            each page's own tags and text into it (deploy/page.js, with nginx's JavaScript module)
#
# Build: docker build -t id-indetails-website .
# Run:   docker run --rm -p 8080:8080 --read-only --tmpfs /tmp id-indetails-website

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS check
COPY . .
RUN npm run typecheck && npm run lint && npm test

FROM deps AS build
COPY . .
# Where the browser calls the API; empty keeps the same-origin default (/api/public/website, proxied by nginx).
ARG VITE_API_BASE_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
# The Google Analytics measurement ID (G-…), given only by the Publish workflow: empty, nothing is tracked.
ARG VITE_GA_MEASUREMENT_ID=
ENV VITE_GA_MEASUREMENT_ID=${VITE_GA_MEASUREMENT_ID}
RUN npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
# The base image can trail security fixes by days, so the packages with fixed high-severity CVEs are upgraded until it
# ships them, as the internal app's image does. Only those: a full upgrade could replace nginx.org's nginx with Alpine's.
#   From Alpine: pcre2 (CVE-2026-103111), brotli-libs (CVE-2026-111497), curl and libcurl (CVE-2026-92392), libexpat
#   (CVE-2026-113351, CVE-2026-117610, CVE-2026-118370), zlib (CVE-2026-85091), busybox and ssl_client (CVE-2026-140044),
#   OpenSSL (CVE-2026-107494, CVE-2026-124709), libxml2 (CVE-2026-11979), libxslt (CVE-2026-125350), musl
#   (CVE-2026-107891). The newer fixes are asked for by version, so a cached layer can't keep an older one.
#   From nginx.org, the repository the image installed nginx from: nginx and its modules at 1.30.9 (CVE-2026-113425,
#   CVE-2026-118899, CVE-2026-121810, CVE-2026-123007, CVE-2026-123633 and CVE-2026-123634, which is in the resolver
#   deploy/nginx.conf uses).
#   The image pins its nginx version and drops nginx.org's signing key, so the key is copied in for this step and checked
#   against the SHA-512 nginx's own images use (nginx.org stopped serving it on 22 November 2026).
# The image ships nginx's JavaScript module (njs) unloaded; deploy/page.js needs it. Then back to the image's unprivileged
# user.
USER root
COPY deploy/nginx_signing.rsa.pub /etc/apk/keys/nginx_signing.rsa.pub
RUN apk upgrade --no-cache pcre2 brotli-libs curl libcurl libexpat zlib \
    && apk add --no-cache --upgrade "busybox>=1.37.0-r32" "busybox-binsh>=1.37.0-r32" "ssl_client>=1.37.0-r32" \
        "libssl3>=3.5.10-r0" "libcrypto3>=3.5.10-r0" "libxml2>=2.13.9-r5" "libxslt>=1.1.43-r4" \
        "musl>=1.2.6-r3" "musl-utils>=1.2.6-r3" \
    && echo "e09fa32f0a0eab2b879ccbbc4d0e4fb9751486eedda75e35fac65802cc9faa266425edf83e261137a2f4d16281ce2c1a5f4502930fe75154723da014214f0655 */etc/apk/keys/nginx_signing.rsa.pub" | sha512sum -c - \
    && apk add --no-cache -X "https://nginx.org/packages/alpine/v$(cut -d. -f1,2 /etc/alpine-release)/main" \
        "nginx=~1.30.9" $(apk info | grep '^nginx-module-' | sed 's/$/=~1.30.9/') \
    && rm -f /etc/apk/keys/nginx_signing.rsa.pub \
    && nginx -v 2>&1 | grep -q 'nginx/1.30.9' \
    && sed -i '1i load_module modules/ngx_http_js_module.so;' /etc/nginx/nginx.conf
USER 101
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/page.js /etc/nginx/njs/page.js
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
