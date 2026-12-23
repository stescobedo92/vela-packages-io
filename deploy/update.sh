#!/bin/sh
# Installs new versions. It makes a backup first, and goes back to the versions that were running when the new ones do not
# become healthy.
#
#   ./update.sh WEB_IMAGE=ghcr.io/OWNER/vela-packages-web:1.2.0 REGISTRY_IMAGE=ghcr.io/OWNER/vela-registry:1.2.0
#   ./update.sh                    downloads (or builds) the versions named in .env again
#   ./update.sh --rollback         returns to the versions that ran before the last update
set -eu
cd "$(dirname "$0")"

[ -f .env ] || { echo "There is no .env here. Follow the guide first." >&2; exit 1; }

set_value() {
  if grep -q "^$1=" .env; then
    sed "s|^$1=.*|$1=$2|" .env > .env.new
  else
    { cat .env; echo "$1=$2"; } > .env.new
  fi
  # Written into the same file, which keeps its owner and permissions.
  cat .env.new > .env
  rm .env.new
}

start() { docker compose up --detach --no-build --remove-orphans --wait --wait-timeout "${UPDATE_TIMEOUT:-120}"; }

# The images that run now keep this name, also when a tag moves or the old version leaves the registry of images.
web_previous=vela-packages-web:previous
registry_previous=vela-registry:previous

use_previous() {
  docker image inspect "$web_previous" "$registry_previous" >/dev/null || { echo "There is no previous version." >&2; exit 1; }
  set_value WEB_IMAGE "$web_previous"
  set_value REGISTRY_IMAGE "$registry_previous"
}

if [ "${1:-}" = "--rollback" ]; then
  use_previous
  if start; then
    echo "The previous versions are running. The data did not change."
  else
    echo "The previous versions do not start; the logs say why: docker compose logs registry" >&2
    echo "If the database is too new for them, restore the backup made before the update: ./restore.sh $(cat .last-backup 2>/dev/null)" >&2
    exit 1
  fi
  exit 0
fi

for argument in "$@"; do
  case $argument in
    WEB_IMAGE=* | REGISTRY_IMAGE=*) ;;
    *) echo "Unknown argument: $argument" >&2; exit 2 ;;
  esac
  case ${argument#*=} in '' | *[!A-Za-z0-9./:@_-]*) echo "Not an image name: $argument" >&2; exit 2 ;; esac
done

./backup.sh | tee .last-backup.log
sed -n 's|^Backup: backups/||p' .last-backup.log > .last-backup
rm .last-backup.log
backup=$(cat .last-backup)
[ -n "$backup" ] || { echo "Without a backup there is no update." >&2; exit 1; }

for service in web registry; do
  container=$(docker compose ps --quiet "$service")
  [ -n "$container" ] || { echo "The site is not running. Start it first: docker compose up -d" >&2; exit 1; }
  image=$(docker inspect --format '{{.Image}}' "$container")
  if [ "$service" = web ]; then docker tag "$image" "$web_previous"; else docker tag "$image" "$registry_previous"; fi
done

cp -p .env .env.before-update
for argument in "$@"; do set_value "${argument%%=*}" "${argument#*=}"; done

if ! { docker compose pull --ignore-buildable && docker compose build --pull; }; then
  mv .env.before-update .env
  echo "The new versions could not be downloaded or built. The site was not touched." >&2
  exit 1
fi

if start; then
  rm .env.before-update
  echo "The new versions are running. To return: ./update.sh --rollback"
  exit 0
fi

echo "The new versions do not become healthy. Their last messages:" >&2
docker compose logs --tail 30 web registry >&2 || true
rm .env.before-update
use_previous
if ! start; then
  echo "The new version changed the database. Restoring the backup made a moment ago." >&2
  ./restore.sh "$backup" --yes
fi
echo "The versions from before the update are running again." >&2
exit 1
