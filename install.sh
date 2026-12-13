#!/bin/sh
# =====================================================================
# XiRo! — instalador en un comando
#   curl -fsSL https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh | sudo sh
# Para leerlo antes de ejecutarlo:
#   curl -fsSLO https://raw.githubusercontent.com/Xusqui/xiro/main/install.sh
#   less install.sh && sudo sh install.sh
# Se puede repetir: repara o actualiza la plantilla y no toca los datos ni el .env (salvo
# COMPOSE_PROFILES, si se pide otro modo de HTTPS con --mode).
# =====================================================================
set -eu

XIRO_RAW_BASE="${XIRO_RAW_BASE:-https://raw.githubusercontent.com/Xusqui/xiro}"
MIN_COMPOSE_VERSION="2.20.0"
# Las plantillas anteriores no usan XIRO_DOMAIN ni COMPOSE_PROFILES: este instalador no las sabe configurar
MIN_XIRO_VERSION="3.21.0"
BACKEND_IMAGE=xusqui/xiro-backend
WAIT_TIMEOUT_SECONDS=300
MIN_MEMORY_MB=1900
MIN_DISK_MB=5000
# Carpetas que monta docker-compose.deploy.yml (un test lo comprueba contra la plantilla)
DATA_FOLDERS="config public/uploads public/images/personalizations logs backups postgres_data redis_data"
MACOS_COMPOSE_FILES=docker-compose.yml:docker-compose.macos.yml

say() { printf '%s\n' "$*"; }
warn() { printf '! %s\n' "$*" >&2; }
fail() { printf '✗ %s\n' "$*" >&2 && exit 1; }
usage() { say "Uso: sh install.sh [--domain quiz.ejemplo.com] [--dir CARPETA] [--mode caddy|proxy] [--version X.Y.Z] [--yes]"; }

# version_at_least ACTUAL MINIMA: éxito si ACTUAL >= MINIMA (acepta «v2.29.7-desktop.1»)
version_at_least() {
    printf '%s %s\n' "$1" "$2" | awk '{
        sub(/^v/, "", $1); sub(/[^0-9.].*$/, "", $1)
        split($1, current, "."); split($2, minimum, ".")
        for (i = 1; i <= 3; i++) {
            if (current[i] + 0 > minimum[i] + 0) exit 0
            if (current[i] + 0 < minimum[i] + 0) exit 1
        }
        exit 0
    }'
}

# Mismas reglas que app/config/public-domain.js: host[:puerto], sin esquema ni ruta
normalize_domain() {
    host=$(printf '%s' "$1" | tr 'A-Z' 'a-z' | sed 's/^[[:space:]]*//; s/[[:space:]]*$//; s#^https\{0,1\}://##; s#/*$##')
    printf '%s' "$host" | grep -Eq '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?$' || return 1
    printf '%s\n' "$host"
}

# XIRO_HOST_ROOT solo existe para los tests
detect_nas() {
    if [ -f "${XIRO_HOST_ROOT:-}/etc/synoinfo.conf" ]; then echo synology && return 0; fi
    if [ -f "${XIRO_HOST_ROOT:-}/etc/config/qpkg.conf" ]; then echo qnap && return 0; fi
    echo none
}

default_install_dir() {
    case "$1:${HOST_OS:-Linux}" in
        synology:*) echo /volume1/docker/xiro ;;
        qnap:*) echo /share/Container/xiro ;;
        none:Darwin) echo /Users/Shared/xiro ;;
        *) echo /opt/xiro ;;
    esac
}

# choose_mode NAS PUERTOS_WEB_OCUPADOS: un NAS o un equipo con 80/443 en uso ya tiene su proxy
choose_mode() {
    if [ "$1" != none ] || [ "$2" = yes ]; then echo proxy; else echo caddy; fi
}

