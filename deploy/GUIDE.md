# Run Vela Packages on your own server

[Español](GUIA.md)

This guide takes an empty Linux server to a working package registry with HTTPS. It uses two containers: `web` (Caddy with the
gallery) and `registry` (accounts, packages and signatures). Only `web` can be reached from the internet.

To try everything on your own computer first, run `npm run stack` in the root of this repository and open
<http://localhost:8080>.

## What you need

- A server with a public IP address, 1 CPU, 1 GB of memory and 20 GB of disk. In our tests the two containers used about 60 MB
  of memory, and the registry can never use more than 640 MB. The disk is for the packages and their backups. amd64 and arm64
  work.
- [Docker Engine](https://docs.docker.com/engine/install/) 28 or later, with Docker Compose. Install it from Docker's own
  repository, not from the distribution's.
- A domain name, here `packages.example.com`.
- Your own computer with Docker, to create the signing keys away from the server.

## 1. DNS

Create an `A` record from `packages.example.com` to the IPv4 address of the server. Create an `AAAA` record only if the server
has a working IPv6 address: a wrong one makes the certificate fail. Check it before you continue:

```sh
dig +short packages.example.com
```

If the domain has `CAA` records, they must allow `letsencrypt.org`.

## 2. Firewall

Open these ports in the firewall of your provider, and in the server's own if it has one:

| Port | For |
| --- | --- |
| 22/tcp | SSH, better only from your addresses |
| 80/tcp | The certificate, and the redirect to HTTPS |
| 443/tcp | The site |
| 443/udp | HTTP/3 (optional) |

Docker opens the ports that a container publishes even when `ufw` blocks them. This project publishes only 80 and 443.

## 3. Files and settings

On the server:

```sh
git clone https://github.com/stescobedo92/vela-packages-io.git
cd vela-packages-io/deploy
cp .env.example .env
nano .env
sudo install -d -o 1654 -g 1654 -m 700 keys backups
```

In `.env`, set `VELA_DOMAIN` and the two images. There are two ways to get the images:

- **Download them.** The workflow *Container images* publishes both when you push a tag such as `v1.0.0`. New packages on
  `ghcr.io` are private: make them public in their settings, or run `docker login ghcr.io` on the server.
- **Build them on the server.** Clone the compiler repository next to this one, remove the `#` of the four lines that `.env`
  has for this, and run `docker compose build`. It needs about 2 GB of memory for a few minutes.

1654 is the user of the registry inside its container. Nobody else can read the two folders.

## 4. Signing keys, on your own computer

The registry signs the list of its packages, and the `vela` CLI installs only what that signature covers. There are two keys:

- The **root key** says which signing key is valid. It never goes to the server. If somebody takes over the server, this key
  is what lets you replace the other one.
- The **targets key** signs the packages. The server needs it.

Create them on your computer (use your registry image):

```sh
mkdir vela-trust
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/vela-trust:/out" ghcr.io/OWNER/vela-registry:1.0.0 init-trust --out /out/production
```

On Windows, in PowerShell:

```powershell
mkdir vela-trust
docker run --rm -v "${PWD}/vela-trust:/out" ghcr.io/OWNER/vela-registry:1.0.0 init-trust --out /out/production
```

The command prints the **fingerprint** of the root. Write it down: everybody who installs packages confirms it once, so publish
it somewhere that does not depend on this server, such as the README of your project.

Then:

1. Copy `vela-trust/production/offline` to two USB drives, or to a password manager that accepts files, and delete it from the
   computer. Without it you cannot renew the root, and every user would have to trust a new one.
2. Copy only `keys` to the server:

```sh
scp -r vela-trust/production/keys USER@packages.example.com:vela-keys
```

3. On the server, in `vela-packages-io/deploy`:

```sh
sudo install -o 1654 -g 1654 -m 400 ~/vela-keys/* keys/
rm -r ~/vela-keys
```

## 5. First start

```sh
docker compose up -d --wait
docker compose ps
curl https://packages.example.com/health
```

The first start asks for the certificate, which takes a few seconds. If it fails, `docker compose logs web` says why; it is
almost always the DNS record or port 80.

Create the first administrator. The command asks for the password:

```sh
read -rs -p 'Password: ' PASSWORD; echo
printf '%s\n' "$PASSWORD" | docker compose run --rm -T --no-deps registry create-admin YOUR_NAME you@example.com
unset PASSWORD
```

Now sign in at `https://packages.example.com/login`:

1. Turn on two-factor sign-in in your account, and keep the recovery codes.
2. In **Prefixes**, reserve the names that belong to your project, so that nobody else can publish under them.
3. Compare the fingerprint in `/docs` with the one you wrote down.

`VELA_REGISTRATION=closed` lets in only the accounts that exist. To let anybody register and publish, set it to `open` and run
`docker compose up -d`. There is no email confirmation, so look at **Reports** from time to time. Step 12 has the limits of each
account and says how to remove a malicious package.

## 6. Publish and install a package

The page `/docs` of your site has these steps with your own address and fingerprint. To check the whole path from another
computer. The first command asks for the API key. Do not write the key in the command: other users of the computer can read
the arguments of a program, and the shell keeps them in its history.

```sh
vela package login --source https://packages.example.com/v3/index.json
vela package push artifacts/NAME.1.0.0.vpkg --source https://packages.example.com/v3/index.json
vela package trust --source https://packages.example.com/v3/index.json --fingerprint FINGERPRINT
vela package add NAME@1.0.0 --source https://packages.example.com/v3/index.json
```

## 7. Backups

```sh
./backup.sh
```

It copies accounts, packages and statistics to `backups/` while the site runs, and keeps the 14 newest copies. Files that did
not change are not copied again. To run it every night, add this line with `crontab -e`, with your own path:

```cron
15 3 * * * cd /home/USER/vela-packages-io/deploy && ./backup.sh >> backup.log 2>&1
```

A copy on the same disk does not survive the loss of the server. Copy `backups/` to another place every day. Only root can read
it, because it has the password hashes. For example, from root's crontab:

```cron
45 3 * * * rsync -aH --delete /home/USER/vela-packages-io/deploy/backups/ backup@other-server:vela/
```

The backup does not include `keys/`. You already have them on your computer; keep them.

To go back to a copy:

```sh
./restore.sh           # lists the copies
./restore.sh NAME
```

Try it once before you need it. On a new server, do steps 1 to 4, put the copy in `backups/` with
`sudo cp -a COPY backups/ && sudo chown -R 1654:1654 backups`, and run `./restore.sh NAME`, which also starts the site.

## 8. Updates

```sh
git pull
./update.sh WEB_IMAGE=ghcr.io/OWNER/vela-packages-web:1.1.0 REGISTRY_IMAGE=ghcr.io/OWNER/vela-registry:1.1.0
```

It makes a backup, downloads the new versions and starts them. If they are not healthy in two minutes it goes back to the
versions that were running, and restores the backup if the new version had changed the database. If you find a problem later:

```sh
./update.sh --rollback
```

When you build on the server, update both repositories with `git pull` and run `./update.sh` without arguments.

Caddy and .NET receive security fixes too. Publish a new version of the images every month, even if nothing else changed, and
install the updates of the server itself (`unattended-upgrades` on Debian and Ubuntu).

## 9. Watch it

- **Is it up?** Point any uptime service at `https://packages.example.com/health`. It answers 200 only when the registry can use
  its database.
- **What happened?** `docker compose logs --since 1h registry` and `docker compose logs --since 1h web`. The access log has the
  address of each visitor, but no passwords, cookies or API keys. Each container keeps at most 50 MB of logs.
- **Is there disk left?** `df -h` and `docker system df`. When the disk is full, nobody can publish. `VELA_MAX_TOTAL_GB` in `.env`
  stops new packages before that.
- **The certificate** renews on its own. An uptime service can also warn you when one is about to expire.
- **The root** expires one year after you created it. The registry writes a warning to its log every day from 60 days before.

## 10. Renew the root

Do it every year, on your own computer, with the two folders of step 4 in place:

```sh
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/vela-trust:/out" ghcr.io/OWNER/vela-registry:1.0.0 renew-trust --dir /out/production
```

Copy the content of `keys` to the server as in step 4, and run `docker compose restart registry`. Users do nothing: the
fingerprint they confirmed leads to the new root.

**If somebody had access to the server**, add `--new-targets-key` to that command. The old signing key stops being valid. Then
check the list of packages against a backup, and change the passwords of the administrators.

## 11. Somebody forgot the password

There is no email server, so an operator sets a new one. Make sure first that you are talking with the owner of the account.

```sh
read -rs -p 'New password: ' PASSWORD; echo
printf '%s\n' "$PASSWORD" | docker compose run --rm -T --no-deps registry reset-password NAME
unset PASSWORD
```

Add `--disable-two-factor` at the end if the person also lost the second factor and the recovery codes. The command ends the
sessions of the account and deletes its API keys, because somebody else may have made one. The person creates new keys.

## 12. Limits, and malicious packages

One account may publish 200 versions, 50 new packages and 256 MB per day (UTC), and keep 1 GB. All the accounts together may keep
6 GB. `.env` has the last two; change them there and run `docker compose up -d`. To show the limits of one account, or to give it
others:

```sh
docker compose run --rm -T --no-deps registry set-limits NAME
docker compose run --rm -T --no-deps registry set-limits NAME --versions-per-day 1000 --total-bytes 4000000000
docker compose run --rm -T --no-deps registry set-limits NAME --defaults
```

These commands remove what should not be there. The site keeps running:

```sh
docker compose run --rm -T --no-deps registry remove-version PACKAGE 1.2.0 --reason "steals passwords"
docker compose run --rm -T --no-deps registry remove-package PACKAGE --reason "steals passwords"
docker compose run --rm -T --no-deps registry disable-account NAME --reason "publishes malware"
docker compose run --rm -T --no-deps registry audit
```

Without `--yes`, the first three only say what they would remove. With it, they delete the files and sign the list of packages
again. Nobody can publish a removed version number again. `disable-account` also ends the sessions of the account, deletes its API
keys, and removes every version that it published. `audit` lists what was removed, when, and why.

There is no command that undoes this. Only `import`, with the same file as before, brings a removed version back. Two things to
remember:

- People who installed the version still have it in their cache. Tell them, for example in the README of your project.
- Backups made before still contain it. If you restore one, run the command again.

## Move from GitHub Pages

The public gallery at <https://stescobedo92.github.io/vela-packages-io/> is read-only. When your server works:

1. Import its packages. They belong to the first administrator, unless you add `--owner NAME`:

   ```sh
   docker compose run --rm -T --no-deps -v "$PWD/../registry/packages:/import:ro" registry import /import
   ```

2. In the repository on GitHub, under *Settings → Secrets and variables → Actions → Variables*, create `GALLERY_MOVED_TO` with
   the value `https://packages.example.com`, and run the workflow *Deploy GitHub Pages*. Its pages then send visitors to the same
   address on your site. The feed under `registry/v3` stays, because projects that installed from it have its address in their
   `vela.toml` and `vela.lock`.
3. Stop accepting packages by pull request, and change the address in the README of your projects.

The file `config.json` decides where a build of the gallery gets its packages: `"feed": "server"` in the image, and `"static"` on
GitHub Pages. You do not have to edit it. The gallery and its registry must share one domain, so the Pages site cannot use your
server directly.

A project that used the old feed changes the `source` of each dependency in its `vela.toml`, trusts the new registry once, and
runs `vela package restore`.

## Deploy from GitHub

This is optional and off. The job *Install on the server* of the workflow *Container images* runs only when you start it by hand
and all of this exists:

1. The variable `DEPLOY_ENABLED` with the value `true`.
2. The secrets `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PATH` (the absolute path of this folder on the server), `DEPLOY_SSH_KEY` (a
   key made only for this) and `DEPLOY_KNOWN_HOSTS` (the output of `ssh-keyscan packages.example.com`, compared with the server's
   real key).
3. Better still, required reviewers in the environment `production`.

Whoever can use Docker on the server controls it completely. With this key in GitHub, your GitHub account does too.

## When something fails

| What you see | What to do |
| --- | --- |
| The browser says that the connection is not secure | `docker compose logs web`. Check the DNS record and that port 80 is open. |
| `registry` is not healthy, and the log says that `/keys` needs files | The files of step 4 are missing, or do not belong to user 1654. |
| Sign-in answers `https_required` or `csrf_rejected` | The address in the browser is not `https://` plus `VELA_DOMAIN`. |
| Docker says that the address pool overlaps | Set `VELA_INTERNAL_SUBNET` to a free range. |
| Docker cannot create the network because of IPv6 | Set `VELA_IPV6=false`. |
| `vela` says that the signature expired | The registry was off for days, or cannot write. Look at its log. |
| The log of `web` mentions the UDP buffer size | Optional, for faster HTTP/3: `sudo sysctl -w net.core.rmem_max=7500000 net.core.wmem_max=7500000`. |
