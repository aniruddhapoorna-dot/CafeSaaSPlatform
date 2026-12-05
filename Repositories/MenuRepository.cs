using CafeOrderSystem.Data;
using CafeOrderSystem.Interfaces;
using CafeOrderSystem.Models;
using Microsoft.EntityFrameworkCore;

namespace CafeOrderSystem.Repositories;

public class MenuRepository : IMenuRepository
{
    private readonly CafeDbContext _context;

    public MenuRepository(CafeDbContext context)
    {
        _context = context;
    }

    public async Task<List<MenuItem>> GetAllAsync(string tenantId, bool includeUnavailable)
    {
        var query = _context.MenuItems.AsNoTracking().Where(m => m.TenantId == tenantId);

        if (!includeUnavailable)
        {
            query = query.Where(m => m.IsAvailable);
        }

        return await query
            .OrderBy(m => m.Category)
            .ThenBy(m => m.Name)
            .ToListAsync();
    }

    public Task<MenuItem?> GetByIdAsync(string tenantId, int id)
        => _context.MenuItems.FirstOrDefaultAsync(m => m.TenantId == tenantId && m.Id == id);

    public async Task AddAsync(MenuItem item)
    {
        _context.MenuItems.Add(item);
        await _context.SaveChangesAsync();
    }

    public async Task UpdateAsync(MenuItem item)
    {
        _context.MenuItems.Update(item);
        await _context.SaveChangesAsync();
    }

    public async Task<bool> DeleteAsync(string tenantId, int id)
    {
        var item = await _context.MenuItems.FirstOrDefaultAsync(m => m.TenantId == tenantId && m.Id == id);
        if (item is null)
        {
            return false;
        }

        _context.MenuItems.Remove(item);
        await _context.SaveChangesAsync();
        return true;
    }
}
