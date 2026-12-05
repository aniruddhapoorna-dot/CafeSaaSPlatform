using CafeOrderSystem.Data;
using CafeOrderSystem.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CafeOrderSystem.Controllers;

[ApiController]
[Route("api/tenant")]
public class TenantController : ControllerBase
{
    private readonly ITenantService _tenants;
    private readonly CafeDbContext _db;

    public TenantController(ITenantService tenants, CafeDbContext db)
    {
        _tenants = tenants;
        _db = db;
    }

    /// <summary>The cafe the request is for (from the QR link header, or the admin's token). Used for the page title.</summary>
    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> Get()
    {
        var tenantId = await _tenants.ResolveActiveTenantIdAsync(HttpContext);
        if (tenantId is null)
        {
            return NotFound(new { message = "Unknown cafe." });
        }

        var name = await _db.Tenants.AsNoTracking()
            .Where(t => t.Id == tenantId)
            .Select(t => t.Name)
            .FirstAsync();

        return Ok(new { id = tenantId, name });
    }
}