# Sin ss ni netstat no se puede saber: se da por libre y lo dirá Docker al arrancar
port_in_use() {
    { ss -ltn 2>/dev/null || netstat -ltn 2>/dev/null || true; } | awk '{print $4}' | grep -Eq "[:.]$1\$"
}

web_ports_busy() {
    if port_in_use 80 || port_in_use 443; then echo yes; else echo no; fi
}

# Direcciones IPv4 de las interfaces de este equipo («ip» en Linux, «ifconfig» en macOS)
local_ipv4_addresses() {
    { ip -4 addr show 2>/dev/null || ifconfig 2>/dev/null || true; } |
        awk '$1 == "inet" {sub(/^addr:/, "", $2); sub(/\/.*/, "", $2); print $2}'
}

# Pública = fuera de los rangos privados y reservados (RFC 1918, CGNAT, enlace local…).
# No detecta las nubes que dan una IP privada a la máquina y la pública por NAT.
has_public_ip() {
    local_ipv4_addresses | grep -Evq '^(0|10|127|169\.254|192\.168|192\.0\.0|198\.1[89]|172\.(1[6-9]|2[0-9]|3[01])|100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7]))\.'
}

# set_env_value ENV CLAVE VALOR: reescribe el contenido sin cambiar el fichero, para no alterar su
# dueño ni sus permisos.
set_env_value() {
    updated_env=$(sed "s#^$2=.*#$2=$3#" "$1")
    printf '%s\n' "$updated_env" >"$1"
}

# write_env DESTINO DOMINIO MODO PLANTILLA
write_env() {
    profiles=""
    if [ "$3" = caddy ]; then profiles=caddy; fi
    sed -e "s#^XIRO_DOMAIN=.*#XIRO_DOMAIN=$2#" -e "s#^COMPOSE_PROFILES=.*#COMPOSE_PROFILES=$profiles#" "$4" >"$1"
}

# migrate_env ENV PLANTILLA_ANTERIOR: completa un .env de antes de XIRO_DOMAIN sin tocar lo que ya tiene
migrate_env() {
    if ! grep -q '^XIRO_DOMAIN=' "$1"; then
        old_host=$(grep '^SERVER_HOST=' "$1" | tail -1 | cut -d= -f2-)
        printf '\n# Añadido por install.sh\nXIRO_DOMAIN=%s\n' "$old_host" >>"$1"
    fi
    if ! grep -q '^COMPOSE_PROFILES=' "$1"; then
        profiles=""
        if grep -q '^  caddy:' "$2" 2>/dev/null; then profiles=caddy; fi
        printf 'COMPOSE_PROFILES=%s\n' "$profiles" >>"$1"
    fi
}

uses_caddy() {
    grep '^COMPOSE_PROFILES=' "$1" | tail -1 | grep -Eq "[=,\"' ]caddy([,\"' ]|\$)"
}

# set_mode ENV MODO: pone o quita el perfil caddy y conserva los demás
set_mode() {
    other_profiles=$(grep '^COMPOSE_PROFILES=' "$1" | tail -1 | cut -d= -f2- | tr -d "\"' " |
        sed 's/^/,/; s/$/,/; s/,caddy,/,/; s/^,//; s/,$//')
    profiles=$other_profiles
    if [ "$2" = caddy ]; then profiles=caddy${other_profiles:+,$other_profiles}; fi
    set_env_value "$1" COMPOSE_PROFILES "$profiles"
}

require_free_web_ports() {
    [ "$1" = no ] || fail "Los puertos 80 o 443 ya están en uso: usa --mode proxy con tu proxy inverso, o libéralos."
}

# En una instalación existente manda el .env, salvo que se pida otro modo con --mode
apply_requested_mode() {
    [ -n "$MODE" ] || return 0
    if uses_caddy .env; then current_mode=caddy; else current_mode=proxy; fi
    [ "$MODE" != "$current_mode" ] || return 0
    if [ "$MODE" = caddy ]; then require_free_web_ports "$(web_ports_busy)"; fi
    set_mode .env "$MODE"
    say "HTTPS: cambia de $current_mode a $MODE (COMPOSE_PROFILES en $INSTALL_DIR/.env)."
}

