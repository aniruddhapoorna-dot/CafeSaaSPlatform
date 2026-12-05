using Microsoft.AspNetCore.SignalR;

namespace CafeOrderSystem.Hubs;

/// <summary>
/// Real-time channel.
///  - Logged-in admins are put in their cafe's group and receive "OrderCreated" / "OrderUpdated".
///  - Customers can call WatchOrder with the PublicId they got when ordering and receive "OrderUpdated"
///    for that one order only.
/// </summary>
public class OrdersHub : Hub
{
    public static string TenantGroup(string tenantId) => $"tenant:{tenantId}";

    public static string OrderGroup(Guid publicId) => $"order:{publicId}";

    public override async Task OnConnectedAsync()
    {
        var user = Context.User;
        var tenantId = user?.FindFirst("tenantId")?.Value;

        // Group membership comes only from the verified token, never from client input.
        if (user?.Identity?.IsAuthenticated == true && user.IsInRole("Admin") && !string.IsNullOrEmpty(tenantId))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, TenantGroup(tenantId));
        }

        await base.OnConnectedAsync();
    }

    public Task WatchOrder(Guid publicId)
        => Groups.AddToGroupAsync(Context.ConnectionId, OrderGroup(publicId));
}
