using CafeOrderSystem.Dtos;
using CafeOrderSystem.Hubs;
using CafeOrderSystem.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;

namespace CafeOrderSystem.Controllers;

/// <summary>What each table still owes, and the "customer paid at the counter" action.</summary>
[ApiController]
[Route("api/bills")]
[Authorize(Roles = "Admin")]
public class BillsController : ControllerBase
{
    private readonly IOrderRepository _orders;
    private readonly IHubContext<OrdersHub> _hub;
    private readonly ILogger<BillsController> _logger;

    public BillsController(IOrderRepository orders, IHubContext<OrdersHub> hub, ILogger<BillsController> logger)
    {
        _orders = orders;
        _hub = hub;
        _logger = logger;
    }

    private string TenantId => User.FindFirst("tenantId")?.Value ?? string.Empty;

    /// <summary>Every table with unpaid orders, with the total for each table (all phones combined).</summary>
    [HttpGet]
    public async Task<ActionResult<List<TableBillResponse>>> List()
    {
        var unpaid = await _orders.GetUnpaidAsync(TenantId);

        var bills = unpaid
            .GroupBy(o => o.TableNumber)
            .OrderBy(g => g.Key)
            .Select(g => new TableBillResponse
            {
                TableNumber = g.Key,
                Total = g.Sum(o => o.Total),
                Orders = g.Select(OrderResponse.From).ToList()
            })
            .ToList();

        return Ok(bills);
    }

    /// <summary>Marks every unpaid, non-cancelled order of the table as paid.</summary>
    [HttpPost("{tableNumber:int}/pay")]
    public async Task<IActionResult> Pay(int tableNumber)
    {
        var tenantId = TenantId;
        var orders = await _orders.GetUnpaidForTableForUpdateAsync(tenantId, tableNumber);
        if (orders.Count == 0)
        {
            return NotFound(new { message = $"Table {tableNumber} has nothing to pay." });
        }

        var now = DateTime.UtcNow;
        foreach (var order in orders)
        {
            order.PaidAt = now;
            order.UpdatedAt = now;
        }

        var total = orders.Sum(o => o.Total);
        await _orders.SaveChangesAsync();

        // Tell the staff screens and any phone watching one of these orders. A failed push must not
        // fail the request: the payment is already saved and the screens also poll.
        foreach (var order in orders)
        {
            try
            {
                var response = OrderResponse.From(order);
                await _hub.Clients.Group(OrdersHub.TenantGroup(tenantId)).SendAsync("OrderUpdated", response);
                await _hub.Clients.Group(OrdersHub.OrderGroup(order.PublicId)).SendAsync("OrderUpdated", response);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Could not push the paid update for order {OrderId}", order.Id);
            }
        }

        return Ok(new { tableNumber, orders = orders.Count, total });
    }
}
