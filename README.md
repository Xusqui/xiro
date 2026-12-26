<div align="center">

  <img src="https://xiro.pro/images/banner-readme.svg" alt="XiRo!, real-time interactive quiz" width="100%">

  <br>

  <img src="https://xiro.pro/images/chamaleon/chamaleon.svg" alt="XiRo! mascot" width="130">

  <br>

  <img src="https://img.shields.io/badge/Node.js-24-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 24">
  <img src="https://img.shields.io/badge/PostgreSQL-15-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 15">
  <img src="https://img.shields.io/badge/Redis-8-DC382D?style=flat-square&logo=redis&logoColor=white" alt="Redis 8">
  <img src="https://img.shields.io/badge/Socket.IO-4-010101?style=flat-square&logo=socketdotio&logoColor=white" alt="Socket.IO 4">
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Compose">

  <br>

  > Self-hostable platform for real-time quiz sessions · 13 question types · 4 game modes

  <br>

  <a href="https://xiro.pro">
    <img src="https://img.shields.io/badge/%F0%9F%8E%AE_%20TRY_ME_AT_XIRO.PRO_%F0%9F%8E%AE-8AB817?style=for-the-badge&labelColor=8AB817&logoColor=white" alt="Try me at xiro.pro" height="55">
  </a>

  <sub>👆 <strong>Live demo</strong> — jump in and play now!</sub>

  <br><br>

  **[🚀 Installation](#-installation)** · [Features](#features) · [Question types](#question-types) · [Game modes](#game-modes) · [Administration](#administration) · [Backups](#backup-and-restore)

</div>

> 📖 [Leer en español](README_ES.md)

---

## 🚀 Installation

<img src="https://xiro.pro/images/chamaleon/worker.svg" alt="" width="100" align="right">

### Requirements

- A **Linux** server, **NAS**, or **Mac** with a 64-bit AMD64 or ARM64 processor, **Docker**, and **Docker Compose** 2.20 or later. On a Mac, use **Docker Desktop**.
- A **domain** pointing to it (XiRo! must be reached over `https://`)
- `curl` or `wget`. On a server or NAS, SSH access with `sudo` or as root.

### Install with one command

Over SSH, on the server or the NAS:

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh
```

It only asks for your domain. It works out the rest:

| | |
|---|---|
| **HTTPS** | On a Synology or QNAP NAS, or when ports 80/443 are already in use: your own reverse proxy ([next section](#if-you-use-your-own-reverse-proxy)). Otherwise the `caddy` container gets the certificate by itself (ports **80** and **443** open on the router) |
| **Folder** | `/volume1/docker/xiro` (Synology), `/share/Container/xiro` (QNAP), `/Users/Shared/xiro` (Mac), or `/opt/xiro` |
| **Before installing** | Checks Docker, Compose, the architecture, memory, disk, ports and that the domain resolves |
| **On start** | Waits until everything answers; if something fails, it shows the status and the logs of each service |

Options go after `sudo sh -s --` (e.g. `… | sudo sh -s -- --domain quiz.example.com --mode proxy`):

| Option | What for |
|--------|----------|
| `--domain quiz.example.com` | Don't ask for the domain |
| `--mode caddy` or `--mode proxy` | Choose yourself how HTTPS is served. Also switches an existing installation: it updates `COMPOSE_PROFILES` in `.env` and, with `proxy`, removes the Caddy container |
| `--dir /path` | Another installation folder |
| `--version 3.22.4` | A specific version instead of the latest: 3.21.0 or later (on ARM64, 3.22.2 or later). It never goes back to a version older than the installed one |
| `--yes` | No questions (a new installation then needs `--domain`) |

#### Examples

**Without Caddy**, for example when you already have a reverse proxy on your network. Then set it up as explained in [If you use your own reverse proxy](#if-you-use-your-own-reverse-proxy):

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --mode proxy
```

**With Caddy**, on a server with no other web server. The domain must already point to it and ports 80 and 443 must be open:

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --domain quiz.example.com --mode caddy
```

**In another folder**, for example on the second volume of a Synology NAS:

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --dir /volume2/docker/xiro --mode proxy
```

**With no questions at all** (scripts, Ansible, cloud-init):

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --domain quiz.example.com --mode proxy --dir /srv/xiro --yes
```

**Switch an existing installation from Caddy to your own proxy.** It keeps your data and removes the Caddy container. If you installed in another folder, add the same `--dir` as then. To go back, use `--mode caddy`:

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --mode proxy
```

**A specific version** instead of the latest. The **Update** button, or running the installer again without `--version`, moves it to the latest:

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --version 3.22.4 --mode proxy
```

**On a Mac**, with Docker Desktop running and without `sudo`:

```bash
curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sh -s -- --mode proxy
```

**Without `curl`**, only with `wget`:

```bash
wget -qO- https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh -s -- --mode proxy
```

You can read it before running it, and there are other ways to launch it: see [Where to install from](#where-to-install-from).

Running it again is safe: it never touches your data or `.env` (except `COMPOSE_PROFILES`, if you ask for another `--mode`); it repairs or updates the template (the previous one is kept as `docker-compose.yml.anterior`) and installs the latest version of XiRo!, unless you ask for another with `--version`.

**You don't have to make up any password or key**: on first start XiRo! generates the database password, the Redis password, the access key (`JWT_SECRET`) and the key for the **Update** button (`UPDATER_TOKEN`) and stores them in the Docker volume `xiro_secrets`. Include that volume in your backups and never delete it with `docker compose down -v`: without it the database cannot be opened. Details in [docs/SECRETS.md](docs/SECRETS.md).

### Where to install from

| Where or how | What to do |
|---|---|
| A Linux server or a NAS with internet access (Synology, QNAP, TerraMaster, UGREEN, a VPS…) | Over SSH, the command above |
| You want to read the script first | `curl -fsSLO https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh`, open it, then `sudo sh install.sh` |
| The machine has no `curl`, only `wget` | `wget -qO- https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh \| sudo sh` |
| A specific version | `… \| sudo sh -s -- --version 3.22.4` |
| No questions (scripts, Ansible, cloud-init) | `… \| sudo sh -s -- --domain quiz.example.com --yes` |
| Container Manager (Synology), Container Station (QNAP) or Portainer | [By hand, without the installer](#by-hand-without-the-installer): two downloads, the folders, and create the project from that folder |
| A server that cannot reach GitHub | Bring `docker-compose.deploy.yml` and `.env.example` over by any means and follow [By hand, without the installer](#by-hand-without-the-installer). The images still come from Docker Hub |
| Mac with Apple Silicon or Intel | Start Docker Desktop. In Terminal, run the command above with `sh` in place of `sudo sh`. Docker pulls the image for your processor. |
| Windows | To try XiRo! on your computer, [install from source](#install-from-source). |

On macOS, the installer stores configuration, files, databases, and backups in Docker volumes. To copy database dumps to your Mac, run `docker compose cp backup:/backups/. ./backups` from the installation directory. Include the project's volumes in your backups.

### If you use your own reverse proxy

If the installer chose your own proxy (or you used `--mode proxy`), the backend listens on port `3000` of this machine, for your whole local network (change it with `APP_PORT` and `APP_BIND` in `.env`). Create an entry for your domain in your proxy that:

- serves **HTTPS** with a valid certificate (e.g. Let's Encrypt);
- forwards to `http://127.0.0.1:3000`;
- passes **WebSocket** (`Upgrade` and `Connection` headers). Without it, players cannot join;
- sends `X-Forwarded-For` and `X-Forwarded-Proto`. With Cloudflare in front there is nothing to add: XiRo! recognises its IPs and uses the visitor's (`CF-Connecting-IP`).

If the proxy runs on another machine, or in a container that cannot reach the host's `127.0.0.1` (Nginx Proxy Manager in Docker, for instance), point it to `http://<IP of the XiRo! machine>:3000`. New installations already accept it (`APP_BIND=0.0.0.0` in `.env`). An earlier one stays closed until you add that line to its `.env` and run `docker compose up -d` in the installation folder. Never open port 3000 on the router: only the proxy's 80/443.

> ⚠️ **On a public server (a VPS)** `.env` must say `APP_BIND=127.0.0.1`. In a new installation, the installer sets it when the machine itself has a public IP. Some clouds (AWS, Google Cloud, Oracle) give the machine a private IP, so the installer cannot tell: set it yourself there and run `docker compose up -d`. With `0.0.0.0`, port 3000 is open to the internet without HTTPS, and Docker bypasses firewalls such as ufw.

<details>
<summary><strong>Synology DSM 7</strong></summary>

<br>

DSM already uses ports 80 and 443, which is why Caddy is not needed here.

1. **Start XiRo!** Run the installer over SSH: it detects the NAS, installs into `/volume1/docker/xiro` and leaves HTTPS to the DSM proxy (next steps).
2. **Certificate.** **Control Panel → Security → Certificate → Add → Add a new certificate → Get a certificate from Let's Encrypt**, with your domain.
3. **Reverse proxy.** **Control Panel → Login Portal → Advanced → Reverse Proxy → Create**:
   - **Source:** protocol `HTTPS`, hostname `quiz.example.com`, port `443`, *Enable HSTS*.
   - **Destination:** protocol `HTTP`, hostname `localhost`, port `3000`.
   - **Custom Header** tab → **Create → WebSocket** (adds `Upgrade` and `Connection`).
4. **Assign the certificate.** **Control Panel → Security → Certificate → Settings**: pick the new certificate for the `quiz.example.com` entry.
5. **Router.** Forward ports 80 and 443 to the NAS (80 is only needed to renew Let's Encrypt).

</details>

<details>
<summary><strong>QNAP (QTS 5 / QuTS hero)</strong></summary>

<br>

1. **Start XiRo!** Run the installer over SSH: it detects the NAS, installs into `/share/Container/xiro` and leaves HTTPS to the QTS proxy (next steps).
2. **Certificate.** **Control Panel → Security → SSL Certificate & Private Key → Replace Certificate → Get from Let's Encrypt**, with your domain.
3. **Reverse proxy.** **Control Panel → Network & File Services → Network Access → Reverse Proxy → Add**: source `HTTPS`, your domain, port `443`; destination `HTTP`, `localhost`, port `3000`.
4. **Router.** Forward ports 80 and 443 to the NAS.

If players get stuck on "connecting", the QTS proxy is not passing WebSocket: use Nginx Proxy Manager instead (next example).

</details>

<details>
<summary><strong>TerraMaster (TOS 6)</strong></summary>

<br>

*Based on the manufacturer's documentation and user reports; not tested by the author on this system.*

TOS uses ports 80 and 443 for its own web interface, so a proxy cannot take them directly. The simplest way that does not touch any TOS setting is Nginx Proxy Manager (NPM) on other ports, with your router translating them:

1. **Start XiRo!** Run the installer over SSH with `--mode proxy --dir <folder on a data volume>`.
2. **Install NPM** from TOS **Docker Manager** (or with Docker Compose), publishing its ports as `8080:80`, `8443:443` and `81:81` (its admin panel) instead of the usual 80 and 443.
3. **Proxy host.** Follow the *Nginx Proxy Manager* example below: your domain, scheme `http`, the NAS's LAN IP, port `3000`, **Websockets Support**, and an SSL certificate from Let's Encrypt.
4. **Router.** Forward external port **80 → NAS port 8080** and external port **443 → NAS port 8443**, never 3000. Let's Encrypt needs the external port 80 to reach NPM.

Don't use TOS's built-in proxy app (Zoraxy) for XiRo!: users report WebSocket problems with it, and without WebSocket players can't join.

</details>

<details>
<summary><strong>UGREEN (UGOS Pro)</strong></summary>

<br>

*Based on the manufacturer's documentation; not tested by the author on this system.*

UGOS Pro has no reverse proxy app that we could confirm. Its own web interface uses ports 9999 (HTTP) and 9443 (HTTPS) by default, so ports 80 and 443 are normally free for Nginx Proxy Manager (NPM). The built-in DDNS is optional: if your domain already points to your router, you don't need it.

1. **Start XiRo!** Run the installer over SSH with `--mode proxy --dir <folder on a data volume>`. (If you don't want NPM, let the installer use Caddy: with ports 80 and 443 free it picks it by itself and you can skip steps 2 and 3.)
2. **Install NPM** from the UGOS **Docker** app (or with Docker Compose), publishing `80:80`, `443:443` and `81:81` (its admin panel).
3. **Proxy host.** Follow the *Nginx Proxy Manager* example below: your domain, scheme `http`, the NAS's LAN IP, port `3000`, **Websockets Support**, and an SSL certificate from Let's Encrypt.
4. **Router.** Forward ports 80 and 443 to the NAS, never 3000.

If your model already uses 80 or 443 for something else, publish NPM on other ports and translate them in the router, as in the TerraMaster example.

</details>

<details>
<summary><strong>Nginx Proxy Manager</strong> (Unraid, OpenMediaVault, any server)</summary>

<br>

1. In `.env`, check that it says `APP_BIND=0.0.0.0` (NPM runs in its own container, where `127.0.0.1` is NPM itself) and run `docker compose up -d`.
2. **Proxy Hosts → Add Proxy Host:**
   - **Details:** domain `quiz.example.com`, scheme `http`, forward hostname/IP the server's LAN IP, port `3000`, and enable **Websockets Support**.
   - **SSL:** *Request a new SSL Certificate*, **Force SSL** and **HTTP/2 Support**.
3. **Router.** Forward ports 80 and 443 to NPM, never 3000.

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

    client_max_body_size 30m;  # image and slide uploads

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;  # AI generation can take a while
    }
}
```

</details>

### By hand, without the installer

The same steps the installer takes:

```bash
mkdir -p /opt/xiro && cd /opt/xiro
curl -fsSLo docker-compose.yml https://raw.githubusercontent.com/Xusqui/xiro/main/docker-compose.deploy.yml
curl -fsSLo .env https://raw.githubusercontent.com/Xusqui/xiro/main/.env.example
mkdir -p config public/uploads public/images/personalizations logs backups postgres_data redis_data
```

In `.env` change only `XIRO_DOMAIN` (your domain, without `https://`) and, if you use your own proxy, leave `COMPOSE_PROFILES=` empty. Then:

```bash
docker compose up -d --wait   # returns once everything answers
```

The folders are created first because Docker on some NAS (Synology) does not create missing ones. Permissions, the JSON files under `config/` and the keys need no work: the `init` container prepares them before anything else starts. With **Container Manager** (Synology) or **Container Station** (QNAP), download both files into the project folder and create the project from it (*Use existing docker-compose.yml*).

### Create the admin account

Open `https://<your-domain>/admin.html` as soon as the installation finishes. **The first account you register becomes admin.** Later accounts are editors and need email confirmation.

### Updating

**From the admin panel (recommended).** XiRo! checks Docker Hub once an hour. When a new version is out, a **New version** badge appears in the admin sidebar. In **Config → Updates**, **Update now** backs up the database, downloads the new images, restarts `backend` and `backup` and checks that the new version starts; if it doesn't, it goes back to the previous one by itself. Games in progress are cut, so the panel warns you first.

The button is handled by the `updater` container. It has access to the Docker socket (it can manage the server's containers), so it publishes no ports and only accepts requests from the backend signed with `UPDATER_TOKEN`.

**By hand:**

```bash
cd /opt/xiro
docker compose pull
docker compose up -d
```

Data lives in the folder's subdirectories (`postgres_data/`, `redis_data/`, `public/`, `config/`, `backups/`), so updates don't lose it.

`docker compose pull` updates the images, not `docker-compose.yml`. When a release changes the template, run the installer again: it downloads it, keeps the previous one as `docker-compose.yml.anterior` and keeps your `.env`. Since the template holds nothing of yours, copying it over by hand works too.

**Switching from Caddy to your own proxy:** in `.env` leave `COMPOSE_PROFILES=` empty, run `docker compose --profile caddy rm -sf caddy`, set up the proxy ([proxy section](#if-you-use-your-own-reverse-proxy)) and run `docker compose up -d`. The other way round: `COMPOSE_PROFILES=caddy` and `docker compose up -d`.

**Installed XiRo! with the previous templates** (`docker-compose.deploy.yml` with the domain inside, or `docker-compose.deploy.nas.yml`)? Run the installer with `--dir` pointing to your folder. It keeps `.env` and adds `XIRO_DOMAIN` (taken from `SERVER_HOST`) and `COMPOSE_PROFILES` (`caddy` if your template had Caddy), replaces the template and removes the `xiro_secrets` container, now called `xiro_init`. Your passwords, keys and data don't change.

> **PDF export fails with “Error al generar el PDF”:** check `docker compose logs backend updater`. Chrome starts during the export and stops when it finishes. If you deploy from prebuilt images, apply the current Compose template and update the `backend` and `updater` images together. The Chrome image (over 1 GB) downloads by itself in the background when `updater` starts; until then, the panel says that PDF export is being prepared. If it never finishes, check `docker compose logs updater` and the free disk space, or download it by hand with `docker compose --profile pdf pull chrome`.

> **Troubleshooting:** check `docker compose ps -a` and `docker compose logs <service>`. If the problem is in the folders or the JSON files under `config/`, the `init` container explains in its log what it could not prepare (`docker compose logs init`).

<a id="install-from-source"></a>

<details>
<summary><strong>Alternative: install from source</strong> (build images locally, bring your own reverse proxy)</summary>

<br>

Use this if you want to build the images yourself, or run XiRo! on a computer you control (Linux, NAS, Mac). You need Docker with Compose v2 and Git. On a public server you also need your own reverse proxy with HTTPS in front (see [the proxy section](#if-you-use-your-own-reverse-proxy)). Run every command below from the repository folder.

**1. Get the code and create `.env`**

```bash
git clone https://github.com/Xusqui/xiro.git && cd xiro
cp .env.example .env
```

Edit `.env`. These are **required** (they are at the very top of the file):

| Variable | Value |
|----------|-------|
| `XIRO_DOMAIN` | Your domain without `https://`, e.g. `quiz.example.com`. `CORS_ORIGIN`, `ALLOWED_ORIGINS` and `SERVER_HOST` come from it |
| `CORS_ORIGIN`, `ALLOWED_ORIGINS` | Only for a test on the same computer: remove the `#` and write the exact address you will type in the browser, e.g. `http://localhost:3000` |

> **TOUCH ONLY WHAT FOLLOWS AT YOUR OWN RISK, AND ONLY IF YOU KNOW WHAT YOU ARE DOING.**

| Variable | Value |
|----------|-------|
| `APP_BIND` | `0.0.0.0` (as it comes): XiRo! answers **any device on your network** (a phone, a proxy on another machine). `127.0.0.1`: only this computer; use it on a public server (the installer sets it when the machine has a public IP). Without this line, `127.0.0.1` is used. |

You **don't** have to invent passwords or keys: they are generated on first start and kept in the Docker volume `xiro_secrets` (see [docs/SECRETS.md](docs/SECRETS.md)). Don't delete that volume with `docker compose down -v`. No path to set either: the compose file uses relative paths.

**2. Create the folders and files it mounts.** Without them Docker creates *directories* in their place and the backend does not start.

```bash
mkdir -p logs backups app/logs app/public/uploads app/node_modules
for f in app/config/ui-overrides.json app/config/runtime-overrides.json app/ai-generator/groq-key.json; do
  [ -f "$f" ] || echo '{}' > "$f"
done
```

**3. Permissions.** The backend runs as user `1001` and has to write to these folders. Pick **one** of the two:

- **Linux or NAS:**

  ```bash
  sudo chown -R 1001:1001 logs app/public/uploads app/public/images/personalizations \
    app/config/ui-overrides.json app/config/runtime-overrides.json \
    app/config/instance-id.json app/ai-generator/groq-key.json
  sudo chown 999:999 app/logs    # Redis writes its log here
  ```

- **macOS or Windows (Docker Desktop):** the container user cannot take ownership of your folders, so open them for writing instead. Fine for a local test, not for a server:

  ```bash
  chmod -R a+rwX logs app/logs app/public/uploads app/public/images/personalizations \
    app/config/ui-overrides.json app/config/runtime-overrides.json \
    app/config/instance-id.json app/ai-generator/groq-key.json
  ```

**4. Start and check**

```bash
docker compose up -d --build
docker compose ps                      # every container "Up"; db and redis "healthy"
curl -I http://127.0.0.1:3000/ready    # should answer 200
```

**5. Open it and create the admin account**

- **Public server:** set `APP_BIND=127.0.0.1` in `.env`, set up your reverse proxy ([proxy section](#if-you-use-your-own-reverse-proxy)) and open `https://<your-domain>/admin.html`.
- **Test on the same computer:** set `CORS_ORIGIN` and `ALLOWED_ORIGINS` to `http://localhost:3000`, run `docker compose up -d` again and open `http://localhost:3000/admin.html`.
- **From a phone or another computer on your network:** use your domain with `https://`. You cannot sign in or play through the IP (`http://192.168.1.50:3000`): XiRo! shows a notice in its 10 languages with a link to your domain. Never open port 3000 on your router.

**The first account you register becomes admin.**

**If something fails**

| Symptom | Fix |
|---------|-----|
| Backend logs say `EACCES … /usr/src/app/logs` | Redo step 3 |
| `read-only file system … /usr/src/app/node_modules` (or `…/logs`) | `mkdir -p app/node_modules app/logs`, then `docker compose up -d` |
| The backend stays in `Created` and `docker compose logs backend` is empty | The container never started: run `docker inspect xiro_backend --format '{{.State.Error}}'` to see why (usually a missing folder from step 2) |
| One of the JSON files turned into a directory | Delete that directory, create the file again with `echo '{}' > <file>` and restart |
| You see “A secure connection is required” | You used the IP or `localhost`: open `https://<your-domain>`. If it also appears on your domain, your proxy is not sending `X-Forwarded-For` or `X-Forwarded-Proto` ([proxy section](#if-you-use-your-own-reverse-proxy)) |
| The page loads but the connection fails | The address you typed is not in `CORS_ORIGIN` and `ALLOWED_ORIGINS` |

Manage it with `./manage.sh start | stop | restart | status | logs | backup | restore | update | health`. To update: `git pull && ./manage.sh update`.

</details>

<br clear="right">

---

## Features

<img src="https://xiro.pro/images/chamaleon/party.svg" alt="" width="110" align="right">

- **Real-time** play: players join from their phones with a QR code or PIN
- **13 question types** and **4 game modes**, including the Trivial XiRo! board
- **Team mode** with synchronized answer reveal
- **Configurable streaks** with progressive bonuses
- **Transparent reconnection** for players and presenters
- **AI question generator** (Groq, Gemini, OpenAI or a local Ollama server) from a document or a topic
- **PDF export** of custom games and **JSON import/export** of question banks
- **Presenter remote control** from a mobile phone
- **Abandoned games close themselves**: after a configurable idle time the presenter gets a 60-second warning to keep playing or close
- **Game history** with CSV/JSON export and a graphical results viewer
- **Solo mode** (`standalone.html`) to practice without a presenter
- **10 languages** in the interface
- **Logo editions**: classic or Christmas, with optional gentle snowfall on the home page and in the lobby
- **Self-hostable** with Docker Compose: on your computer, your NAS or an external server

---

## Question types

<img src="https://xiro.pro/images/chamaleon/thinking.svg" alt="" width="100" align="right">

| Type | Description | Scoring |
|------|-------------|---------|
| `quiz` | 2–6 options, one correct | Base + speed bonus |
| `survey` | Opinion poll, no correct answer | None |
| `multiple_choice` | Several correct answers | Points per hit, penalty per miss, perfect bonus |
| `order` | Put a list in the right order | Points per correct position |
| `numeric_approximation` | Enter a number | By proximity (exact, %, absolute or relative tolerance) |
| `word_scramble` | Build the hidden word from scrambled letters | Base + speed bonus |
| `matching` | Match pairs across two columns | Points per correct pair |
| `word_search` | Find the words hidden in a 10×10 grid | Points per word found |
| `fill_blanks` | Type the missing words in a sentence (up to 3 blanks) | Points per correct word + time bonus |
| `survey_multiple` | Survey where players tick several options or none | None |
| `hotspot` | Tap the right area of an image (you draw the area in the editor) | By proximity to the area: full points inside, fewer the farther away |
| `word_cloud` | Word cloud: each player sends 1–5 words and they build a live cloud, most repeated biggest | None |
| `triangle` | «Triangle»: split 100 % among three ingredients by placing a point inside a triangle | By closeness to the real recipe: full points + bonus within 3 points, zero at the tolerance |

---

## Game modes

<img src="https://xiro.pro/images/chamaleon/gaming.svg" alt="" width="110" align="right">

- **Question Bank** — a bank's questions, in random or sequential order (set in each bank's settings).
- **Question Mix** — choose how many random questions to draw from each bank.
- **Custom Game** — hand-picked questions in your order, with text, image and activity slides. Exportable to PDF.
  - **Decision game** — a custom game where the most-voted survey option picks the next step, drawn on a path map (or written by AI). Ends with the path the group chose instead of a podium, each stop in the colour of the chosen option, with a calm or celebratory close set per game; also playable solo.
- **Trivial** — board with categories, die, wedges and headquarters. All players answer every question; the first to collect every wedge wins.

All modes support **team play** (except decision games, which have no points).

---

## Views

| Page | Who uses it |
|------|-------------|
| `/` | Role selector |
| `/jugador.html` | Players (phone) |
| `/presentador.html` | Presenter: lobby, QR, timer, reveal, podium |
| `/tv.html` | Large screens and old TVs |
| `/standalone.html` | Solo play without a presenter |
| `/admin.html` | Administration panel |

---

## Administration

<img src="https://xiro.pro/images/chamaleon/albanil.svg" alt="" width="100" align="right">

Two roles: **admin** (full access) and **editor** (edits only what they created).

From `/admin.html` you can:

- Create and edit **question banks**, **mixes**, **custom games** and **Trivial** boards
- **Feature** up to 4 games (admin only) at the top of the presenter, solo and TV selectors, above the **Most played** ranking and the filtered **Catalog** (see [docs/FEATURED_GAMES.md](docs/FEATURED_GAMES.md)); editors see the contact email to ask for it, set in **Config → Email / Contact**, which also receives the contact form
- Generate questions with **AI** (enter the Groq, Gemini or OpenAI API key, or the Ollama URL and model, and pick the active provider, in the Config section; see [docs/AI_SETUP.md](docs/AI_SETUP.md))
- Adjust game parameters, scoring, fireworks, UI and backups without restarting
- See the **game history** and download results
- **Update** XiRo! with one click when a new version is published (**Config → Updates**)
- Take control of a game in progress from your phone (**Config → Games In Progress → Control**)
- Manage the **license** (Config → Licencia). Without a valid license, sessions are limited to 11 participants (presenter and 10 players).

---

## Backup and restore

<img src="https://xiro.pro/images/chamaleon/pirata.svg" alt="" width="100" align="right">

The `xiro_backup` container saves a daily database backup (2:00 AM) in `backups/` and keeps 7 days. Schedule and retention can be changed from **Admin → Config → Backup**.

```bash
# Backup now
docker exec xiro_backup sh /scripts/docker-backup-run.sh

# Restore (replaces the whole database; use DB_USER/DB_NAME from your .env if you changed them)
docker compose stop backend
docker exec xiro_postgres psql -U postgres -d postgres \
  -c 'DROP DATABASE IF EXISTS xiro_db WITH (FORCE);' -c 'CREATE DATABASE xiro_db;'
gunzip -c backups/<file>.sql.gz \
  | docker exec -i xiro_postgres psql -U postgres -d xiro_db -v ON_ERROR_STOP=1 -q
docker compose start backend
```

When installed from source: `./manage.sh backup` and `./manage.sh restore backups/<file>.sql.gz`.

---

## Privacy

The license check sends `auth.xiro.pro` the version and a hardware-derived identifier, plus the key if there is one.

---

## Documentation

Technical documentation for developers is in [`docs/`](docs/): [architecture](docs/ARCHITECTURE.md), [CQRS](docs/CQRS_PATTERN.md), [events](docs/EVENT_DRIVEN_PATTERN.md), [AI generator](docs/AI_SETUP.md) and [CSS styles](docs/CSS_GUIDE.md). Every environment variable is documented in [`.env.example`](.env.example).

---

<div align="center">
  <img src="https://xiro.pro/images/chamaleon/thumbs_up.svg" alt="" width="80">
  <br><br>
  <em>XiRo! © Fernández Villatoro Family</em>
</div>