env_value() {
    value=$(grep "^$1=" .env | tail -1 | cut -d= -f2-)
    printf '%s\n' "${value:-${2:-}}"
}

download() {
    if command -v curl >/dev/null 2>&1; then
        curl -fsSL --retry 3 --max-time 60 "$1" -o "$2" || fail "No se pudo descargar $1"
    elif command -v wget >/dev/null 2>&1; then
        wget -q -T 60 -O "$2" "$1" || fail "No se pudo descargar $1"
    else
        fail "Hace falta curl o wget para descargar la plantilla."
    fi
}

# El Docker de algunos NAS (Synology) no crea la carpeta de un montaje que falta: se crean antes de arrancar
create_data_folders() {
    for folder in $DATA_FOLDERS; do mkdir -p "$folder"; done
}

require_supported_version() {
    printf '%s\n' "$1" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+[a-z]?$' || fail "«$1» no es una versión (algo como 3.22.5)."
    version_at_least "$1" "$MIN_XIRO_VERSION" || fail "--version admite la $MIN_XIRO_VERSION o una posterior."
}

parse_args() {
    while [ $# -gt 0 ]; do
        case "$1" in
            --yes) ASSUME_YES=yes && shift && continue ;;
            -h | --help) usage && exit 0 ;;
            --domain | --dir | --mode | --version) [ $# -ge 2 ] || fail "Falta el valor de $1" ;;
            *) fail "Opción desconocida: $1 (usa --help)" ;;
        esac
        case "$1" in
            --domain) DOMAIN=$2 ;;
            --dir) INSTALL_DIR=$2 ;;
            --version)
                VERSION=${2#v}
                require_supported_version "$VERSION"
                XIRO_REF="v$VERSION"
                ;;
            --mode) MODE=$2 ;;
        esac
        shift 2
    done
    case "$MODE" in "" | caddy | proxy) ;; *) fail "--mode admite caddy o proxy" ;; esac
}

check_requirements() {
    command -v docker >/dev/null 2>&1 || fail "No encuentro Docker. Instálalo (en un NAS, desde su centro de paquetes) y vuelve a ejecutar esto."
    docker info >/dev/null 2>&1 || fail "Docker no responde: ¿está arrancado? Ejecuta el instalador con sudo."
    compose_version=$(docker compose version --short 2>/dev/null || true)
    [ -n "$compose_version" ] || fail "Falta Docker Compose v2 (el comando «docker compose»)."
    version_at_least "$compose_version" "$MIN_COMPOSE_VERSION" ||
        fail "Docker Compose $compose_version es antiguo: hace falta $MIN_COMPOSE_VERSION o posterior."
    HOST_OS=$(uname -s)
    architecture=$(uname -m)
    case "$architecture" in
        x86_64 | amd64 | aarch64 | arm64) ;;
        *) fail "Las imágenes de XiRo! requieren AMD64 o ARM64 de 64 bits. Este equipo es $architecture." ;;
    esac
}

existing_parent() {
    dir=$1
    while [ ! -d "$dir" ]; do dir=$(dirname "$dir"); done
    printf '%s\n' "$dir"
}

check_resources() {
    if [ -r /proc/meminfo ]; then
        memory_mb=$(awk '/^MemTotal:/ {print int($2 / 1024)}' /proc/meminfo)
        [ "$memory_mb" -ge "$MIN_MEMORY_MB" ] || warn "Este equipo tiene $memory_mb MB de RAM; XiRo! necesita unos 2 GB."
    fi
    disk_mb=$(df -Pk "$(existing_parent "$INSTALL_DIR")" | awk 'NR == 2 {print int($4 / 1024)}')
    [ "${disk_mb:-0}" -ge "$MIN_DISK_MB" ] || warn "Quedan $disk_mb MB libres; conviene tener al menos 5 GB."
}

