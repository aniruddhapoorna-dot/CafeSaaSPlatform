using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using CafeOrderSystem.Data;
using CafeOrderSystem.Hubs;
using CafeOrderSystem.Interfaces;
using CafeOrderSystem.Repositories;
using CafeOrderSystem.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

// ---- F-1: the JWT signing key must come from outside the repo ----
const int MinJwtKeyBytes = 32; // HS256 wants at least 256 bits
var usedEphemeralKey = false;

var jwtKey = builder.Configuration["JwtSettings:Key"];

if (string.IsNullOrWhiteSpace(jwtKey))
{
    if (!builder.Environment.IsDevelopment())
    {
        throw new InvalidOperationException(
            "JwtSettings:Key is not configured. Set the environment variable " +
            "JwtSettings__Key (or user-secrets locally) to a random value of at least 32 bytes.");
    }

    // Development only: throwaway key, new on every start.
    jwtKey = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
    builder.Configuration["JwtSettings:Key"] = jwtKey;
    usedEphemeralKey = true;
}
else if (Encoding.UTF8.GetBytes(jwtKey).Length < MinJwtKeyBytes)
{
    throw new InvalidOperationException(
        $"JwtSettings:Key is too short ({Encoding.UTF8.GetBytes(jwtKey).Length} bytes). " +
        $"It must be at least {MinJwtKeyBytes} bytes.");
}

var jwtSettings = builder.Configuration.GetSection("JwtSettings");
var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));

// ---- Services ----
builder.Services
    .AddControllers(o => o.SuppressImplicitRequiredAttributeForNonNullableReferenceTypes = true)
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

builder.Services
    .AddSignalR()
    .AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

// Only needed when the Angular dev server calls the API directly (the dev proxy normally avoids this).
var corsOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>();
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        if (corsOrigins.Length > 0)
        {
            policy.WithOrigins(corsOrigins).AllowAnyHeader().AllowAnyMethod().AllowCredentials();
        }
    });
});

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        // Keep claim names exactly as TokenService writes them ("name", "role", "tenantId", "sub").
        options.MapInboundClaims = false;
        options.RequireHttpsMetadata = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtSettings["Issuer"],
            ValidateAudience = true,
            ValidAudience = jwtSettings["Audience"],
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = signingKey,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(1),
            NameClaimType = "name",
            RoleClaimType = "role"
        };

        // Browsers cannot set headers on a WebSocket, so SignalR sends the token in the query string.
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                if (!string.IsNullOrEmpty(accessToken) &&
                    context.HttpContext.Request.Path.StartsWithSegments("/hubs"))
                {
                    context.Token = accessToken;
                }
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();

// Brute-force and spam protection (per client IP).
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    static string ClientKey(HttpContext context) =>
        $"{context.Request.Headers["X-Tenant-ID"].FirstOrDefault()}|{context.Connection.RemoteIpAddress}";

    options.AddPolicy("login", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            ClientKey(context),
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 20,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));

    // A whole cafe usually shares one public IP (wifi), so keep this generous.
    options.AddPolicy("order", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            ClientKey(context),
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 120,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));
});

// The host (Fly.io, Render, ...) terminates TLS and forwards the real client IP.
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});

var connectionString = builder.Configuration.GetConnectionString("Default") ?? "Data Source=cafe.db";
builder.Services.AddDbContext<CafeDbContext>(options => options.UseSqlite(connectionString));

builder.Services.AddScoped<IMenuRepository, MenuRepository>();
builder.Services.AddScoped<IOrderRepository, OrderRepository>();
builder.Services.AddScoped<ITenantService, TenantService>();
builder.Services.AddSingleton<TokenService>();

if (builder.Environment.IsDevelopment())
{
    builder.Services.AddEndpointsApiExplorer();
    builder.Services.AddSwaggerGen(c =>
    {
        c.SwaggerDoc("v1", new OpenApiInfo { Title = "Cafe Order System", Version = "v1" });
        c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
        {
            Name = "Authorization",
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            In = ParameterLocation.Header,
            Description = "Paste the token from POST /api/auth/login"
        });
        c.AddSecurityRequirement(new OpenApiSecurityRequirement
        {
            {
                new OpenApiSecurityScheme
                {
                    Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
                },
                Array.Empty<string>()
            }
        });
    });
}

var app = builder.Build();

if (usedEphemeralKey)
{
    app.Logger.LogWarning(
        "JwtSettings:Key was not configured. Using a temporary key for this run; " +
        "tokens will stop working when the app restarts.");
}

// ---- Database: create the file, switch to WAL, seed the first cafe ----
var dataSource = new SqliteConnectionStringBuilder(connectionString).DataSource;
var dataDirectory = string.IsNullOrWhiteSpace(dataSource) ? null : Path.GetDirectoryName(Path.GetFullPath(dataSource));
if (!string.IsNullOrEmpty(dataDirectory))
{
    Directory.CreateDirectory(dataDirectory);
}

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<CafeDbContext>();
    // EnsureCreated builds the schema on first start. When the model changes later, switch to EF migrations.
    db.Database.EnsureCreated();
    db.Database.ExecuteSqlRaw("PRAGMA journal_mode=WAL;");
    await DbSeeder.SeedAsync(db, app.Configuration, app.Environment, app.Logger);
}

// ---- Pipeline ----
app.UseForwardedHeaders();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// Never cache index.html, so a new deploy is picked up straight away. Hashed assets can be cached.
var staticFileOptions = new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        if (ctx.File.Name.Equals("index.html", StringComparison.OrdinalIgnoreCase))
        {
            ctx.Context.Response.Headers.CacheControl = "no-cache, no-store";
        }
    }
};

// Static files must run BEFORE routing: once a request matches an endpoint (our catch-all SPA
// fallback matches everything), the static file middleware skips it and index.html would be
// returned for /main-*.js too. So serve files first, then route.
app.UseDefaultFiles();
app.UseStaticFiles(staticFileOptions);

app.UseRouting();
app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/healthz", () => Results.Ok(new { status = "ok" }));
app.MapControllers();
app.MapHub<OrdersHub>("/hubs/orders");

// Angular routes (/cafe/..., /admin/...) fall back to index.html; unknown /api and /hubs stay real 404s.
app.MapFallbackToFile("{*path:regex(^(?!api/|hubs/).*$)}", "index.html", staticFileOptions);

app.Run();
