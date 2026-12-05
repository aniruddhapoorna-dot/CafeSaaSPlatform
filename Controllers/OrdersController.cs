using CafeOrderSystem.Dtos;
using CafeOrderSystem.Hubs;
using CafeOrderSystem.Interfaces;
using CafeOrderSystem.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.SignalR;

namespace CafeOrderSystem.Controllers;

[ApiController]
[Route("api/orders")]
public class OrdersController : ControllerBase
{
    private readonly IOrderRepository _orders;
    private readonly ITenantService _tenants;
    private readonly IHubContext<OrdersHub> _hub;
    private readonly ILogger<OrdersController> _logger;

    public OrdersController(
        IOrderRepository orders,
        ITenantService tenants,
        IHubContext<OrdersHub> hub,
        ILogger<OrdersController> logger)
    {
        _orders = orders;
        _tenants = tenants;
        _hub = hub;
        _logger = logger;
    }

    private string AdminTenantId => User.FindFirst("tenantId")?.Value ?? string.Empty;

    /// <summary>Customer places an order. Prices and names come from the server's menu, never from the client.</summary>
    [HttpPost]
    [AllowAnonymous]
    [EnableRateLimiting("order")]
    public async Task<ActionResult<OrderResponse>> Create([FromBody] CreateOrderRequest request)
    {
        var tenantId = await _tenants.ResolveActiveTenantIdAsync(HttpContext);
        if (tenantId is null)
        {
            return NotFound(new { message = "Unknown cafe." });
        }

        if (!await _orders.TableExistsAsync(tenantId, request.TableNumber))
        {
            return BadRequest(new { message = "Unknown table. Please scan the QR code on your table again." });
        }

        // The same dish listed twice becomes one line.
        var lines = request.Items
            .GroupBy(i => i.MenuItemId)
            .Select(g => new { MenuItemId = g.Key, Quantity = g.Sum(x => x.Quantity) })
            .ToList();

        if (lines.Any(l => l.Quantity > 20))
        {
            return BadRequest(new { message = "You can order at most 20 of one item." });
        }

        var ids = lines.Select(l => l.MenuItemId).ToList();
        var menu = (await _orders.GetAvailableMenuItemsAsync(tenantId, ids)).ToDictionary(m => m.Id);
        if (menu.Count != ids.Count)
        {
            return BadRequest(new { message = "Some items are no longer available. Please refresh the menu." });
        }

        var notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        var order = new Order
        {
            TenantId = tenantId,
            TableNumber = request.TableNumber,
            Notes = notes,
            Items = lines.Select(l => new OrderItem
            {
                MenuItemId = l.MenuItemId,
                Name = menu[l.MenuItemId].Name,
                UnitPrice = menu[l.MenuItemId].Price,
                Quantity = l.Quantity
            }).ToList()
        };
        order.Total = order.Items.Sum(i => i.UnitPrice * i.Quantity);

        await _orders.AddAsync(order);

        var response = OrderResponse.From(order);
        await NotifyAsync(tenantId, order.PublicId, "OrderCreated", response, includeOrderGroup: false);

        return CreatedAtAction(nameof(GetByPublicId), new { publicId = order.PublicId }, response);
    }

    /// <summary>Customer follows their own order using the unguessable id they were given.</summary>
    [HttpGet("{publicId:guid}")]
    [AllowAnonymous]
    public async Task<ActionResult<OrderResponse>> GetByPublicId(Guid publicId)
    {
        var order = await _orders.GetByPublicIdAsync(publicId);
        return order is null ? NotFound() : Ok(OrderResponse.From(order));
    }

    /// <summary>
    /// Customer cancels their own order, only while the kitchen has not started it (status New).
    /// The unguessable public id is the proof that it is their order, the same as for viewing it.
    /// </summary>
    [HttpPost("{publicId:guid}/cancel")]
    [AllowAnonymous]
    [EnableRateLimiting("order")]
    public async Task<ActionResult<OrderResponse>> CancelByCustomer(Guid publicId)
    {
        var order = await _orders.GetByPublicIdForUpdateAsync(publicId);
        if (order is null)
        {
            return NotFound();
        }

        // Cancelling twice is harmless.
        if (order.Status == OrderStatus.Cancelled)
        {
            return Ok(OrderResponse.From(order));
        }

        // Staff already took payment for it: no self-service cancel any more.
        if (order.PaidAt is not null)
        {
            return Conflict(new
            {
                message = "This order has already been paid, so it can't be cancelled here. Please ask a member of staff."
            });
        }

        if (order.Status != OrderStatus.New)
        {
            return Conflict(new
            {
                message = "The kitchen has already started this order, so it can't be cancelled here. Please ask a member of staff."
            });
        }

        order.Status = OrderStatus.Cancelled;
        order.UpdatedAt = DateTime.UtcNow;
        await _orders.SaveChangesAsync();

        var response = OrderResponse.From(order);
        await NotifyAsync(order.TenantId, order.PublicId, "OrderUpdated", response, includeOrderGroup: true);

        return Ok(response);
    }

    [HttpGet]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<List<OrderResponse>>> List([FromQuery] bool includeClosed = false)
    {
        var orders = await _orders.GetForTenantAsync(AdminTenantId, includeClosed);
        return Ok(orders.Select(OrderResponse.From).ToList());
    }

    [HttpPatch("{id:int}/status")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<OrderResponse>> UpdateStatus(int id, [FromBody] UpdateOrderStatusRequest request)
    {
        var tenantId = AdminTenantId;
        var order = await _orders.GetByIdAsync(tenantId, id);
        if (order is null)
        {
            return NotFound();
        }

        var next = request.Status!.Value;
        if (!CanMove(order.Status, next))
        {
            return BadRequest(new { message = $"An order cannot go from {order.Status} to {next}." });
        }

        order.Status = next;
        order.UpdatedAt = DateTime.UtcNow;
        await _orders.SaveChangesAsync();

        var response = OrderResponse.From(order);
        await NotifyAsync(tenantId, order.PublicId, "OrderUpdated", response, includeOrderGroup: true);

        return Ok(response);
    }

    // New -> Preparing -> Ready -> Served, one step at a time. Cancel is allowed until it is served.
    private static bool CanMove(OrderStatus from, OrderStatus to) => (from, to) switch
    {
        (OrderStatus.New, OrderStatus.Preparing) => true,
        (OrderStatus.Preparing, OrderStatus.Ready) => true,
        (OrderStatus.Ready, OrderStatus.Served) => true,
        (OrderStatus.New or OrderStatus.Preparing or OrderStatus.Ready, OrderStatus.Cancelled) => true,
        _ => false
    };

    // A failed push must never fail the request: the data is already saved and clients also poll.
    private async Task NotifyAsync(string tenantId, Guid publicId, string eventName, OrderResponse payload, bool includeOrderGroup)
    {
        try
        {
            await _hub.Clients.Group(OrdersHub.TenantGroup(tenantId)).SendAsync(eventName, payload);
            if (includeOrderGroup)
            {
                await _hub.Clients.Group(OrdersHub.OrderGroup(publicId)).SendAsync(eventName, payload);
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not push {Event} for order {OrderId}", eventName, payload.Id);
        }
    }
}
