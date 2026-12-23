#!/bin/sh
# Rehearses the guide on Linux: first start with HTTPS, import, backup, restore, an update that fails and one that works.
# It runs in a container that drives this computer's Docker, after `npm run stack` or `npm run test:stack` built the images:
#
#   node deploy/e2e/operations.mjs
set -eu

project=vela-ops
images=127.0.0.1:5055
site=packages.internal # Caddy signs this name itself instead of asking a public authority.
folder=$1

say() { printf '\n== %s\n' "$*"; }
fail() { echo "FAILED: $*" >&2; exit 1; }
cleanup() {
  # This container joined the network, and a network in use is not deleted.
  docker network disconnect "${project}_public" "$(hostname)" >/dev/null 2>&1 || true
  cd "$folder/deploy" 2>/dev/null && docker compose --profile tools down --volumes --remove-orphans >/dev/null 2>&1
  docker rm -f vela-ops-images >/dev/null 2>&1
  docker image rm "$images/web:1" "$images/web:2" "$images/registry:1" "$images/registry:2" "$images/registry:broken" \
    vela-packages-web:previous vela-registry:previous >/dev/null 2>&1 || true
  return 0
}
trap cleanup EXIT

apk add --no-cache --quiet curl jq openssl
cp -r /repo/deploy "$folder/deploy"
cp -r /repo/registry/packages "$folder/packages"
cd "$folder/deploy"

say "Publish two versions of each image to a registry of images"
docker run --detach --name vela-ops-images --publish 127.0.0.1:5055:5000 registry:3 >/dev/null
for image in web registry; do
  [ $image = web ] && local=vela-packages-web:local || local=vela-registry:local
  printf 'FROM %s\nLABEL rehearsal=2\n' "$local" | docker build --quiet --tag "$images/$image:2" - >/dev/null
  docker tag "$local" "$images/$image:1"
done
printf 'FROM vela-registry:local\nENV Registry__KeysPath=/missing\n' | docker build --quiet --tag "$images/registry:broken" - >/dev/null
for name in web:1 web:2 registry:1 registry:2 registry:broken; do docker push --quiet "$images/$name" >/dev/null; done

say "Settings and keys, as in the guide"
sed -e "s|^VELA_DOMAIN=.*|VELA_DOMAIN=$site|" -e "s|^WEB_IMAGE=.*|WEB_IMAGE=$images/web:1|" \
  -e "s|^REGISTRY_IMAGE=.*|REGISTRY_IMAGE=$images/registry:1|" .env.example > .env
