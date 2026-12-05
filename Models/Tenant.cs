namespace CafeOrderSystem.Models;

/// <summary>One cafe. Every other record belongs to exactly one tenant.</summary>
public class Tenant
{
    /// <summary>URL-friendly id such as "mysuru-coffee-bar". Used in QR links and the X-Tenant-ID header.</summary>
    public string Id { get; set; } = string.Empty;

    public string Name { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;
}
