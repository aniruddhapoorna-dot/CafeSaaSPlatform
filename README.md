# Cafe Order System

Customers scan a table QR code, order from their phone and watch the status live. Staff see orders appear instantly.
Angular + ASP.NET Core 8 + SQLite, real-time with SignalR. Work is tracked on the GitHub Project board (see `tools/board/README.md`).

## Run it locally

Prerequisites: .NET 8 SDK, Node 22+.

```
# 1. API (http://localhost:5110) - first run seeds "mysuru-coffee-bar" with a menu and 10 tables
dotnet run --launch-profile http

# 2. Angular dev server (http://localhost:4200, proxies /api and /hubs to the API)
cd src/frontends/cafe-ui
npm install
npm start
```

Open `http://localhost:4200/cafe/mysuru-coffee-bar/table/1` as a customer and `http://localhost:4200/admin/login` as staff.
The demo admin is `admin`; the password is printed once in the API console on first run, or set it first:
`dotnet user-secrets set "Seed:AdminPassword" "pick-a-password"` (before the first run, or delete `cafe.db` to reseed).

## Secrets and configuration

| Setting | Where | Notes |
|---|---|---|
| `JwtSettings:Key` | user-secrets locally, env var `JwtSettings__Key` in production | Required in production, at least 32 bytes. In Development a temporary key is generated if missing. |
| `ConnectionStrings:Default` | `appsettings.json` / env `ConnectionStrings__Default` | SQLite file; `/data/cafe.db` in Docker. |
| `Bootstrap:*` | env vars | Creates the first cafe + admin when the database is empty (see `docs/DEPLOY.md`). |
| `Cors:AllowedOrigins` | `appsettings.json` | Only needed if the Angular app is served from another origin. |

Local secret: `dotnet user-secrets set "JwtSettings:Key" "<48 random bytes, base64>"`.

## Deploy
See [`docs/DEPLOY.md`](docs/DEPLOY.md) and [`docs/LAUNCH-CHECKLIST.md`](docs/LAUNCH-CHECKLIST.md).

## How it fits together
- `Controllers/`: `auth`, `menu`, `tables`, `orders`, `tenant`. Admin endpoints take the cafe from the JWT; customer endpoints take it from the `X-Tenant-ID` header set from the QR link.
- `Hubs/OrdersHub.cs`: admins join their cafe's group; customers watch one order by its unguessable id.
- The server decides prices: the client sends menu item ids and quantities only.
- `src/frontends/cafe-ui`: customer pages (`/cafe/:tenant/table/:n`, `/order/:id`) and admin pages (`/admin/orders|menu|tables`).
