namespace CafeOrderSystem.Models;

public enum OrderStatus
{
    New,
    Preparing,
    Ready,
    Served,
    Cancelled
}

public class Order
{
    public int Id { get; set; }

    /// <summary>Hard-to-guess id handed to the customer so they can follow their own order.</summary>
    public Guid PublicId { get; set; } = Guid.NewGuid();

    public string TenantId { get; set; } = string.Empty;

    public int TableNumber { get; set; }

    public OrderStatus Status { get; set; } = OrderStatus.New;

    public string? Notes { get; set; }

    public decimal Total { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>Set when staff take payment at the counter. Null means the customer still owes this order.</summary>
    public DateTime? PaidAt { get; set; }

    public List<OrderItem> Items { get; set; } = new();
}

/// <summary>A line on an order. Name and price are copied from the menu at order time.</summary>
public class OrderItem
{
    public int Id { get; set; }

    public int OrderId { get; set; }

    public int MenuItemId { get; set; }

    public string Name { get; set; } = string.Empty;

    public decimal UnitPrice { get; set; }

    public int Quantity { get; set; }
}
