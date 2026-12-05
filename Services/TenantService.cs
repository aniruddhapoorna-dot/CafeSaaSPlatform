using CafeOrderSystem.Data;
using CafeOrderSystem.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace CafeOrderSystem.Services;

public class TenantService : ITenantService
{
    private readonly CafeDbContext _db;

    public TenantService(CafeDbContext db)
    {
        _db = db;
    }

    public async Task<string?> ResolveActiveTenantIdAsync(HttpContext httpContext)
    {
        string? id = httpContext.User.Identity?.IsAuthenticated == true
            ? httpContext.User.FindFirst("tenantId")?.Value
            : httpContext.Request.Headers["X-Tenant-ID"].FirstOrDefault();

        id = id?.Trim().ToLowerInvariant();
        if (string.IsNullOrEmpty(id))
        {
            return null;
        }

        var exists = await _db.Tenants
            .AsNoTracking()
            .AnyAsync(t => t.Id == id && t.IsActive);

        return exists ? id : null;
    }
}
