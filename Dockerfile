# One image: the .NET API also serves the built Angular app (from wwwroot).

# ---- 1. Build the Angular app ----
FROM node:22-alpine AS web
WORKDIR /web
COPY src/frontends/cafe-ui/package.json src/frontends/cafe-ui/package-lock.json ./
RUN npm ci
COPY src/frontends/cafe-ui/ ./
RUN npx ng build

# ---- 2. Build the API ----
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY CafeOrderSystem.csproj ./
RUN dotnet restore
COPY . .
RUN dotnet publish CafeOrderSystem.csproj -c Release -o /out --no-restore

# ---- 3. Run ----
FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
COPY --from=build /out ./
COPY --from=web /web/dist/cafe-ui/browser ./wwwroot

ENV ASPNETCORE_URLS=http://+:8080 \
    ASPNETCORE_ENVIRONMENT=Production \
    ConnectionStrings__Default="Data Source=/data/cafe.db"

# The SQLite file lives on a mounted volume at /data (see fly.toml). Runs as root because
# host volumes are usually root-owned; tighten this when you move to Postgres.
VOLUME /data
EXPOSE 8080
ENTRYPOINT ["dotnet", "CafeOrderSystem.dll"]
