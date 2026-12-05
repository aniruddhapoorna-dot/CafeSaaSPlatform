using CafeOrderSystem.Models;

namespace CafeOrderSystem.Interfaces;

/// <summary>Every method is scoped to one cafe (tenant) so data can never leak between cafes.</summary>
public interface IMenuRepository
{
    Task<List<MenuItem>> GetAllAsync(string tenantId, bool includeUnavailable);
    Task<MenuItem?> GetByIdAsync(string tenantId, int id);
    Task AddAsync(MenuItem item);
    Task UpdateAsync(MenuItem item);
    Task<bool> DeleteAsync(string tenantId, int id);
}
