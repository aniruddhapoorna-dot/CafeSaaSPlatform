# Deploy (Fly.io, one machine, SQLite on a volume)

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
