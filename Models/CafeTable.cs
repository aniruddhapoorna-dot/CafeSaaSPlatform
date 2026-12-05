namespace CafeOrderSystem.Models;

/// <summary>A physical table with a QR code. The QR link contains the tenant id and this number.</summary>
public class CafeTable
{
    public int Id { get; set; }

    public string TenantId { get; set; } = string.Empty;

    public int Number { get; set; }
}
