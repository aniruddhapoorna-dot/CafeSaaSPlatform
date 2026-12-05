using CafeOrderSystem.Models;

namespace CafeOrderSystem.Interfaces;

public interface IOrderRepository
{
    Task AddAsync(Order order);
    Task<Order?> GetByIdAsync(string tenantId, int id);
    Task<Order?> GetByPublicIdAsync(Guid publicId);
    Task<List<Order>> GetForTenantAsync(string tenantId, bool includeClosed);
    Task<bool> TableExistsAsync(string tenantId, int tableNumber);
    Task<List<MenuItem>> GetAvailableMenuItemsAsync(string tenantId, List<int> ids);
    Task SaveChangesAsync();
}
