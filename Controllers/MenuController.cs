using CafeOrderSystem.Dtos;
using CafeOrderSystem.Interfaces;
using CafeOrderSystem.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CafeOrderSystem.Controllers;

[ApiController]
[Route("api/menu")]
public class MenuController : ControllerBase
{
    private readonly IMenuRepository _menu;
    private readonly ITenantService _tenants;

    public MenuController(IMenuRepository menu, ITenantService tenants)
    {
        _menu = menu;
        _tenants = tenants;
    }

    // Admin endpoints take the cafe from the verified token only.
    private string AdminTenantId => User.FindFirst("tenantId")?.Value ?? string.Empty;

    /// <summary>Customers: the available dishes of the cafe named by the QR link.</summary>
    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<List<MenuItemResponse>>> GetMenu()
    {
        var tenantId = await _tenants.ResolveActiveTenantIdAsync(HttpContext);
        if (tenantId is null)
        {
            return NotFound(new { message = "Unknown cafe." });
        }

        var items = await _menu.GetAllAsync(tenantId, includeUnavailable: false);
        return Ok(items.Select(MenuItemResponse.From).ToList());
    }

    [HttpGet("all")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<List<MenuItemResponse>>> GetAll()
    {
        var items = await _menu.GetAllAsync(AdminTenantId, includeUnavailable: true);
        return Ok(items.Select(MenuItemResponse.From).ToList());
    }

    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<MenuItemResponse>> Create([FromBody] MenuItemRequest request)
    {
        var item = new MenuItem
        {
            TenantId = AdminTenantId,
            Name = request.Name.Trim(),
            Description = request.Description?.Trim() ?? string.Empty,
            Category = request.Category.Trim(),
            Price = request.Price,
            IsAvailable = request.IsAvailable
        };

        await _menu.AddAsync(item);
        return CreatedAtAction(nameof(GetAll), new { id = item.Id }, MenuItemResponse.From(item));
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<MenuItemResponse>> Update(int id, [FromBody] MenuItemRequest request)
    {
        var item = await _menu.GetByIdAsync(AdminTenantId, id);
        if (item is null)
        {
            return NotFound();
        }

        item.Name = request.Name.Trim();
        item.Description = request.Description?.Trim() ?? string.Empty;
        item.Category = request.Category.Trim();
        item.Price = request.Price;
        item.IsAvailable = request.IsAvailable;

        await _menu.UpdateAsync(item);
        return Ok(MenuItemResponse.From(item));
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Delete(int id)
    {
        var deleted = await _menu.DeleteAsync(AdminTenantId, id);
        return deleted ? NoContent() : NotFound();
    }
}
