#!/bin/sh
# Puts a copy made by backup.sh back in place. The site stops for the time that it takes.
#
#   ./restore.sh                      lists the copies
#   ./restore.sh NAME [--yes]         --yes does not ask
#
# The data that was there stays in the volume, in .before-restore, until the next restore.
set -eu
cd "$(dirname "$0")"

name=${1:-}
if [ -z "$name" ]; then
  echo "Usage: ./restore.sh NAME [--yes]. Copies:"
  docker compose run --rm --no-TTY files 'cd /backups && ls -d 20*Z 2>/dev/null || echo "(none)"' </dev/null
  exit 2
fi
case $name in *[!0-9TZ-]*) echo "'$name' is not the name of a copy." >&2; exit 2 ;; esac

# shellcheck disable=SC2016 # The container expands these variables.
if ! docker compose run --rm --no-TTY files 'test -s "/backups/$1/registry.db"' sh "$name" </dev/null 2>/dev/null; then
  echo "backups/$name has no database. Run ./restore.sh to see the copies." >&2
  exit 1
fi

if [ "${2:-}" != "--yes" ]; then
  printf 'Everything published or changed after %s disappears from the site. Continue? [y/N] ' "$name"
  read -r answer
  case $answer in y | Y | yes) ;; *) echo "Nothing changed."; exit 1 ;; esac
fi

docker compose stop registry
# The copy is complete before anything is replaced, so an interruption leaves one of the two states.
# shellcheck disable=SC2016 # The container expands these variables.
docker compose run --rm --no-TTY files '
  rm -rf /data/.restore
  cp -a "/backups/$1" /data/.restore
  rm -rf /data/.before-restore
  mkdir /data/.before-restore
  for entry in /data/*; do [ ! -e "$entry" ] || mv "$entry" /data/.before-restore/; done
  mv /data/.restore/* /data/
  rmdir /data/.restore
' sh "$name" </dev/null
docker compose up --detach --no-build --wait --wait-timeout 120
echo "The site runs with the data of $name."