# Solo avisa: detrás de un router el dominio apunta a la IP pública, no a la de este equipo
check_domain() {
    host=${1%%:*}
    command -v getent >/dev/null 2>&1 || command -v nslookup >/dev/null 2>&1 || return 0
    getent hosts "$host" >/dev/null 2>&1 || nslookup "$host" >/dev/null 2>&1 ||
        warn "$host todavía no resuelve a ninguna IP: hasta que apunte a este servidor no habrá HTTPS."
}

ask_domain() {
    [ "$ASSUME_YES" != yes ] || fail "Con --yes hace falta --domain (p. ej. --domain quiz.ejemplo.com)."
    [ -r /dev/tty ] || fail "No puedo preguntar el dominio: usa --domain quiz.ejemplo.com"
    printf 'Dominio por el que se entrará a XiRo! (p. ej. quiz.ejemplo.com): ' >/dev/tty
    read -r DOMAIN </dev/tty
}

resolve_new_install() {
    [ -n "$DOMAIN" ] || ask_domain
    normalized=$(normalize_domain "$DOMAIN") || fail "«${DOMAIN}» no parece un dominio (algo como quiz.ejemplo.com)."
    DOMAIN=$normalized
    ports_busy=$(web_ports_busy)
    MODE=${MODE:-$(choose_mode "$1" "$ports_busy")}
    if [ "$MODE" = caddy ]; then require_free_web_ports "$ports_busy"; fi
    check_domain "$DOMAIN"
    say "Instalando XiRo! en $INSTALL_DIR para https://$DOMAIN (HTTPS: $MODE)"
}

resolve_settings() {
    nas=$(detect_nas)
    INSTALL_DIR=${INSTALL_DIR:-$(default_install_dir "$nas")}
    if [ -f "$INSTALL_DIR/.env" ]; then
        IS_NEW_INSTALL=no
        say "Instalación existente en $INSTALL_DIR: se actualiza la plantilla y se conserva el .env."
    else
        IS_NEW_INSTALL=yes
        resolve_new_install "$nas"
    fi
}

# Versión de la imagen que usa la instalación, o nada si la imagen no está en este equipo
installed_version() {
    docker run --rm --pull never --network none --entrypoint node "$BACKEND_IMAGE:latest" \
        -p 'require("/usr/src/app/package.json").version' 2>/dev/null || true
}

# Las migraciones de la base de datos solo van hacia delante: un XiRo! anterior no sabría leerla
refuse_downgrade() {
    [ "$IS_NEW_INSTALL" = no ] || return 0
    current_version=$(installed_version)
    if [ -z "$current_version" ]; then
        warn "No se sabe qué versión había instalada. Si era posterior a la $VERSION, puede fallar con sus datos."
        return 0
    fi
    version_at_least "$VERSION" "$current_version" ||
        fail "Ya está instalada la $current_version: volver a la $VERSION puede fallar con los datos actuales."
}

# Se descarga antes de tocar la carpeta: si esa versión no existe, la instalación se queda como estaba
fetch_requested_version() {
    [ -n "$VERSION" ] || return 0
    refuse_downgrade
    say "Descargando XiRo! ${VERSION}…"
    docker pull --quiet "$BACKEND_IMAGE:$VERSION" >/dev/null ||
        fail "No se pudo descargar XiRo! $VERSION: puede que no exista o que no esté publicada para $architecture."
}

# Las plantillas piden :latest, así que se etiqueta así la versión pedida (el updater hace lo mismo para
# volver atrás). El botón «Actualizar» descargará la última. backup y updater no se publican en cada
# versión y usan siempre la última.
use_requested_version() {
    [ -n "$VERSION" ] || return 0
    docker tag "$BACKEND_IMAGE:$VERSION" "$BACKEND_IMAGE:latest"
}

