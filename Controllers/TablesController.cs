using CafeOrderSystem.Data;
using CafeOrderSystem.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CafeOrderSystem.Controllers;

public class CreateTableRequest
{
    [System.ComponentModel.DataAnnotations.Range(1, 1000)]
    public int Number { get; set; }
}

[ApiController]
[Route("api/tables")]
[Authorize(Roles = "Admin")]
public class TablesController : ControllerBase
{
    private readonly CafeDbContext _db;

    public TablesController(CafeDbContext db)
    {
        _db = db;
    }

    private string TenantId => User.FindFirst("tenantId")?.Value ?? string.Empty;

    [HttpGet]
    public async Task<IActionResult> List()
    {
        var tables = await _db.CafeTables.AsNoTracking()
            .Where(t => t.TenantId == TenantId)
            .OrderBy(t => t.Number)
            .Select(t => new { id = t.Id, number = t.Number })
            .ToListAsync();

        return Ok(tables);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateTableRequest request)
    {
        var exists = await _db.CafeTables.AnyAsync(t => t.TenantId == TenantId && t.Number == request.Number);
        if (exists)
        {
            return Conflict(new { message = $"Table {request.Number} already exists." });
        }

        var table = new CafeTable { TenantId = TenantId, Number = request.Number };
        _db.CafeTables.Add(table);
        await _db.SaveChangesAsync();

        return StatusCode(StatusCodes.Status201Created, new { id = table.Id, number = table.Number });
    }

    [HttpDelete("{number:int}")]
    public async Task<IActionResult> Delete(int number)
    {
        var table = await _db.CafeTables.FirstOrDefaultAsync(t => t.TenantId == TenantId && t.Number == number);
        if (table is null)
        {
            return NotFound();
        }

        _db.CafeTables.Remove(table);
        await _db.SaveChangesAsync();
        return NoContent();
    }
}
