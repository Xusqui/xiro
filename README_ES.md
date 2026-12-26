<div align="center">

  <img src="https://xiro.pro/images/banner-readme.svg" alt="XiRo!, quiz interactivo en tiempo real" width="100%">

  <br>

  <img src="https://xiro.pro/images/chamaleon/chamaleon.svg" alt="Mascota de XiRo!" width="130">

  <br>

  <img src="https://img.shields.io/badge/Node.js-24-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 24">
  <img src="https://img.shields.io/badge/PostgreSQL-15-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 15">
  <img src="https://img.shields.io/badge/Redis-8-DC382D?style=flat-square&logo=redis&logoColor=white" alt="Redis 8">
  <img src="https://img.shields.io/badge/Socket.IO-4-010101?style=flat-square&logo=socketdotio&logoColor=white" alt="Socket.IO 4">
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Compose">

  <br>

  > Plataforma autoalojable para partidas de preguntas en tiempo real · 13 tipos de pregunta · 4 modos de juego

  <br>

  <a href="https://xiro.pro">
    <img src="https://img.shields.io/badge/%F0%9F%8E%AE_%20PRU%C3%89BAME_EN_XIRO.PRO_%F0%9F%8E%AE-8AB817?style=for-the-badge&labelColor=8AB817&logoColor=white" alt="Pruébame en xiro.pro" height="55">
  </a>

  <sub>👆 <strong>Demo en vivo</strong> — ¡entra y juega ahora!</sub>

  <br><br>

  **[🚀 Instalación](#-instalación)** · [Características](#características) · [Tipos de pregunta](#tipos-de-pregunta) · [Modos de juego](#modos-de-juego) · [Administración](#administración) · [Copias de seguridad](#copias-de-seguridad)

</div>

> 📖 [Read in English](README.md)

---

## 🚀 Instalación

<img src="https://xiro.pro/images/chamaleon/worker.svg" alt="" width="100" align="right">

### Requisitos

- Un servidor **Linux**, un **NAS** o un **Mac**, con procesador AMD64 o ARM64 de 64 bits, **Docker** y **Docker Compose** 2.20 o posterior. En Mac, usa **Docker Desktop**.
- Un **dominio** que apunte a él (a XiRo! hay que entrar por `https://`)
- `curl` o `wget`. En el servidor o NAS, acceso por SSH con `sudo` o como root.

### Instalar con un comando

Por SSH, en el servidor o el NAS:

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh
```

Solo pregunta el dominio. Lo demás lo decide él:

| | |
|---|---|
| **HTTPS** | En un NAS Synology o QNAP, o si los puertos 80/443 ya están en uso: tu propio proxy inverso ([apartado siguiente](#si-usas-tu-propio-proxy-inverso)). Si no, el contenedor `caddy` consigue el certificado él solo (puertos **80** y **443** abiertos en el router) |
| **Carpeta** | `/volume1/docker/xiro` (Synology), `/share/Container/xiro` (QNAP), `/Users/Shared/xiro` (Mac) o `/opt/xiro` |
| **Antes de instalar** | Comprueba Docker, Compose, la arquitectura, la memoria, el disco, los puertos y que el dominio resuelva |
| **Al arrancar** | Espera a que todo responda; si algo falla, enseña el estado y los logs de cada servicio |

Opciones, detrás de `sudo sh -s --` (p. ej. `… | sudo sh -s -- --domain quiz.example.com --mode proxy`):

| Opción | Para qué |
|--------|----------|
| `--domain quiz.example.com` | No preguntar el dominio |
| `--mode caddy` o `--mode proxy` | Elegir tú cómo se sirve HTTPS. También cambia una instalación existente: actualiza `COMPOSE_PROFILES` en el `.env` y, con `proxy`, retira el contenedor de Caddy |
| `--dir /ruta` | Otra carpeta de instalación |
| `--version 3.22.4` | Una versión concreta en lugar de la última: la 3.21.0 o posterior (en ARM64, la 3.22.2 o posterior). Nunca vuelve a una versión anterior a la instalada |
| `--yes` | Sin preguntas (exige `--domain` en una instalación nueva) |

#### Ejemplos

**Sin Caddy**, por ejemplo cuando ya tienes un proxy inverso instalado en tu red. Después, configúralo como se explica en [Si usas tu propio proxy inverso](#si-usas-tu-propio-proxy-inverso):

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --mode proxy
```

**Con Caddy**, en un servidor sin otro servidor web. El dominio ya debe apuntar a él y los puertos 80 y 443 deben estar abiertos:

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --domain quiz.example.com --mode caddy
```

**En otra carpeta**, por ejemplo en el segundo volumen de un NAS Synology:

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --dir /volume2/docker/xiro --mode proxy
```

**Sin ninguna pregunta** (scripts, Ansible, cloud-init):

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --domain quiz.example.com --mode proxy --dir /srv/xiro --yes
```

**Pasar una instalación existente de Caddy a tu propio proxy.** Conserva tus datos y retira el contenedor de Caddy. Si instalaste en otra carpeta, añade el mismo `--dir` de entonces. Para volver atrás, usa `--mode caddy`:

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --mode proxy
```

**Una versión concreta** en lugar de la última. El botón **Actualizar**, o volver a ejecutar el instalador sin `--version`, la pasa a la última:

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --version 3.22.4 --mode proxy
```

**En un Mac**, con Docker Desktop arrancado y sin `sudo`:

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sh -s -- --mode proxy
```

**Sin `curl`**, solo con `wget`:

```bash
wget -qO- https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --mode proxy
```

Puedes leerlo antes de ejecutarlo, y hay otras formas de lanzarlo: ver [Desde dónde instalar](#desde-dónde-instalar).

Se puede repetir sin miedo: nunca toca los datos ni el `.env` (salvo `COMPOSE_PROFILES`, si pides otro `--mode`); repara o actualiza la plantilla (la anterior queda en `docker-compose.yml.anterior`) e instala la última versión de XiRo!, salvo que pidas otra con `--version`.

**No tienes que inventar ninguna contraseña ni clave**: la primera vez que arrancas XiRo! genera la contraseña de la base de datos, la de Redis, la clave de acceso (`JWT_SECRET`) y la del botón **Actualizar** (`UPDATER_TOKEN`) y las guarda en el volumen de Docker `xiro_secrets`. Incluye ese volumen en tus copias de seguridad y no lo borres nunca con `docker compose down -v`: sin él no se puede abrir la base de datos. Detalles en [docs/SECRETS.md](docs/SECRETS.md).

### Desde dónde instalar

| Dónde o cómo | Qué hacer |
|---|---|
| Un servidor Linux o un NAS con internet (Synology, QNAP, TerraMaster, UGREEN, un VPS…) | Por SSH, el comando de arriba |
| Quieres leer el script antes | `curl -fsSLO https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh`, ábrelo y después `sudo sh install.sh` |
| El equipo no tiene `curl`, solo `wget` | `wget -qO- https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh \| sudo sh` |
| Una versión concreta | `… \| sudo sh -s -- --version 3.22.4` |
| Sin preguntas (scripts, Ansible, cloud-init) | `… \| sudo sh -s -- --domain quiz.example.com --yes` |
| Container Manager (Synology), Container Station (QNAP) o Portainer | [A mano, sin el instalador](#a-mano-sin-el-instalador): dos descargas, las carpetas y crear el proyecto desde esa carpeta |
| Un servidor que no llega a GitHub | Lleva `docker-compose.deploy.yml` y `.env.example` por cualquier medio y sigue [A mano, sin el instalador](#a-mano-sin-el-instalador). Las imágenes siguen viniendo de Docker Hub |
| Mac con Apple Silicon o Intel | Arranca Docker Desktop. En Terminal, ejecuta el comando de arriba sustituyendo `sudo sh` por `sh`. Docker descarga la variante de tu procesador. |
| Windows | Para probar XiRo! en tu equipo, [instala desde el código fuente](#instalar-desde-el-codigo-fuente). |

En macOS, el instalador guarda la configuración, los archivos, las bases de datos y los volcados en volúmenes de Docker. Para copiar los volcados al Mac, ejecuta `docker compose cp backup:/backups/. ./backups` desde la carpeta de instalación. Incluye los volúmenes del proyecto en tu copia de seguridad.

### Si usas tu propio proxy inverso

Si el instalador eligió tu propio proxy (o usaste `--mode proxy`), el backend escucha en el puerto `3000` de este equipo, para toda tu red local (se cambia con `APP_PORT` y `APP_BIND` en `.env`). Crea en tu proxy una entrada para tu dominio que:

- sirva **HTTPS** con un certificado válido (p. ej. Let's Encrypt);
- reenvíe a `http://127.0.0.1:3000`;
- deje pasar **WebSocket** (cabeceras `Upgrade` y `Connection`). Sin esto, los jugadores no pueden unirse;
- envíe `X-Forwarded-For` y `X-Forwarded-Proto`. Con Cloudflare delante no hay que añadir nada: XiRo! reconoce sus IP y usa la del visitante (`CF-Connecting-IP`).

Si el proxy está en otra máquina, o en un contenedor que no llega al `127.0.0.1` del host (por ejemplo, Nginx Proxy Manager en Docker), apúntalo a `http://<IP del equipo de XiRo!>:3000`. Las instalaciones nuevas ya lo admiten (`APP_BIND=0.0.0.0` en `.env`). Una anterior sigue cerrada hasta que añadas esa línea a su `.env` y ejecutes `docker compose up -d` en la carpeta de instalación. No abras nunca el puerto 3000 en el router: solo el 80 y el 443 del proxy.

> ⚠️ **En un servidor público (un VPS)** el `.env` debe llevar `APP_BIND=127.0.0.1`. En una instalación nueva, el instalador lo pone solo si el equipo tiene una IP pública. Algunas nubes (AWS, Google Cloud, Oracle) dan a la máquina una IP privada y el instalador no puede saberlo: ponlo tú y ejecuta `docker compose up -d`. Con `0.0.0.0`, el puerto 3000 queda abierto a internet sin HTTPS, y Docker se salta cortafuegos como ufw.

<details>
<summary><strong>Synology DSM 7</strong></summary>

<br>

DSM ya usa los puertos 80 y 443; por eso aquí no hace falta Caddy.

1. **Arrancar XiRo!** Ejecuta el instalador por SSH: detecta el NAS, instala en `/volume1/docker/xiro` y deja el HTTPS para el proxy de DSM (pasos siguientes).
2. **Certificado.** **Panel de control → Seguridad → Certificado → Añadir → Añadir un certificado nuevo → Obtener un certificado de Let's Encrypt**, con tu dominio.
3. **Proxy inverso.** **Panel de control → Portal de inicio de sesión → Avanzado → Proxy inverso → Crear**:
   - **Origen:** protocolo `HTTPS`, nombre de host `quiz.example.com`, puerto `443`, *Habilitar HSTS*.
   - **Destino:** protocolo `HTTP`, nombre de host `localhost`, puerto `3000`.
   - Pestaña **Encabezado personalizado** → **Crear → WebSocket** (añade `Upgrade` y `Connection`).
4. **Asignar el certificado.** **Panel de control → Seguridad → Certificado → Configuración**: elige el certificado nuevo para la entrada `quiz.example.com`.
5. **Router.** Redirige los puertos 80 y 443 al NAS (el 80 solo hace falta para renovar Let's Encrypt).

</details>

<details>
<summary><strong>QNAP (QTS 5 / QuTS hero)</strong></summary>

<br>

1. **Arrancar XiRo!** Ejecuta el instalador por SSH: detecta el NAS, instala en `/share/Container/xiro` y deja el HTTPS para el proxy de QTS (pasos siguientes).
2. **Certificado.** **Panel de control → Seguridad → Certificado SSL y clave privada → Reemplazar certificado → Obtener de Let's Encrypt**, con tu dominio.
3. **Proxy inverso.** **Panel de control → Red y servicios de archivos → Acceso de red → Proxy inverso → Añadir**: origen `HTTPS`, tu dominio, puerto `443`; destino `HTTP`, `localhost`, puerto `3000`.
4. **Router.** Redirige los puertos 80 y 443 al NAS.

Si los jugadores se quedan en «conectando», el proxy de QTS no está dejando pasar WebSocket: usa Nginx Proxy Manager (siguiente ejemplo).

</details>

<details>
<summary><strong>TerraMaster (TOS 6)</strong></summary>

<br>

*Basado en la documentación del fabricante y en experiencias de usuarios; el autor no lo ha probado en este sistema.*

TOS usa los puertos 80 y 443 para su propia interfaz web, así que un proxy no puede ocuparlos directamente. Lo más sencillo, sin tocar ningún ajuste de TOS, es Nginx Proxy Manager (NPM) en otros puertos, y que tu router los traduzca:

1. **Arrancar XiRo!** Ejecuta el instalador por SSH con `--mode proxy --dir <carpeta de un volumen de datos>`.
2. **Instala NPM** desde **Docker Manager** de TOS (o con Docker Compose), publicando sus puertos como `8080:80`, `8443:443` y `81:81` (su panel de administración) en lugar de los habituales 80 y 443.
3. **Host proxy.** Sigue el ejemplo de *Nginx Proxy Manager* de más abajo: tu dominio, esquema `http`, la IP del NAS en tu red, puerto `3000`, **Websockets Support** y un certificado SSL de Let's Encrypt.
4. **Router.** Redirige el puerto externo **80 → puerto 8080 del NAS** y el externo **443 → puerto 8443 del NAS**, nunca el 3000. Let's Encrypt necesita que el puerto externo 80 llegue a NPM.

No uses el proxy integrado de TOS (Zoraxy) para XiRo!: hay usuarios que reportan problemas de WebSocket, y sin WebSocket los jugadores no pueden entrar.

</details>

<details>
<summary><strong>UGREEN (UGOS Pro)</strong></summary>

<br>

*Basado en la documentación del fabricante; el autor no lo ha probado en este sistema.*

UGOS Pro no tiene una aplicación de proxy inverso que hayamos podido confirmar. Su propia interfaz web usa por defecto los puertos 9999 (HTTP) y 9443 (HTTPS), así que el 80 y el 443 suelen estar libres para Nginx Proxy Manager (NPM). El DDNS integrado es opcional: si tu dominio ya apunta a tu router, no lo necesitas.

1. **Arrancar XiRo!** Ejecuta el instalador por SSH con `--mode proxy --dir <carpeta de un volumen de datos>`. (Si no quieres NPM, deja que el instalador use Caddy: con el 80 y el 443 libres lo elige solo y te sobran los pasos 2 y 3.)
2. **Instala NPM** desde la aplicación **Docker** de UGOS (o con Docker Compose), publicando `80:80`, `443:443` y `81:81` (su panel de administración).
3. **Host proxy.** Sigue el ejemplo de *Nginx Proxy Manager* de más abajo: tu dominio, esquema `http`, la IP del NAS en tu red, puerto `3000`, **Websockets Support** y un certificado SSL de Let's Encrypt.
4. **Router.** Redirige los puertos 80 y 443 al NAS, nunca el 3000.

Si tu modelo ya usa el 80 o el 443 para otra cosa, publica NPM en otros puertos y tradúcelos en el router, como en el ejemplo de TerraMaster.

</details>

<details>
<summary><strong>Nginx Proxy Manager</strong> (Unraid, OpenMediaVault, cualquier servidor)</summary>

<br>

1. En `.env`, comprueba que ponga `APP_BIND=0.0.0.0` (NPM va en su propio contenedor, donde `127.0.0.1` es el propio NPM) y ejecuta `docker compose up -d`.
2. **Proxy Hosts → Add Proxy Host:**
   - **Details:** dominio `quiz.example.com`, scheme `http`, forward hostname/IP la IP de la LAN del servidor, puerto `3000`, y activa **Websockets Support**.
   - **SSL:** *Request a new SSL Certificate*, **Force SSL** y **HTTP/2 Support**.
3. **Router.** Redirige los puertos 80 y 443 a NPM, nunca el 3000.

</details>

<details>
<summary><strong>Nginx</strong></summary>

<br>

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name quiz.example.com;

    ssl_certificate     /etc/letsencrypt/live/quiz.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/quiz.example.com/privkey.pem;

    client_max_body_size 30m;  # subida de imágenes y diapositivas

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;  # la generación con IA puede tardar
    }
}
```

</details>

### A mano, sin el instalador

Lo mismo que hace el instalador:

```bash
mkdir -p /opt/xiro && cd /opt/xiro
curl -fsSLo docker-compose.yml https://raw.githubusercontent.com/Xusqui/xiro/main/docker-compose.deploy.yml
curl -fsSLo .env https://raw.githubusercontent.com/Xusqui/xiro/main/.env.example
mkdir -p config public/uploads public/images/personalizations logs backups postgres_data redis_data
```

En `.env` cambia solo `XIRO_DOMAIN` (tu dominio, sin `https://`) y, si usas tu propio proxy, deja `COMPOSE_PROFILES=` vacío. Después:

```bash
docker compose up -d --wait   # vuelve cuando todo responde
```

Las carpetas se crean antes porque el Docker de algunos NAS (Synology) no crea las que faltan. Permisos, JSON de `config/` y claves no hay que tocarlos: el contenedor `init` los prepara antes de que arranque nada. Con **Container Manager** (Synology) o **Container Station** (QNAP), descarga los dos ficheros en la carpeta del proyecto y crea el proyecto desde ella (*Usar el docker-compose.yml existente*).

### Crear la cuenta de administrador

Abre `https://<tu-dominio>/admin.html` en cuanto termine la instalación. **La primera cuenta que registres será admin.** Las siguientes son editores y requieren confirmación por email.

### Actualizar

**Desde el panel de administración (recomendado).** XiRo! consulta Docker Hub una vez por hora. Cuando sale una versión nueva, aparece el aviso **Nueva versión** en la barra lateral del panel. En **Config → Actualizaciones**, **Actualizar ahora** hace una copia de la base de datos, descarga las imágenes nuevas, reinicia `backend` y `backup` y comprueba que la versión nueva arranca; si no arranca, vuelve sola a la anterior. Las partidas en curso se cortan, así que el panel avisa antes.

El botón lo atiende el contenedor `updater`. Tiene acceso al socket de Docker (puede gestionar los contenedores del servidor), por eso no publica ningún puerto y solo acepta peticiones del backend firmadas con `UPDATER_TOKEN`.

**A mano:**

```bash
cd /opt/xiro
docker compose pull
docker compose up -d
```

Los datos viven en las subcarpetas (`postgres_data/`, `redis_data/`, `public/`, `config/`, `backups/`), así que actualizar no los borra.

`docker compose pull` actualiza las imágenes, no `docker-compose.yml`. Cuando una versión cambie la plantilla, vuelve a ejecutar el instalador: la descarga, guarda la anterior en `docker-compose.yml.anterior` y conserva tu `.env`. Como la plantilla ya no lleva nada tuyo, también vale copiarla encima a mano.

**Pasar de Caddy a tu propio proxy:** en `.env` deja `COMPOSE_PROFILES=` vacío, ejecuta `docker compose --profile caddy rm -sf caddy`, configura el proxy ([apartado del proxy](#si-usas-tu-propio-proxy-inverso)) y ejecuta `docker compose up -d`. Al revés: `COMPOSE_PROFILES=caddy` y `docker compose up -d`.

**¿Instalaste XiRo! con las plantillas anteriores** (`docker-compose.deploy.yml` con el dominio dentro, o `docker-compose.deploy.nas.yml`)? Ejecuta el instalador con `--dir` apuntando a tu carpeta. Conserva el `.env` y le añade `XIRO_DOMAIN` (tomado de `SERVER_HOST`) y `COMPOSE_PROFILES` (`caddy` si tu plantilla tenía Caddy), cambia la plantilla y retira el contenedor `xiro_secrets`, que ahora se llama `xiro_init`. Tus contraseñas, claves y datos no cambian.

> **La exportación a PDF falla con «Error al generar el PDF»:** comprueba `docker compose logs backend updater`. Chrome se inicia durante la exportación y se detiene al terminar. En una instalación con imágenes, aplica la plantilla Compose actual y actualiza las imágenes de `backend` y `updater` conjuntamente. La imagen de Chrome (más de 1 GB) se descarga sola en segundo plano al arrancar `updater`; mientras tanto, el panel avisa de que se está preparando. Si no termina, mira `docker compose logs updater` y el espacio libre, o descárgala a mano con `docker compose --profile pdf pull chrome`.

> **Si algo falla:** mira `docker compose ps -a` y `docker compose logs <servicio>`. Si el problema está en las carpetas o en los JSON de `config/`, el contenedor `init` explica en su log qué no ha podido preparar (`docker compose logs init`).

<a id="instalar-desde-el-codigo-fuente"></a>

<details>
<summary><strong>Alternativa: instalar desde el código fuente</strong> (imágenes construidas en local, proxy inverso propio)</summary>

<br>

Úsala si quieres construir tú las imágenes, o ejecutar XiRo! en un equipo tuyo (Linux, NAS, Mac). Necesitas Docker con Compose v2 y Git. En un servidor público además necesitas tu propio proxy inverso con HTTPS delante (ver [el apartado del proxy](#si-usas-tu-propio-proxy-inverso)). Ejecuta todos los comandos desde la carpeta del repositorio.

**1. Descarga el código y crea el `.env`**

```bash
git clone https://github.com/Xusqui/xiro.git && cd xiro
cp .env.example .env
```

Edita `.env`. Esto es **obligatorio** (está al principio del fichero):

| Variable | Valor |
|----------|-------|
| `XIRO_DOMAIN` | Tu dominio sin `https://`, p. ej. `quiz.example.com`. De él salen `CORS_ORIGIN`, `ALLOWED_ORIGINS` y `SERVER_HOST` |
| `CORS_ORIGIN`, `ALLOWED_ORIGINS` | Solo para una prueba en el propio equipo: quita la `#` y pon la dirección exacta que escribirás en el navegador, p. ej. `http://localhost:3000` |

> **TOCA SÓLO LO SIGUIENTE BAJO TU RESPONSABILIDAD Y SÓLO SI SABES LO QUE HACES.**

| Variable | Valor |
|----------|-------|
| `APP_BIND` | `0.0.0.0` (como viene): XiRo! responde a **cualquier equipo de tu red** (un móvil, un proxy en otra máquina). `127.0.0.1`: solo este equipo; úsalo en un servidor público (el instalador lo pone solo si el equipo tiene una IP pública). Si falta la línea, se usa `127.0.0.1`. |

**No** tienes que inventar contraseñas ni claves: se generan en el primer arranque y se guardan en el volumen de Docker `xiro_secrets` (ver [docs/SECRETS.md](docs/SECRETS.md)). No borres ese volumen con `docker compose down -v`. Tampoco hay que indicar ninguna ruta: el compose usa rutas relativas.

**2. Crea las carpetas y ficheros que se montan.** Sin ellos Docker crea *directorios* con ese nombre y el backend no arranca.

```bash
mkdir -p logs backups app/logs app/public/uploads app/node_modules
for f in app/config/ui-overrides.json app/config/runtime-overrides.json app/ai-generator/groq-key.json; do
  [ -f "$f" ] || echo '{}' > "$f"
done
```

**3. Permisos.** El backend se ejecuta como el usuario `1001` y tiene que poder escribir en estas carpetas. Elige **una** de las dos:

- **Linux o NAS:**

  ```bash
  sudo chown -R 1001:1001 logs app/public/uploads app/public/images/personalizations \
    app/config/ui-overrides.json app/config/runtime-overrides.json \
    app/config/instance-id.json app/ai-generator/groq-key.json
  sudo chown 999:999 app/logs    # Redis escribe aquí su log
  ```

- **macOS o Windows (Docker Desktop):** el usuario del contenedor no puede hacerse dueño de tus carpetas, así que ábrelas a escritura. Vale para una prueba local, no para un servidor:

  ```bash
  chmod -R a+rwX logs app/logs app/public/uploads app/public/images/personalizations \
    app/config/ui-overrides.json app/config/runtime-overrides.json \
    app/config/instance-id.json app/ai-generator/groq-key.json
  ```

**4. Arranca y comprueba**

```bash
docker compose up -d --build
docker compose ps                      # todos "Up"; db y redis "healthy"
curl -I http://127.0.0.1:3000/ready    # debe responder 200
```

**5. Ábrelo y crea la cuenta de administrador**

- **Servidor público:** pon `APP_BIND=127.0.0.1` en `.env`, configura tu proxy inverso ([apartado del proxy](#si-usas-tu-propio-proxy-inverso)) y abre `https://<tu-dominio>/admin.html`.
- **Prueba en el propio equipo:** pon `http://localhost:3000` en `CORS_ORIGIN` y `ALLOWED_ORIGINS`, ejecuta de nuevo `docker compose up -d` y abre `http://localhost:3000/admin.html`.
- **Desde un móvil u otro equipo de tu red:** entra por tu dominio con `https://`. Por la IP (`http://192.168.1.50:3000`) no se puede iniciar sesión ni jugar, y XiRo! muestra un aviso en los 10 idiomas con el enlace a tu dominio. No abras nunca el puerto 3000 en tu router.

**La primera cuenta que registres será la de administrador.**

**Si algo falla**

| Síntoma | Solución |
|---------|----------|
| El log del backend dice `EACCES … /usr/src/app/logs` | Repite el paso 3 |
| `read-only file system … /usr/src/app/node_modules` (o `…/logs`) | `mkdir -p app/node_modules app/logs` y `docker compose up -d` |
| El backend se queda en `Created` y `docker compose logs backend` sale vacío | El contenedor nunca llegó a arrancar: ejecuta `docker inspect xiro_backend --format '{{.State.Error}}'` para ver por qué (casi siempre falta una carpeta del paso 2) |
| Uno de los JSON se ha convertido en un directorio | Borra ese directorio, vuelve a crear el fichero con `echo '{}' > <fichero>` y reinicia |
| Al entrar sale «Hace falta una conexión segura» | Has entrado por la IP o por `localhost`: usa `https://<tu-dominio>`. Si sale también con tu dominio, tu proxy no envía `X-Forwarded-For` ni `X-Forwarded-Proto` ([apartado del proxy](#si-usas-tu-propio-proxy-inverso)) |
| La página carga pero la conexión falla | La dirección que has escrito no está en `CORS_ORIGIN` y `ALLOWED_ORIGINS` |

Gestión con `./manage.sh start | stop | restart | status | logs | backup | restore | update | health`. Para actualizar: `git pull && ./manage.sh update`.

</details>

<br clear="right">

---

## Características

<img src="https://xiro.pro/images/chamaleon/party.svg" alt="" width="110" align="right">

- Juego en **tiempo real**: los jugadores entran desde el móvil con un código QR o PIN
- **13 tipos de pregunta** y **4 modos de juego**, incluido el tablero Trivial XiRo!
- **Modo por equipos** con revelado de respuestas sincronizado
- **Rachas configurables** con bonificaciones progresivas
- **Reconexión transparente** para jugadores y presentadores
- **Generador de preguntas con IA** (Groq, Gemini, OpenAI o un servidor Ollama local) a partir de un documento o un tema
- **Exportación a PDF** de juegos personalizados e **importación/exportación JSON** de bancos
- **Control remoto del presentador** desde el móvil
- **Las partidas abandonadas se cierran solas**: tras un tiempo sin actividad, configurable, el presentador ve un aviso de 60 segundos para seguir jugando o cerrar
- **Historial de partidas** con exportación CSV/JSON y visor gráfico de resultados
- **Modo solitario** (`standalone.html`) para practicar sin presentador
- Interfaz en **10 idiomas**
- **Ediciones del logo**: clásica o navideña, con una nevada suave opcional en la portada y en el lobby
- **Autoalojable** con Docker Compose: en tu ordenador, tu NAS o un servidor externo

---

## Tipos de pregunta

<img src="https://xiro.pro/images/chamaleon/thinking.svg" alt="" width="100" align="right">

| Tipo | Descripción | Puntuación |
|------|-------------|------------|
| `quiz` | 2–6 opciones, una correcta | Base + bonus por rapidez |
| `survey` | Encuesta, sin respuesta correcta | No puntúa |
| `multiple_choice` | Varias respuestas correctas | Puntos por acierto, penalización por fallo, bonus si es perfecta |
| `order` | Ordenar una lista | Puntos por posición correcta |
| `numeric_approximation` | Escribir un número | Por cercanía (tolerancia exacta, %, absoluta o relativa) |
| `word_scramble` | Formar la palabra oculta con letras desordenadas | Base + bonus por rapidez |
| `matching` | Emparejar elementos de dos columnas | Puntos por pareja correcta |
| `word_search` | Encontrar palabras escondidas en una rejilla de 10×10 | Puntos por palabra encontrada |
| `fill_blanks` | Escribir las palabras que faltan en una frase (hasta 3 huecos) | Puntos por palabra acertada + bonus de tiempo |
| `survey_multiple` | Encuesta en la que se marcan varias opciones o ninguna | No puntúa |
| `hotspot` | «Toca la imagen»: señalar la zona correcta de una imagen (el área se dibuja en el editor) | Por cercanía al área: puntos completos dentro, menos cuanto más lejos |
| `word_cloud` | «Nube de palabras»: cada jugador envía de 1 a 5 palabras y forman una nube en directo, con las más repetidas más grandes | No puntúa |
| `triangle` | «Triángulo»: repartir el 100 % entre tres ingredientes colocando un punto dentro de un triángulo | Por cercanía a la receta real: puntos completos + bonus a 3 puntos o menos, cero en la tolerancia |

---

## Modos de juego

<img src="https://xiro.pro/images/chamaleon/gaming.svg" alt="" width="110" align="right">

- **Banco de preguntas** — las preguntas de un banco, en orden aleatorio o secuencial (se elige en los ajustes de cada banco).
- **Mezcla de preguntas** — eliges cuántas preguntas aleatorias sacar de cada banco.
- **Juego personalizado** — preguntas elegidas una a una y en tu orden, con diapositivas de texto, imagen y actividad. Exportable a PDF.
  - **Juego con decisiones** — un juego personalizado en el que la opción más votada de una encuesta elige el paso siguiente, dibujado en un mapa de caminos (o escrito por la IA). Acaba con el camino que eligió el grupo en lugar del podio, cada parada con el color de la opción elegida y un cierre sobrio o de celebración que se elige en cada juego; también se juega en solitario.
- **Trivial** — tablero con categorías, dado, quesitos y casillas sede. Todos responden cada pregunta; gana el primero que consiga todos los quesitos.

Todos los modos admiten **juego por equipos** (salvo los juegos con decisiones, que no tienen puntos).

---

## Vistas

| Página | Quién la usa |
|--------|--------------|
| `/` | Selector de rol |
| `/jugador.html` | Jugadores (móvil) |
| `/presentador.html` | Presentador: sala de espera, QR, temporizador, revelado, podio |
| `/tv.html` | Pantallas grandes y televisores antiguos |
| `/standalone.html` | Jugar solo, sin presentador |
| `/admin.html` | Panel de administración |

---

## Administración

<img src="https://xiro.pro/images/chamaleon/albanil.svg" alt="" width="100" align="right">

Dos roles: **admin** (acceso total) y **editor** (solo edita lo que ha creado).

Desde `/admin.html` puedes:

- Crear y editar **bancos de preguntas**, **mezclas**, **juegos personalizados** y tableros de **Trivial**
- **Destacar** hasta 4 juegos (solo el administrador) arriba del selector del presentador, del modo solitario y de la TV, encima del ránking **Más jugados** y del **Catálogo** con filtros (ver [docs/FEATURED_GAMES.md](docs/FEATURED_GAMES.md)); los editores ven el correo al que pedirlo, que se define en **Configuración → Correo / Contacto** y es también el destino del formulario de contacto
- Generar preguntas con **IA** (introduce la API key de Groq, Gemini u OpenAI, o la URL y el modelo de Ollama, y elige el proveedor activo, en la sección Config; ver [docs/AI_SETUP.md](docs/AI_SETUP.md))
- Ajustar parámetros de juego, puntuación, fuegos artificiales, interfaz y backups sin reiniciar
- Consultar el **historial de partidas** y descargar resultados
- **Actualizar** XiRo! con un clic cuando se publica una versión nueva (**Config → Actualizaciones**)
- Controlar una partida en curso desde el móvil (**Config → Juegos en Curso → Controlar**)
- Gestionar la **licencia** (Config → Licencia). Sin licencia válida, las partidas se limitan a 11 participantes (presentador y 10 jugadores).

---

## Copias de seguridad

<img src="https://xiro.pro/images/chamaleon/pirata.svg" alt="" width="100" align="right">

El contenedor `xiro_backup` guarda cada día (2:00 AM) una copia de la base de datos en `backups/` y conserva 7 días. La programación y la retención se cambian desde **Admin → Config → Backup**.

```bash
# Hacer un backup ahora
docker exec xiro_backup sh /scripts/docker-backup-run.sh

# Restaurar (sustituye toda la base de datos; usa DB_USER/DB_NAME de tu .env si los cambiaste)
docker compose stop backend
docker exec xiro_postgres psql -U postgres -d postgres \
  -c 'DROP DATABASE IF EXISTS xiro_db WITH (FORCE);' -c 'CREATE DATABASE xiro_db;'
gunzip -c backups/<fichero>.sql.gz \
  | docker exec -i xiro_postgres psql -U postgres -d xiro_db -v ON_ERROR_STOP=1 -q
docker compose start backend
```

Si instalaste desde el código fuente: `./manage.sh backup` y `./manage.sh restore backups/<fichero>.sql.gz`.

---

## Privacidad

La comprobación de licencias envía a `auth.xiro.pro` la versión y un identificador derivado del hardware, además de la clave si la hay.

---

## Documentación

La documentación técnica para desarrolladores está en [`docs/`](docs/): [arquitectura](docs/ARCHITECTURE.md), [CQRS](docs/CQRS_PATTERN.md), [eventos](docs/EVENT_DRIVEN_PATTERN.md), [generador IA](docs/AI_SETUP.md) y [estilos CSS](docs/CSS_GUIDE.md). Todas las variables de entorno están documentadas en [`.env.example`](.env.example).

---

<div align="center">
  <img src="https://xiro.pro/images/chamaleon/thumbs_up.svg" alt="" width="80">
  <br><br>
  <em>XiRo! © Familia Fernández Villatoro</em>
</div>
