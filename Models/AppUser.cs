namespace CafeOrderSystem.Models;

/// <summary>A staff/admin login for one cafe. Named AppUser to avoid clashing with ControllerBase.User.</summary>
public class AppUser
{
    public int Id { get; set; }

    public string TenantId { get; set; } = string.Empty;

    /// <summary>Stored lower-case.</summary>
    public string Username { get; set; } = string.Empty;

    public string PasswordHash { get; set; } = string.Empty;

    public string Role { get; set; } = "Admin";
}
