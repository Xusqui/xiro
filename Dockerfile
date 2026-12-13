FROM node:24-alpine AS dependency-manifests

WORKDIR /manifests
COPY app/package.json app/package-lock.json ./
# Normaliza solo la versión del paquete raíz para reutilizar la capa de npm ci.
RUN node -e '\
    const fs = require("node:fs"); \
    for (const path of ["package.json", "package-lock.json"]) { \
      const manifest = JSON.parse(fs.readFileSync(path, "utf8")); \
      manifest.version = "0.0.0"; \
      if (manifest.packages?.[""]) manifest.packages[""].version = manifest.version; \
      fs.writeFileSync(path, JSON.stringify(manifest) + "\n"); \
    }'

# Etapa desechable: npm se usa aquí y no llega a la imagen final.
FROM node:24-alpine AS dependencies

# PM2 con versión fija: para actualizarlo, cambia la versión aquí.
ARG PM2_VERSION=7.1.4
RUN npm install -g --prefix /opt/pm2 pm2@${PM2_VERSION}

# Mantener la capa de npm ci cuando solo cambia la versión de XiRo!.
WORKDIR /usr/src/app
COPY --from=dependency-manifests /manifests/package.json /manifests/package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-alpine

# Crear usuario no-root al principio
RUN addgroup -g 1001 -S xiro && \
    adduser -u 1001 -S xiro -G xiro

# Parches de seguridad del sistema (p.ej. CVE-2026-34182 en openssl) y fuera los gestores de
# paquetes de la imagen base: en marcha no se usan y sus dependencias acumulan vulnerabilidades.
RUN apk upgrade --no-cache && \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
      /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*

# PM2 (bin/ y lib/node_modules/) en las rutas globales de Node
COPY --from=dependencies /opt/pm2/ /usr/local/

# Establecer directorio de trabajo y darle permisos al usuario xiro
WORKDIR /usr/src/app
RUN chown -R xiro:xiro /usr/src/app

USER xiro

# Dependencias de producción ya instaladas
COPY --from=dependencies --chown=xiro:xiro /usr/src/app/ ./

# Copiar el código fuente y los manifiestos con la versión real
COPY --chown=xiro:xiro app/ ./

ENV PM2_HOME=/tmp/.pm2

# Exponer el puerto
EXPOSE 3000

# Iniciar la aplicación
CMD ["sh", "-c", "pm2-runtime start ecosystem.config.js --env ${NODE_ENV:-production}"]
