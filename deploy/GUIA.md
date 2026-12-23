# Vela Packages en tu propio servidor

[English](GUIDE.md)

Esta guía lleva un servidor Linux vacío hasta un registro de paquetes que funciona con HTTPS. Usa dos contenedores: `web` (Caddy
con la galería) y `registry` (cuentas, paquetes y firmas). Desde internet solo se llega a `web`.

Para probarlo todo antes en tu computadora, ejecuta `npm run stack` en la raíz de este repositorio y abre
<http://localhost:8080>.

## Qué necesitas

- Un servidor con una dirección IP pública, 1 CPU, 1 GB de memoria y 20 GB de disco. En nuestras pruebas los dos contenedores
  usaron unos 60 MB de memoria, y el registro nunca puede usar más de 640 MB. El disco es para los paquetes y sus copias de
  seguridad. Sirve amd64 o arm64.
- [Docker Engine](https://docs.docker.com/engine/install/) 28 o posterior, con Docker Compose. Instálalo desde el repositorio de
  Docker, no desde el de la distribución.
- Un nombre de dominio; aquí, `packages.example.com`.
- Tu propia computadora con Docker, para crear las claves de firma lejos del servidor.

## 1. DNS

Crea un registro `A` de `packages.example.com` hacia la dirección IPv4 del servidor. Crea un registro `AAAA` solo si el servidor
tiene una dirección IPv6 que funciona: una incorrecta hace fallar el certificado. Compruébalo antes de seguir:

```sh
dig +short packages.example.com
```

Si el dominio tiene registros `CAA`, deben permitir `letsencrypt.org`.

## 2. Firewall

Abre estos puertos en el firewall de tu proveedor, y en el del servidor si tiene uno:

| Puerto | Para qué |
| --- | --- |
| 22/tcp | SSH, mejor solo desde tus direcciones |
| 80/tcp | El certificado y la redirección a HTTPS |
| 443/tcp | El sitio |
| 443/udp | HTTP/3 (opcional) |

Docker abre los puertos que publica un contenedor aunque `ufw` los bloquee. Este proyecto publica solo el 80 y el 443.

## 3. Archivos y configuración

En el servidor:

```sh
git clone https://github.com/stescobedo92/vela-packages-io.git
cd vela-packages-io/deploy
cp .env.example .env
nano .env
sudo install -d -o 1654 -g 1654 -m 700 keys backups
```

En `.env`, escribe `VELA_DOMAIN` y las dos imágenes. Hay dos formas de obtenerlas:

- **Descargarlas.** El workflow *Container images* publica las dos cuando subes una etiqueta como `v1.0.0`. Los paquetes nuevos
  de `ghcr.io` son privados: hazlos públicos en su configuración, o ejecuta `docker login ghcr.io` en el servidor.
- **Construirlas en el servidor.** Clona el repositorio del compilador junto a este, quita el `#` de las cuatro líneas que `.env`
  tiene para esto y ejecuta `docker compose build`. Necesita unos 2 GB de memoria durante unos minutos.

1654 es el usuario del registro dentro de su contenedor. Nadie más puede leer esas dos carpetas.

## 4. Claves de firma, en tu computadora

El registro firma la lista de sus paquetes, y el CLI `vela` instala solo lo que cubre esa firma. Hay dos claves:

- La **clave raíz** dice qué clave de firma es válida. Nunca va al servidor. Si alguien toma el control del servidor, esta clave
  es la que te permite reemplazar la otra.
- La **clave de firma** (*targets key*) firma los paquetes. El servidor la necesita.

Créalas en tu computadora (con tu imagen del registro):

```sh
mkdir vela-trust
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/vela-trust:/out" ghcr.io/OWNER/vela-registry:1.0.0 init-trust --out /out/production
```

En Windows, en PowerShell:

```powershell
mkdir vela-trust
docker run --rm -v "${PWD}/vela-trust:/out" ghcr.io/OWNER/vela-registry:1.0.0 init-trust --out /out/production
```

El comando muestra la **huella** (*fingerprint*) de la raíz. Anótala: cada persona que instala paquetes la confirma una vez, así
que publícala en un lugar que no dependa de este servidor, como el README de tu proyecto.

Después:

1. Copia `vela-trust/production/offline` en dos memorias USB, o en un gestor de contraseñas que acepte archivos, y bórrala de la
   computadora. Sin ella no puedes renovar la raíz, y todos los usuarios tendrían que confiar en una nueva.
2. Copia al servidor solo `keys`:

```sh
scp -r vela-trust/production/keys USER@packages.example.com:vela-keys
```

3. En el servidor, en `vela-packages-io/deploy`:

```sh
sudo install -o 1654 -g 1654 -m 400 ~/vela-keys/* keys/
rm -r ~/vela-keys
```

## 5. Primer arranque

```sh
docker compose up -d --wait
docker compose ps
curl https://packages.example.com/health
```

El primer arranque pide el certificado, lo que tarda unos segundos. Si falla, `docker compose logs web` dice por qué; casi
siempre es el registro DNS o el puerto 80.

Crea el primer administrador. El comando pide la contraseña:

```sh
read -rs -p 'Contraseña: ' PASSWORD; echo
printf '%s\n' "$PASSWORD" | docker compose run --rm -T --no-deps registry create-admin TU_NOMBRE tu@example.com
unset PASSWORD
```

Ahora inicia sesión en `https://packages.example.com/login`:

1. Activa la verificación en dos pasos en tu cuenta y guarda los códigos de recuperación.
2. En **Prefixes**, reserva los nombres que pertenecen a tu proyecto, para que nadie más pueda publicar con ellos.
3. Compara la huella que muestra `/docs` con la que anotaste.

`VELA_REGISTRATION=closed` deja entrar solo a las cuentas que existen. Para que cualquiera pueda registrarse y publicar, cámbialo
a `open` y ejecuta `docker compose up -d`. No hay confirmación por correo, así que revisa **Reports** de vez en cuando. El paso 12
tiene los límites de cada cuenta y explica cómo quitar un paquete malicioso.

## 6. Publicar e instalar un paquete

La página `/docs` de tu sitio tiene estos pasos con tu dirección y tu huella. Para comprobar todo el camino desde otra
computadora. El primer comando pide la clave de API. No la escribas en el comando: otros usuarios de la computadora pueden leer
los argumentos de un programa, y la terminal los guarda en su historial.

```sh
vela package login --source https://packages.example.com/v3/index.json
vela package push artifacts/NOMBRE.1.0.0.vpkg --source https://packages.example.com/v3/index.json
vela package trust --source https://packages.example.com/v3/index.json --fingerprint HUELLA
vela package add NOMBRE@1.0.0 --source https://packages.example.com/v3/index.json
```

## 7. Copias de seguridad

```sh
./backup.sh
```

Copia las cuentas, los paquetes y las estadísticas a `backups/` mientras el sitio funciona, y conserva las 14 copias más
recientes. Los archivos que no cambiaron no se copian otra vez. Para hacerlo cada noche, agrega esta línea con `crontab -e`, con tu
propia ruta:

```cron
15 3 * * * cd /home/USER/vela-packages-io/deploy && ./backup.sh >> backup.log 2>&1
```

Una copia en el mismo disco no sobrevive a la pérdida del servidor. Lleva `backups/` a otro lugar cada día. Solo root puede leerla,
porque contiene los hashes de las contraseñas. Por ejemplo, desde el crontab de root:

```cron
45 3 * * * rsync -aH --delete /home/USER/vela-packages-io/deploy/backups/ backup@otro-servidor:vela/
```

La copia no incluye `keys/`. Ya tienes esas claves en tu computadora; consérvalas.

Para volver a una copia:

```sh
./restore.sh           # muestra las copias
./restore.sh NOMBRE
```

Pruébalo una vez antes de necesitarlo. En un servidor nuevo, haz los pasos 1 a 4, pon la copia en `backups/` con
`sudo cp -a COPIA backups/ && sudo chown -R 1654:1654 backups` y ejecuta `./restore.sh NOMBRE`, que también arranca el sitio.

## 8. Actualizaciones

```sh
git pull
./update.sh WEB_IMAGE=ghcr.io/OWNER/vela-packages-web:1.1.0 REGISTRY_IMAGE=ghcr.io/OWNER/vela-registry:1.1.0
```

Hace una copia de seguridad, descarga las versiones nuevas y las arranca. Si en dos minutos no responden bien, vuelve a las
versiones que estaban funcionando, y restaura la copia si la versión nueva había cambiado la base de datos. Si encuentras un
problema más tarde:

```sh
./update.sh --rollback
```

Si construyes en el servidor, actualiza los dos repositorios con `git pull` y ejecuta `./update.sh` sin argumentos.

Caddy y .NET también reciben correcciones de seguridad. Publica una versión nueva de las imágenes cada mes, aunque no haya cambiado
nada más, e instala las actualizaciones del propio servidor (`unattended-upgrades` en Debian y Ubuntu).

## 9. Vigilancia

- **¿Funciona?** Apunta cualquier servicio de monitoreo a `https://packages.example.com/health`. Responde 200 solo cuando el
  registro puede usar su base de datos.
- **¿Qué pasó?** `docker compose logs --since 1h registry` y `docker compose logs --since 1h web`. El registro de accesos tiene la
  dirección de cada visitante, pero no contraseñas, cookies ni claves de API. Cada contenedor guarda como máximo 50 MB de logs.
- **¿Queda disco?** `df -h` y `docker system df`. Con el disco lleno nadie puede publicar. `VELA_MAX_TOTAL_GB` en `.env` detiene los
  paquetes nuevos antes de llegar a eso.
- **El certificado** se renueva solo. Un servicio de monitoreo también puede avisarte si uno está por vencer.
- **La raíz** vence un año después de crearla. El registro escribe un aviso en su log cada día desde 60 días antes.

## 10. Renovar la raíz

Hazlo cada año, en tu computadora, con las dos carpetas del paso 4 en su lugar:

```sh
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/vela-trust:/out" ghcr.io/OWNER/vela-registry:1.0.0 renew-trust --dir /out/production
```

Copia el contenido de `keys` al servidor como en el paso 4 y ejecuta `docker compose restart registry`. Los usuarios no hacen nada:
la huella que confirmaron conduce a la raíz nueva.

**Si alguien tuvo acceso al servidor**, agrega `--new-targets-key` a ese comando. La clave de firma anterior deja de ser válida.
Después compara la lista de paquetes con una copia de seguridad y cambia las contraseñas de los administradores.

## 11. Alguien olvidó su contraseña

No hay servidor de correo, así que un operador pone una nueva. Asegúrate primero de que hablas con el dueño de la cuenta.

```sh
read -rs -p 'Contraseña nueva: ' PASSWORD; echo
printf '%s\n' "$PASSWORD" | docker compose run --rm -T --no-deps registry reset-password NOMBRE
unset PASSWORD
```

Agrega `--disable-two-factor` al final si la persona también perdió el segundo factor y los códigos de recuperación. El comando
cierra las sesiones de la cuenta y borra sus claves de API, porque otra persona pudo haber creado una. El dueño crea claves nuevas.

## 12. Límites y paquetes maliciosos

Una cuenta puede publicar 200 versiones, 50 paquetes nuevos y 256 MB por día (UTC), y conservar 1 GB. Entre todas las cuentas
pueden conservar 6 GB. Los dos últimos están en `.env`; cámbialos ahí y ejecuta `docker compose up -d`. Para ver los límites de una
cuenta, o darle otros:

```sh
docker compose run --rm -T --no-deps registry set-limits NOMBRE
docker compose run --rm -T --no-deps registry set-limits NOMBRE --versions-per-day 1000 --total-bytes 4000000000
docker compose run --rm -T --no-deps registry set-limits NOMBRE --defaults
```

Estos comandos quitan lo que no debería estar. El sitio sigue funcionando:

```sh
docker compose run --rm -T --no-deps registry remove-version PAQUETE 1.2.0 --reason "roba contraseñas"
docker compose run --rm -T --no-deps registry remove-package PAQUETE --reason "roba contraseñas"
docker compose run --rm -T --no-deps registry disable-account NOMBRE --reason "publica malware"
docker compose run --rm -T --no-deps registry audit
```

Sin `--yes`, los tres primeros solo dicen lo que quitarían. Con esa opción, borran los archivos y firman otra vez la lista de
paquetes. Nadie puede volver a publicar un número de versión quitado. `disable-account` también cierra las sesiones de la cuenta,
borra sus claves de API y quita todas las versiones que publicó. `audit` muestra qué se quitó, cuándo y por qué.

Ningún comando deshace esto. Solo `import`, con el mismo archivo de antes, recupera una versión quitada. Recuerda dos cosas:

- Quien instaló la versión todavía la tiene en su caché. Avísale, por ejemplo en el README de tu proyecto.
- Las copias de seguridad anteriores todavía la contienen. Si restauras una, ejecuta el comando otra vez.

## Pasar de GitHub Pages a tu servidor

La galería pública de <https://stescobedo92.github.io/vela-packages-io/> es de solo lectura. Cuando tu servidor funcione:

1. Importa sus paquetes. Quedan a nombre del primer administrador, salvo que agregues `--owner NOMBRE`:

   ```sh
   docker compose run --rm -T --no-deps -v "$PWD/../registry/packages:/import:ro" registry import /import
   ```

2. En el repositorio de GitHub, en *Settings → Secrets and variables → Actions → Variables*, crea `GALLERY_MOVED_TO` con el valor
   `https://packages.example.com` y ejecuta el workflow *Deploy GitHub Pages*. Sus páginas envían entonces a los visitantes a la
   misma dirección en tu sitio. El feed de `registry/v3` se queda, porque los proyectos que instalaron desde él tienen su dirección
   en `vela.toml` y `vela.lock`.
3. Deja de aceptar paquetes por pull request y cambia la dirección en el README de tus proyectos.

El archivo `config.json` decide de dónde obtiene los paquetes cada versión de la galería: `"feed": "server"` en la imagen y
`"static"` en GitHub Pages. No tienes que editarlo. La galería y su registro deben compartir dominio, así que el sitio de Pages no
puede usar tu servidor directamente.

Un proyecto que usaba el feed anterior cambia el `source` de cada dependencia en su `vela.toml`, confía una vez en el registro nuevo
y ejecuta `vela package restore`.

## Desplegar desde GitHub

Es opcional y está apagado. El job *Install on the server* del workflow *Container images* se ejecuta solo si lo inicias a mano y
existe todo esto:

1. La variable `DEPLOY_ENABLED` con el valor `true`.
2. Los secretos `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PATH` (la ruta absoluta de esta carpeta en el servidor), `DEPLOY_SSH_KEY` (una
   clave creada solo para esto) y `DEPLOY_KNOWN_HOSTS` (la salida de `ssh-keyscan packages.example.com`, comparada con la clave real
   del servidor).
3. Mejor aún, revisores obligatorios en el entorno `production`.

Quien puede usar Docker en el servidor lo controla por completo. Con esta clave en GitHub, tu cuenta de GitHub también.

## Cuando algo falla

| Lo que ves | Qué hacer |
| --- | --- |
| El navegador dice que la conexión no es segura | `docker compose logs web`. Revisa el registro DNS y que el puerto 80 esté abierto. |
| `registry` no está sano y el log dice que `/keys` necesita archivos | Faltan los archivos del paso 4, o no pertenecen al usuario 1654. |
| El inicio de sesión responde `https_required` o `csrf_rejected` | La dirección del navegador no es `https://` más `VELA_DOMAIN`. |
| Docker dice que el rango de direcciones se solapa | Pon en `VELA_INTERNAL_SUBNET` un rango libre. |
| Docker no puede crear la red por IPv6 | Pon `VELA_IPV6=false`. |
| `vela` dice que la firma venció | El registro estuvo apagado varios días, o no puede escribir. Mira su log. |
| El log de `web` menciona el tamaño del búfer UDP | Opcional, para un HTTP/3 más rápido: `sudo sysctl -w net.core.rmem_max=7500000 net.core.wmem_max=7500000`. |
