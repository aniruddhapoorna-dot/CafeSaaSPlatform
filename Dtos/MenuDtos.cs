using System.ComponentModel.DataAnnotations;
using CafeOrderSystem.Models;

namespace CafeOrderSystem.Dtos;

/// <summary>What an admin sends to create or update a dish. Id and TenantId can never be set by the client.</summary>
public class MenuItemRequest
{
    [Required, StringLength(100)]
    public string Name { get; set; } = string.Empty;

    [StringLength(500)]
    public string? Description { get; set; }

    [Required, StringLength(50)]
    public string Category { get; set; } = string.Empty;

    [Range(0.01, 100000)]
    public decimal Price { get; set; }

    public bool IsAvailable { get; set; } = true;
}

public class MenuItemResponse
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public bool IsAvailable { get; set; }

    public static MenuItemResponse From(MenuItem item) => new()
    {
        Id = item.Id,
        Name = item.Name,
        Description = item.Description,
        Category = item.Category,
        Price = item.Price,
        IsAvailable = item.IsAvailable
    };
}
