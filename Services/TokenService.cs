using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using CafeOrderSystem.Models;
using Microsoft.IdentityModel.Tokens;

namespace CafeOrderSystem.Services;

public class TokenService
{
    private readonly IConfiguration _configuration;

    public TokenService(IConfiguration configuration)
    {
        _configuration = configuration;
    }

    public string CreateToken(AppUser user)
    {
        var settings = _configuration.GetSection("JwtSettings");
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(settings["Key"]!));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var minutes = double.TryParse(settings["DurationInMinutes"], out var parsed) ? parsed : 120;

        // Short claim names on purpose: Program.cs turns off claim-name remapping and reads
        // "name" / "role", so [Authorize(Roles = "Admin")] behaves the same on every handler.
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new("name", user.Username),
            new("role", user.Role),
            new("tenantId", user.TenantId),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        var token = new JwtSecurityToken(
            issuer: settings["Issuer"],
            audience: settings["Audience"],
            claims: claims,
            expires: DateTime.UtcNow.AddMinutes(minutes),
            signingCredentials: credentials);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