# El contenedor espera un identificador de 32 dígitos hexadecimales. macOS
# proporciona el UUID mediante ioreg y Docker Desktop comparte la carpeta de XiRo!.
configure_macos_machine_id() {
    [ "$HOST_OS" = Darwin ] || return 0
    machine_id_file=./config/host-machine-id
    configured_machine_id_file=$(env_value XIRO_MACHINE_ID_FILE)
    case "$configured_machine_id_file" in "" | "$machine_id_file") ;; *) return 0 ;; esac

    if [ ! -f "$machine_id_file" ]; then
        machine_id=$(ioreg -rd1 -c IOPlatformExpertDevice 2>/dev/null |
            sed -n 's/.*"IOPlatformUUID" = "\([^"]*\)".*/\1/p' |
            tr -d '-' | tr '[:upper:]' '[:lower:]')
        if ! printf '%s\n' "$machine_id" | grep -Eq '^[0-9a-f]{32}$'; then
            warn "No se pudo leer el identificador de hardware de macOS. XiRo! usará su identificador de reserva."
            machine_id=
        fi
        printf '%s\n' "$machine_id" > "$machine_id_file"
    fi
    if [ -z "$configured_machine_id_file" ]; then
        printf '\nXIRO_MACHINE_ID_FILE=%s\n' "$machine_id_file" >> .env
    fi
}

check_macos_bind_data() {
    for data_folder in $DATA_FOLDERS; do
        [ -d "./$data_folder" ] || continue
        contents=$(find "./$data_folder" -mindepth 1 ! -path './config/host-machine-id' -print) ||
            fail "No se pudo comprobar $INSTALL_DIR/$data_folder."
        [ -z "$contents" ] ||
            fail "Hay datos en $INSTALL_DIR/$data_folder. La migración a volúmenes Docker requiere conservarlos antes de actualizar la instalación."
    done
}

prepare_macos_volumes() {
    MACOS_VOLUMES=no
    [ "$HOST_OS" = Darwin ] || return 0
    configured_compose=
    if [ -f .env ]; then configured_compose=$(env_value COMPOSE_FILE); fi
    case "${COMPOSE_FILE:-$configured_compose}" in
        "") check_macos_bind_data ;;
        "$MACOS_COMPOSE_FILES") ;;
        *) return 0 ;;
    esac
    download "$XIRO_RAW_BASE/$XIRO_REF/docker-compose.macos.yml" docker-compose.macos.yml.new
    MACOS_VOLUMES=yes
}

install_files() {
    mkdir -p "$INSTALL_DIR"
    cd "$INSTALL_DIR"
    prepare_macos_volumes
    download "$XIRO_RAW_BASE/$XIRO_REF/docker-compose.deploy.yml" docker-compose.yml.new
    if [ -f .env ]; then
        migrate_env .env docker-compose.yml
        apply_requested_mode
    else
        download "$XIRO_RAW_BASE/$XIRO_REF/.env.example" .env.example
        write_env .env "$DOMAIN" "$MODE" .env.example
        # Sin un router delante, 0.0.0.0 dejaría el puerto abierto a internet y sin HTTPS
        if has_public_ip; then set_env_value .env APP_BIND 127.0.0.1; fi
    fi
    if [ -f docker-compose.yml ] && ! cmp -s docker-compose.yml docker-compose.yml.new; then
        cp docker-compose.yml docker-compose.yml.anterior
        say "Plantilla anterior guardada en docker-compose.yml.anterior"
    fi
    mv docker-compose.yml.new docker-compose.yml
    create_data_folders
    configure_macos_machine_id
    if [ "$MACOS_VOLUMES" = yes ]; then
        mv docker-compose.macos.yml.new docker-compose.macos.yml
        if [ -z "$configured_compose" ]; then
            printf '\nCOMPOSE_FILE=%s\n' "$MACOS_COMPOSE_FILES" >> .env
        fi
        say "Docker Desktop: los datos se guardarán en volúmenes de Docker."
    fi
}

