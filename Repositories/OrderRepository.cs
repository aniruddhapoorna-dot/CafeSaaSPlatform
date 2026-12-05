using CafeOrderSystem.Data;
using CafeOrderSystem.Interfaces;
using CafeOrderSystem.Models;
using Microsoft.EntityFrameworkCore;

namespace CafeOrderSystem.Repositories;

public class OrderRepository : IOrderRepository
{
    private readonly CafeDbContext _context;

    public OrderRepository(CafeDbContext context)
    {
        _context = context;
    }

    public async Task AddAsync(Order order)
    {
        _context.Orders.Add(order);
        await _context.SaveChangesAsync();
    }

    // Tracked on purpose: the controller changes the status and calls SaveChangesAsync.
    public Task<Order?> GetByIdAsync(string tenantId, int id)
        => _context.Orders
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.TenantId == tenantId && o.Id == id);

    public Task<Order?> GetByPublicIdAsync(Guid publicId)
        => _context.Orders
            .AsNoTracking()
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.PublicId == publicId);

    public Task<Order?> GetByPublicIdForUpdateAsync(Guid publicId)
        => _context.Orders
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.PublicId == publicId);

    public async Task<List<Order>> GetForTenantAsync(string tenantId, bool includeClosed)
    {
        var query = _context.Orders
            .AsNoTracking()
            .Include(o => o.Items)
            .Where(o => o.TenantId == tenantId);

        if (!includeClosed)
        {
            query = query.Where(o => o.Status != OrderStatus.Served && o.Status != OrderStatus.Cancelled);
        }

        return await query
            .OrderByDescending(o => o.CreatedAt)
            .Take(200)
            .ToListAsync();
    }

    public Task<List<Order>> GetUnpaidAsync(string tenantId)
        => _context.Orders
            .AsNoTracking()
            .Include(o => o.Items)
            .Where(o => o.TenantId == tenantId && o.PaidAt == null && o.Status != OrderStatus.Cancelled)
            .OrderBy(o => o.CreatedAt)
            .ToListAsync();

    public Task<List<Order>> GetUnpaidForTableForUpdateAsync(string tenantId, int tableNumber)
        => _context.Orders
            .Include(o => o.Items)
            .Where(o => o.TenantId == tenantId && o.TableNumber == tableNumber
                        && o.PaidAt == null && o.Status != OrderStatus.Cancelled)
            .ToListAsync();

    public Task<bool> TableExistsAsync(string tenantId, int tableNumber)
        => _context.CafeTables.AnyAsync(t => t.TenantId == tenantId && t.Number == tableNumber);

    public Task<List<MenuItem>> GetAvailableMenuItemsAsync(string tenantId, List<int> ids)
        => _context.MenuItems
            .AsNoTracking()
            .Where(m => m.TenantId == tenantId && m.IsAvailable && ids.Contains(m.Id))
            .ToListAsync();

    public Task SaveChangesAsync() => _context.SaveChangesAsync();
}
