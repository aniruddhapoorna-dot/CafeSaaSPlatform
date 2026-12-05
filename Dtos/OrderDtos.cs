using System.ComponentModel.DataAnnotations;
using CafeOrderSystem.Models;

namespace CafeOrderSystem.Dtos;

public class CreateOrderRequest
{
    [Range(1, 1000)]
    public int TableNumber { get; set; }

    [StringLength(500)]
    public string? Notes { get; set; }

    [Required, MinLength(1), MaxLength(50)]
    public List<CreateOrderLine> Items { get; set; } = new();
}

public class CreateOrderLine
{
    [Range(1, int.MaxValue)]
    public int MenuItemId { get; set; }

    [Range(1, 20)]
    public int Quantity { get; set; }
}

public class UpdateOrderStatusRequest
{
    // Nullable so a missing value is rejected instead of silently becoming "New".
    [Required]
    public OrderStatus? Status { get; set; }
}

public class OrderResponse
{
    public int Id { get; set; }
    public Guid PublicId { get; set; }
    public int TableNumber { get; set; }
    public OrderStatus Status { get; set; }
    public string? Notes { get; set; }
    public decimal Total { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public DateTime? PaidAt { get; set; }
    public List<OrderLineResponse> Items { get; set; } = new();

    public static OrderResponse From(Order order) => new()
    {
        Id = order.Id,
        PublicId = order.PublicId,
        TableNumber = order.TableNumber,
        Status = order.Status,
        Notes = order.Notes,
        Total = order.Total,
        CreatedAt = order.CreatedAt,
        UpdatedAt = order.UpdatedAt,
        // SQLite hands back DateTime with Kind=Unspecified; mark it UTC so the JSON ends in "Z".
        PaidAt = order.PaidAt.HasValue ? DateTime.SpecifyKind(order.PaidAt.Value, DateTimeKind.Utc) : null,
        Items = order.Items
            .Select(i => new OrderLineResponse
            {
                MenuItemId = i.MenuItemId,
                Name = i.Name,
                UnitPrice = i.UnitPrice,
                Quantity = i.Quantity
            })
            .ToList()
    };
}

public class OrderLineResponse
{
    public int MenuItemId { get; set; }
    public string Name { get; set; } = string.Empty;
    public decimal UnitPrice { get; set; }
    public int Quantity { get; set; }
}

/// <summary>One table's unpaid orders and what the customer owes for them.</summary>
public class TableBillResponse
{
    public int TableNumber { get; set; }
    public decimal Total { get; set; }
    public List<OrderResponse> Orders { get; set; } = new();
}
