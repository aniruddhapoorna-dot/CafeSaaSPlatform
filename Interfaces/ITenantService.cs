namespace CafeOrderSystem.Interfaces;

public interface ITenantService
{
    /// <summary>
    /// Works out which cafe a request is for and checks that it exists and is active.
    /// Logged-in users get the cafe from their token (the header is ignored so it cannot be spoofed).
    /// Anonymous customers use the X-Tenant-ID header. Returns null when unknown.
    /// </summary>
    Task<string?> ResolveActiveTenantIdAsync(HttpContext httpContext);
}