printf '%s\n' "COMPOSE_PROJECT_NAME=$project" COMPOSE_FILE=compose.yaml:ports.yaml VELA_INTERNAL_SUBNET=172.30.7.0/24 >> .env
# This computer may use ports 80 and 443 already.
printf 'services:\n  web:\n    ports: !override []\n' > ports.yaml
install -d -o 1654 -g 1654 -m 700 keys backups
docker run --rm --user "$(id -u):$(id -g)" --volume "$folder:/work" "$images/registry:1" init-trust --out /work/vela-trust
install -o 1654 -g 1654 -m 400 "$folder"/vela-trust/keys/* keys/

say "First start"
docker compose up --detach --wait --wait-timeout 120
docker network connect "${project}_public" "$(hostname)"
address=$(docker inspect --format "{{(index .NetworkSettings.Networks \"${project}_public\").IPAddress}}" "$(docker compose ps -q web)")
get() { curl --silent --show-error --insecure --resolve "$site:443:$address" --resolve "$site:80:$address" "$@"; }
get "https://$site/health"; echo
[ "$(get -o /dev/null -w '%{http_code} %{redirect_url}' "http://$site/packages/a.b")" = "308 https://$site/packages/a.b" ] || fail "http does not redirect"
[ "$(get -o /dev/null -w '%{http_version}' "https://$site/")" = 2 ] || fail "no HTTP/2"
get -o /dev/null -D - "https://$site/" | tee headers
grep -qi '^strict-transport-security: max-age=31536000' headers || fail "no HSTS"
grep -qi '^alt-svc: h3=' headers || fail "HTTP/3 is not offered"
if curl --version | grep -q HTTP3; then
  [ "$(get --http3-only -o /dev/null -w '%{http_version}' "https://$site/")" = 3 ] || fail "no HTTP/3"
  echo "HTTP/3 works."
fi
[ "$(get "https://$site/api/v1/site" | jq -r '.sourceUrl')" = "https://$site/v3/index.json" ] || fail "wrong public address"

say "The registry has no way out and cannot be reached from outside"
docker compose exec -T web nc -z -w 3 registry 8080 || fail "the web server does not reach the registry"
docker run --rm --network "${project}_internal" --entrypoint nc "$images/web:1" -z -w 3 1.1.1.1 443 && fail "the internal network reaches the internet"
docker inspect --format '{{json .HostConfig.PortBindings}} read-only={{.HostConfig.ReadonlyRootfs}} user={{.Config.User}}' "$(docker compose ps -q registry)"

say "First administrator, over HTTPS"
password=$(openssl rand -base64 18)
printf '%s\n' "$password" | docker compose run --rm --no-deps -T registry create-admin admin admin@example.test
login=$(get -c cookies -H "Origin: https://$site" -H 'X-Vela-Request: 1' -H 'Content-Type: application/json' \
  -d "$(jq -n --arg p "$password" '{login: "admin", password: $p}')" "https://$site/api/v1/auth/login")
[ "$(echo "$login" | jq -r .handle)" = admin ] || fail "sign-in: $login"
grep -q '__Host-vela-session' cookies || fail "the session cookie is not a __Host- cookie"

packages() { get "https://$site/api/v1/packages?take=100" | jq -r '[.items[].id] | join(" ")'; }
signed() { get "https://$site/v3/tuf/targets.json" | jq .signed.version; }

say "Backup of the empty registry, then import the packages of GitHub Pages"
./backup.sh
empty=$(ls backups | tail -n 1)
docker compose run --rm --no-deps -T --volume "$folder/packages:/import:ro" registry import /import
[ "$(packages)" = vela.sample.hello ] || fail "import: $(packages)"
newest=$(signed)
sleep 1
./backup.sh
full=$(ls backups | tail -n 1)
[ "$empty" != "$full" ] || fail "only one copy"

say "Restore the first copy and then the second"
./restore.sh "$empty" --yes
[ -z "$(packages)" ] || fail "the package is still there"
[ "$(signed)" -gt "$newest" ] || fail "clients would refuse the signature of the restored data"
./restore.sh "$full" --yes
[ "$(packages)" = vela.sample.hello ] || fail "the package did not return"
get "https://$site/api/v1/packages/vela.sample.hello/0.1.0/download" | cmp - "$folder/packages/vela.sample.hello/0.1.0/vela.sample.hello.0.1.0.vpkg" \
  || fail "the archive is different"
[ "$(get -b cookies "https://$site/api/v1/auth/me" | jq -r .handle)" = admin ] || fail "the session did not return"
./restore.sh ../../etc --yes && fail "accepted a path"
./restore.sh 2020-01-01T00-00-00Z --yes && fail "accepted a copy that does not exist"

running() { docker inspect --format '{{.Config.Image}}' "$(docker compose ps -q "$1")"; }
label() { docker inspect --format '{{index .Config.Labels "rehearsal"}}' "$(docker compose ps -q "$1")"; }

say "An image that does not exist changes nothing"
./update.sh "WEB_IMAGE=$images/web:none" && fail "updated to nothing"
[ "$(running web)" = "$images/web:1" ] && grep -q "^WEB_IMAGE=$images/web:1$" .env || fail "the settings changed"

say "A version that does not start goes back on its own"
UPDATE_TIMEOUT=40 ./update.sh "REGISTRY_IMAGE=$images/registry:broken" "WEB_IMAGE=$images/web:2" && fail "accepted a broken version"
[ "$(packages)" = vela.sample.hello ] || fail "the site did not return"
[ -z "$(label web)" ] || fail "the new web server stayed"

say "A good update, and a rollback on request"
./update.sh "WEB_IMAGE=$images/web:2" "REGISTRY_IMAGE=$images/registry:2"
[ "$(label web)$(label registry)" = 22 ] || fail "not updated"
./update.sh --rollback
[ -z "$(label web)$(label registry)" ] || fail "not rolled back"
[ "$(packages)" = vela.sample.hello ] || fail "the packages are missing"

say "Old copies are deleted"
BACKUP_KEEP=2 ./backup.sh
[ "$(ls backups | wc -l)" = 2 ] || fail "$(ls backups)"
stat -c '%U:%G %a %n' keys keys/* backups

say "Everything works"
