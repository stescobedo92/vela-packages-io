#!/bin/sh
# Copies the data of the registry while it keeps running: accounts, packages, statistics and two-factor protection keys.
#
#   ./backup.sh                    keeps the 14 newest copies in backups/
#   BACKUP_KEEP=30 ./backup.sh
#
# Every copy is a complete folder. Files that did not change are hard links, so many copies take little more space than one.
# The signing keys (keys/) are not included. Copy backups/ to another computer: on this disk alone it is not a backup.
set -eu
cd "$(dirname "$0")"

keep=${BACKUP_KEEP:-14}
case $keep in '' | 0 | *[!0-9]*) echo "BACKUP_KEEP must be a number above 0." >&2; exit 2 ;; esac
name=$(date -u +%Y-%m-%dT%H-%M-%SZ)

if ! docker compose run --rm --no-TTY files 'touch /backups/.write && rm /backups/.write' </dev/null 2>/dev/null; then
  echo "The backups folder cannot be written. Run: sudo install -d -o 1654 -g 1654 -m 700 backups" >&2
  exit 1
fi

docker compose run --rm --no-TTY backup </dev/null
# shellcheck disable=SC2016 # The container expands these variables.
docker compose run --rm --no-TTY files '
  cd /backups
  cp -al .current "$1.partial"
  mv "$1.partial" "$1"
  ls -d 20*Z | sort -r | tail -n "+$(($2 + 1))" | while read -r old; do rm -rf "./$old"; done
  echo "Copies: $(ls -d 20*Z | wc -l), $(du -sh . | cut -f1) in total."
' sh "$name" "$keep" </dev/null
echo "Backup: backups/$name"
