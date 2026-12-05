using CafeOrderSystem.Data;
using CafeOrderSystem.Dtos;
using CafeOrderSystem.Models;
using CafeOrderSystem.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace CafeOrderSystem.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly CafeDbContext _db;
    private readonly TokenService _tokens;
    private readonly PasswordHasher<AppUser> _hasher = new();

    public AuthController(CafeDbContext db, TokenService tokens)
    {
        _db = db;
        _tokens = tokens;
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("login")]
    public async Task<ActionResult<LoginResponse>> Login([FromBody] LoginRequest request)
    {
        var username = (request.Username ?? string.Empty).Trim().ToLowerInvariant();
        var tenantId = request.TenantId?.Trim().ToLowerInvariant();

        // With a single cafe on the server the cafe id may be left blank.
        if (string.IsNullOrEmpty(tenantId))
        {
            var ids = await _db.Tenants.AsNoTracking()
                .Where(t => t.IsActive)
                .Select(t => t.Id)
                .Take(2)
                .ToListAsync();
            if (ids.Count == 1)
            {
                tenantId = ids[0];
            }
        }

        AppUser? user = null;
        if (!string.IsNullOrEmpty(tenantId) && username.Length > 0)
        {
            var tenantActive = await _db.Tenants.AsNoTracking().AnyAsync(t => t.Id == tenantId && t.IsActive);
            if (tenantActive)
            {
                user = await _db.Users.FirstOrDefaultAsync(u => u.TenantId == tenantId && u.Username == username);
            }
        }

        // Do the same amount of hashing work whether or not the user exists.
        var password = request.Password ?? string.Empty;
        var verified = false;
        if (user is not null)
        {
            verified = _hasher.VerifyHashedPassword(user, user.PasswordHash, password) != PasswordVerificationResult.Failed;
        }
        else
        {
            _hasher.HashPassword(new AppUser(), password);
        }

        if (!verified || user is null)
        {
            return Unauthorized(new { message = "Invalid cafe, username or password." });
        }

        return Ok(new LoginResponse
        {
            Token = _tokens.CreateToken(user),
            Username = user.Username,
            TenantId = user.TenantId,
            Role = user.Role
        });
    }

    [HttpPost("change-password")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request)
    {
        if (string.IsNullOrEmpty(request.NewPassword) || request.NewPassword.Length < 8)
        {
            return BadRequest(new { message = "The new password must be at least 8 characters." });
        }

        var tenantId = User.FindFirst("tenantId")?.Value;
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var userId) || string.IsNullOrEmpty(tenantId))
        {
            return Unauthorized();
        }

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId && u.TenantId == tenantId);
        if (user is null)
        {
            return Unauthorized();
        }

        if (_hasher.VerifyHashedPassword(user, user.PasswordHash, request.CurrentPassword ?? string.Empty)
            == PasswordVerificationResult.Failed)
        {
            return BadRequest(new { message = "The current password is not correct." });
        }

        user.PasswordHash = _hasher.HashPassword(user, request.NewPassword);
        await _db.SaveChangesAsync();
        return NoContent();
    }
}
