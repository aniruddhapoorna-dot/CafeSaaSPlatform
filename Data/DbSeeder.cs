using System.Security.Cryptography;
using CafeOrderSystem.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace CafeOrderSystem.Data;

/// <summary>
/// Creates the first cafe when the database is empty.
///  - If Bootstrap:TenantId is configured (any environment): creates that cafe, its admin login and tables.
///  - Otherwise, in Development only: creates "mysuru-coffee-bar" (Mysuru Coffee Bar) with a sample menu.
/// </summary>
public static class DbSeeder
{
    public static async Task SeedAsync(CafeDbContext db, IConfiguration config, IHostEnvironment env, ILogger logger)
    {
        if (await db.Tenants.AnyAsync())
        {
            return;
        }

        var bootstrapId = config["Bootstrap:TenantId"]?.Trim().ToLowerInvariant();
        if (!string.IsNullOrEmpty(bootstrapId))
        {
            await BootstrapAsync(db, config, logger, bootstrapId);
            return;
        }

        if (env.IsDevelopment())
        {
            await SeedDemoAsync(db, config, logger);
            return;
        }

        logger.LogWarning(
            "The database has no cafes. Set Bootstrap__TenantId, Bootstrap__TenantName, Bootstrap__AdminUsername " +
            "and Bootstrap__AdminPassword and restart to create the first one.");
    }

    private static async Task BootstrapAsync(CafeDbContext db, IConfiguration config, ILogger logger, string tenantId)
    {
        var name = config["Bootstrap:TenantName"];
        var username = (config["Bootstrap:AdminUsername"] ?? "admin").Trim().ToLowerInvariant();
        var password = config["Bootstrap:AdminPassword"];
        var tableCount = int.TryParse(config["Bootstrap:TableCount"], out var parsed) ? parsed : 10;

        if (string.IsNullOrWhiteSpace(password) || password.Length < 8)
        {
            throw new InvalidOperationException(
                "Bootstrap:AdminPassword must be set to at least 8 characters to create the first cafe.");
        }

        tableCount = Math.Clamp(tableCount, 1, 200);

        var tenant = new Tenant { Id = tenantId, Name = string.IsNullOrWhiteSpace(name) ? tenantId : name.Trim() };
        db.Tenants.Add(tenant);
        db.Users.Add(NewAdmin(tenant.Id, username, password));

        for (var number = 1; number <= tableCount; number++)
        {
            db.CafeTables.Add(new CafeTable { TenantId = tenant.Id, Number = number });
        }

        await db.SaveChangesAsync();
        logger.LogInformation(
            "Created cafe '{TenantId}' with admin '{Username}' and {Tables} tables. " +
            "You can now remove Bootstrap__AdminPassword from the host's secrets.",
            tenant.Id, username, tableCount);
    }

    private static async Task SeedDemoAsync(CafeDbContext db, IConfiguration config, ILogger logger)
    {
        var tenant = new Tenant { Id = "mysuru-coffee-bar", Name = "Mysuru Coffee Bar" };
        db.Tenants.Add(tenant);

        // Password comes from user-secrets (Seed:AdminPassword); otherwise one is generated and shown once.
        var adminPassword = config["Seed:AdminPassword"];
        var generated = false;
        if (string.IsNullOrWhiteSpace(adminPassword))
        {
            adminPassword = GeneratePassword();
            generated = true;
        }

        db.Users.Add(NewAdmin(tenant.Id, "admin", adminPassword));

        for (var number = 1; number <= 10; number++)
        {
            db.CafeTables.Add(new CafeTable { TenantId = tenant.Id, Number = number });
        }

        db.MenuItems.AddRange(
            Item(tenant.Id, "Masala Chai", "Hot spiced milk tea", "Beverages", 40m),
            Item(tenant.Id, "Filter Coffee", "South Indian style filter coffee", "Beverages", 60m),
            Item(tenant.Id, "Cappuccino", "Espresso with steamed milk foam", "Beverages", 120m),
            Item(tenant.Id, "Cold Coffee", "Chilled blended coffee with ice cream", "Beverages", 140m),
            Item(tenant.Id, "Fresh Lime Soda", "Sweet or salted", "Beverages", 70m),
            Item(tenant.Id, "Veg Sandwich", "Grilled vegetable sandwich", "Snacks", 90m),
            Item(tenant.Id, "Paneer Wrap", "Spiced paneer in a soft wrap", "Snacks", 130m),
            Item(tenant.Id, "Chocolate Brownie", "Warm brownie with chocolate sauce", "Desserts", 110m));

        await db.SaveChangesAsync();

        logger.LogInformation("Seeded Mysuru Coffee Bar 'mysuru-coffee-bar' with 10 tables and 8 menu items.");
        if (generated)
        {
            logger.LogWarning(
                "Generated admin login for mysuru-coffee-bar -> username: admin  password: {Password}  " +
                "(shown only once; set Seed:AdminPassword with user-secrets to choose your own)",
                adminPassword);
        }
    }

    private static AppUser NewAdmin(string tenantId, string username, string password)
    {
        var admin = new AppUser { TenantId = tenantId, Username = username, Role = "Admin" };
        admin.PasswordHash = new PasswordHasher<AppUser>().HashPassword(admin, password);
        return admin;
    }

    private static MenuItem Item(string tenantId, string name, string description, string category, decimal price) =>
        new()
        {
            TenantId = tenantId,
            Name = name,
            Description = description,
            Category = category,
            Price = price,
            IsAvailable = true
        };

    private static string GeneratePassword()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
        var result = new char[14];
        for (var i = 0; i < result.Length; i++)
        {
            result[i] = chars[RandomNumberGenerator.GetInt32(chars.Length)];
        }
        return new string(result);
    }
}
