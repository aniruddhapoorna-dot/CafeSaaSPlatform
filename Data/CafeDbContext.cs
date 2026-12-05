using CafeOrderSystem.Models;
using Microsoft.EntityFrameworkCore;

namespace CafeOrderSystem.Data;

public class CafeDbContext : DbContext
{
    public CafeDbContext(DbContextOptions<CafeDbContext> options) : base(options)
    {
    }

    public DbSet<Tenant> Tenants => Set<Tenant>();
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<MenuItem> MenuItems => Set<MenuItem>();
    public DbSet<CafeTable> CafeTables => Set<CafeTable>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Tenant>(e =>
        {
            e.HasKey(t => t.Id);
            e.Property(t => t.Id).HasMaxLength(64);
            e.Property(t => t.Name).HasMaxLength(200).IsRequired();
        });

        modelBuilder.Entity<AppUser>(e =>
        {
            e.Property(u => u.TenantId).HasMaxLength(64).IsRequired();
            e.Property(u => u.Username).HasMaxLength(100).IsRequired();
            e.Property(u => u.PasswordHash).IsRequired();
            e.Property(u => u.Role).HasMaxLength(50).IsRequired();
            e.HasIndex(u => new { u.TenantId, u.Username }).IsUnique();
            e.HasOne<Tenant>().WithMany().HasForeignKey(u => u.TenantId);
        });

        modelBuilder.Entity<MenuItem>(e =>
        {
            e.Property(m => m.TenantId).HasMaxLength(64).IsRequired();
            e.Property(m => m.Name).HasMaxLength(100).IsRequired();
            e.Property(m => m.Description).HasMaxLength(500);
            e.Property(m => m.Category).HasMaxLength(50).IsRequired();
            e.Property(m => m.Price).HasPrecision(10, 2);
            e.HasIndex(m => m.TenantId);
            e.HasOne<Tenant>().WithMany().HasForeignKey(m => m.TenantId);
        });

        modelBuilder.Entity<CafeTable>(e =>
        {
            e.Property(t => t.TenantId).HasMaxLength(64).IsRequired();
            e.HasIndex(t => new { t.TenantId, t.Number }).IsUnique();
            e.HasOne<Tenant>().WithMany().HasForeignKey(t => t.TenantId);
        });

        modelBuilder.Entity<Order>(e =>
        {
            e.Property(o => o.TenantId).HasMaxLength(64).IsRequired();
            e.Property(o => o.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(o => o.Notes).HasMaxLength(500);
            e.Property(o => o.Total).HasPrecision(10, 2);

            // SQLite returns DateTime with Kind=Unspecified; mark as UTC so JSON gets a "Z"
            // and the browser shows the right local time.
            e.Property(o => o.CreatedAt)
                .HasConversion(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
            e.Property(o => o.UpdatedAt)
                .HasConversion(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

            e.HasIndex(o => o.PublicId).IsUnique();
            e.HasIndex(o => new { o.TenantId, o.CreatedAt });
            e.HasOne<Tenant>().WithMany().HasForeignKey(o => o.TenantId);
            e.HasMany(o => o.Items).WithOne().HasForeignKey(i => i.OrderId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<OrderItem>(e =>
        {
            e.Property(i => i.Name).HasMaxLength(100).IsRequired();
            e.Property(i => i.UnitPrice).HasPrecision(10, 2);
        });
    }
}
