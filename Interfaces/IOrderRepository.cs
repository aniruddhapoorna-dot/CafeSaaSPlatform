using CafeOrderSystem.Models;

namespace CafeOrderSystem.Interfaces;

public interface IOrderRepository
{
    Task AddAsync(Order order);
    Task<Order?> GetByIdAsync(string tenantId, int id);
    Task<Order?> GetByPublicIdAsync(Guid publicId);
    /// <summary>Tracked (editable) copy, used when the customer cancels their own order.</summary>
    Task<Order?> GetByPublicIdForUpdateAsync(Guid publicId);
    Task<List<Order>> GetForTenantAsync(string tenantId, bool includeClosed);
    /// <summary>Orders that are not cancelled and not paid yet, oldest first (read-only copies).</summary>
    Task<List<Order>> GetUnpaidAsync(string tenantId);
    /// <summary>Same as <see cref="GetUnpaidAsync"/> for one table, tracked so they can be marked paid.</summary>
    Task<List<Order>> GetUnpaidForTableForUpdateAsync(string tenantId, int tableNumber);
    Task<bool> TableExistsAsync(string tenantId, int tableNumber);
    Task<List<MenuItem>> GetAvailableMenuItemsAsync(string tenantId, List<int> ids);
    Task SaveChangesAsync();
}
