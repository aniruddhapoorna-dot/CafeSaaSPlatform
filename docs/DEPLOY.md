# Deploy on a Hostinger VPS (Docker + Caddy, SQLite on a volume)

The app and the database run in Docker on one small VPS. Caddy sits in front and handles HTTPS automatically.
Files: `Dockerfile`, `docker-compose.yml`, `Caddyfile`, `.env.example`.

## On the server (after you have an Ubuntu VPS and its terminal)
1. Install Docker if the image did not include it: `curl -fsSL https://get.docker.com | sh`
2. Get the code: `git clone --branch pilot-build https://github.com/aniruddhapoorna-dot/CafeSaaSPlatform.git cafe && cd cafe`
3. Create the settings file: `cp .env.example .env`, then `nano .env` and fill in `JWT_KEY` (run `openssl rand -base64 48` and paste the result) and `ADMIN_PASSWORD`. Set `DOMAIN` once your domain points at the server; leave `:80` to test first.
4. Start it: `docker compose up -d --build` (the first build takes several minutes).
5. Check: `docker compose ps` (both running) and open `http://<server-ip>/healthz`.

## Updating later
`cd cafe && git pull && docker compose up -d --build`. The database volume is kept.

## Backups (do this nightly for the first week)
The database is one file in the `cafe_data` volume. After closing time:
`docker compose stop app && docker run --rm -v cafe_cafe_data:/data -v "$PWD":/backup alpine cp /data/cafe.db /backup/cafe-$(date +%F).db && docker compose start app`
(the volume name is `<folder>_cafe_data`; check with `docker volume ls`). Also enable Hostinger's own backups/snapshots if your plan offers them.

## Logs
`docker compose logs -f app`

## Changing the data model later
The schema is created with `EnsureCreated` (fine for the pilot). Before you change the entities, move to EF Core migrations, otherwise existing databases will not be updated.

---

# Alternative: Fly.io (one machine, SQLite on a volume)


Why this shape: the API serves the Angular app too, so there is one thing to deploy. SQLite is a single file, so run
**exactly one machine** with a **volume**; WebSockets (SignalR) work out of the box. Any host that runs a Docker image
and offers a persistent disk works the same way (Render with a disk, Railway with a volume, a VPS with `docker run -v`).

## One-time setup

1. Install flyctl and sign in: <https://fly.io/docs/flyctl/install/> then `fly auth login`.
2. In the repo root, pick a unique app name: edit `app = "..."` in `fly.toml` (or `fly launch --no-deploy --copy-config`).
3. Create the volume (same region as `primary_region`):
   `fly volumes create cafe_data --size 1 --region bom`
4. Set the secrets (generate the key; never reuse the old one from git history):

   PowerShell:
   ```
   $bytes = New-Object byte[] 48
   [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
   $key = [Convert]::ToBase64String($bytes)
   fly secrets set JwtSettings__Key="$key" `
     Bootstrap__TenantId="mysuru-coffee-bar" Bootstrap__TenantName="Mysuru Coffee Bar" `
     Bootstrap__AdminUsername="owner" Bootstrap__AdminPassword="choose-a-long-password" Bootstrap__TableCount="12"
   ```
   `Bootstrap__*` only runs when the database has no cafes yet. It creates the cafe, the admin login and the tables.
   After the first start you can remove the password: `fly secrets unset Bootstrap__AdminPassword`.
5. Deploy: `fly deploy --ha=false` (`--ha=false` keeps a single machine; do not scale SQLite to 2+ machines).
6. Open `https://<app>.fly.dev/admin/login`, sign in, add the menu, then print the QR codes (Tables & QR).

## Every later deploy
`fly deploy --ha=false`. The volume (database) is kept.

## Backups
- Fly takes daily volume snapshots automatically (`fly volumes snapshots list cafe_data`), kept for a few days.
- Before opening day, take a manual copy too: `fly ssh sftp get /data/cafe.db ./cafe-backup.db`.

## Logs and health
`fly logs`, `fly status`. Health endpoint: `/healthz`.

## Changing the data model later
The schema is created with `EnsureCreated` (fine for the pilot). Before you change the entities, move to EF Core
migrations (`dotnet ef migrations add Initial`), otherwise existing databases will not be updated.

## Custom domain
`fly certs add order.mysurucoffeebar.com`, then add the DNS records it prints. QR codes use the address you are browsing when you
print them, so open the admin on the final domain before printing.