check_free_app_port() {
    [ "$IS_NEW_INSTALL" = yes ] || return 0
    app_port=$(env_value APP_PORT 3000)
    if port_in_use "$app_port"; then
        fail "El puerto $app_port ya está en uso. Cambia APP_PORT en $INSTALL_DIR/.env y vuelve a ejecutar el instalador."
    fi
}

# «up --remove-orphans» no retira un servicio cuyo perfil se ha desactivado: Caddy seguiría con los puertos
remove_unused_caddy() {
    if [ "$IS_NEW_INSTALL" = yes ] || [ "$MODE" != proxy ]; then return 0; fi
    docker compose --profile caddy rm -sf caddy ||
        warn "No se pudo retirar el contenedor de Caddy. Hazlo a mano: docker rm -f xiro_caddy"
}

start_services() {
    say "Descargando imágenes (la primera vez tarda unos minutos)…"
    docker compose pull --quiet
    use_requested_version
    remove_unused_caddy
    say "Arrancando XiRo! (espera a que todo responda, hasta $WAIT_TIMEOUT_SECONDS s)…"
    if ! docker compose up -d --wait --wait-timeout "$WAIT_TIMEOUT_SECONDS" --remove-orphans; then
        docker compose ps -a >&2 || true
        docker compose logs --tail 40 >&2 || true
        fail "XiRo! no ha llegado a arrancar. Arriba tienes el estado y los últimos logs de cada servicio."
    fi
}

print_summary() {
    domain=$(env_value XIRO_DOMAIN)
    say ""
    say "✓ XiRo! está en marcha en $INSTALL_DIR"
    if [ -n "$VERSION" ]; then
        say "  · Versión instalada: $VERSION. El botón «Actualizar», o este instalador sin --version, pone la última."
    fi
    if ! uses_caddy .env; then
        say "  · Tu proxy inverso: HTTPS para $domain → http://127.0.0.1:$(env_value APP_PORT 3000), con WebSocket."
    fi
    if [ "$(env_value APP_BIND)" = 0.0.0.0 ]; then
        say "  · Red local: escucha en el puerto $(env_value APP_PORT 3000) de este equipo, también para un proxy en otra máquina."
        say "    En un servidor público, pon APP_BIND=127.0.0.1 en el .env y ejecuta «docker compose up -d»."
    elif [ "$IS_NEW_INSTALL" = yes ] && [ "$(env_value APP_BIND)" = 127.0.0.1 ]; then
        say "  · Este equipo tiene una IP pública: el puerto $(env_value APP_PORT 3000) solo responde en él mismo (APP_BIND=127.0.0.1 en el .env)."
        say "    Si tu proxy está en otra máquina o en un contenedor, cámbialo y protege el puerto con un cortafuegos."
    fi
    say "  · Abre https://$domain/admin.html y crea tu cuenta: la primera es la de administrador."
    if [ "$MACOS_VOLUMES" = yes ]; then
        say "  · Copias de seguridad: la carpeta $INSTALL_DIR y los volúmenes de Docker del proyecto."
        say "    Para copiar los volcados al Mac: docker compose cp backup:/backups/. ./backups"
    else
        say "  · Copias de seguridad: la carpeta $INSTALL_DIR y el volumen de Docker *_xiro_secrets."
    fi
    say "  · Actualizar: botón «Actualizar» del panel. Reparar: vuelve a ejecutar este instalador."
}

main() {
    DOMAIN="" INSTALL_DIR="" MODE="" VERSION="" ASSUME_YES=no XIRO_REF=main IS_NEW_INSTALL=yes
    parse_args "$@"
    check_requirements
    resolve_settings
    check_resources
    fetch_requested_version
    install_files
    check_free_app_port
    start_services
    print_summary
}

[ "${XIRO_INSTALL_SOURCED:-0}" = 1 ] || main "$@"
