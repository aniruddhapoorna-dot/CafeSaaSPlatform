import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { InrPipe } from '../../pipes/inr.pipe';
import { CartService } from '../../services/cart';
import { MenuItem, Order, TenantInfo } from '../../services/models';
import { MenuService } from '../../services/menu';
import { OrderService } from '../../services/order';
import { billTotal, isClosed, statusLabel, timeAgo } from '../../services/order-status';
import { TenantService } from '../../services/tenant';

/** Orders stay on the menu page (and in the bill) for this long after they were placed. */
const ORDER_MEMORY_MS = 4 * 60 * 60 * 1000;

@Component({
  selector: 'app-customer-menu',
  imports: [InrPipe, RouterLink],
  styles: [
    `
      .hero { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
      .filterbar { position: sticky; top: 0; z-index: 15; display: flex; align-items: center; gap: 10px; margin: 0 -16px 8px; padding: 8px 16px; background: var(--bg); }
      .chips { flex: 1; min-width: 0; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
      .chips::-webkit-scrollbar { display: none; }
      .bill { flex: none; background: var(--brand); color: var(--brand-ink); font-weight: 750; padding: 9px 14px; border-radius: 999px; white-space: nowrap; box-shadow: var(--shadow); }
      .dish { display: flex; align-items: center; gap: 12px; }
      .dish-info { flex: 1; min-width: 0; }
      .dish-name { font-weight: 650; }
      .dish-price { font-weight: 650; margin-top: 4px; }
      .step { display: inline-flex; align-items: center; gap: 4px; }
      .step button { width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--line); background: #fff; font-size: 1.4rem; font-weight: 700; cursor: pointer; }
      .step button.plus { background: var(--brand); border-color: var(--brand); color: #fff; }
      .step button:disabled { opacity: 0.4; }
      .step .qty { min-width: 28px; text-align: center; font-weight: 700; }
      .cartbar { position: fixed; left: 0; right: 0; bottom: 0; padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); background: linear-gradient(to top, var(--bg) 70%, transparent); z-index: 20; }
      .cartbar .btn { max-width: 608px; margin: 0 auto; display: flex; justify-content: space-between; min-height: 54px; font-size: 1.05rem; box-shadow: var(--shadow); }
      .line { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--line); }
      .total { display: flex; justify-content: space-between; font-size: 1.15rem; font-weight: 700; padding: 12px 0; }
      .banner { display: flex; align-items: center; justify-content: space-between; gap: 10px; text-decoration: none; color: inherit; border-left: 6px solid var(--line); }
      /* Same colours as the staff board: blue = received, amber = being prepared, green = ready. */
      .banner[data-status='New'] { background: var(--info-soft); border-left-color: var(--info); }
      .banner[data-status='Preparing'] { background: var(--warn-soft); border-left-color: var(--warn); }
      .banner[data-status='Ready'] { background: var(--brand-soft); border-left-color: var(--brand); box-shadow: 0 0 0 2px var(--brand), var(--shadow); }
      .banner .badge { margin-right: 6px; }
    `
  ],
  template: `
    <main class="page">
      @if (loading()) {
        <div class="spinner" aria-label="Loading"></div>
      } @else if (error(); as message) {
        <div class="card stack center" style="margin-top: 14vh">
          <div style="font-size: 2.5rem" aria-hidden="true">🤔</div>
          <h2>{{ message.title }}</h2>
          <p class="muted">{{ message.body }}</p>
          @if (message.retry) {
            <button class="btn btn-primary" type="button" (click)="load()">Try again</button>
          }
        </div>
      } @else {
        <header class="hero">
          <div>
            <h1>{{ tenant()?.name }}</h1>
            <p class="muted">Table {{ tableId() }}</p>
          </div>
        </header>

        @if (activeOrders().length > 0) {
          <section class="stack" style="margin-bottom: 14px">
            <h2>Your orders</h2>
            @for (order of activeOrders(); track order.publicId) {
              <a class="card banner" [attr.data-status]="order.status" [routerLink]="['/order', order.publicId]">
                <span>
                  <span class="bold">{{ summary(order) }}</span><br />
                  <span class="badge badge-{{ order.status }}">{{ statusText(order) }}</span>
                  <span class="small muted">{{ ago(order) }}</span>
                </span>
                <span class="bold">Track →</span>
              </a>
            }
          </section>
        }

        @if (categories().length > 1 || bill() > 0) {
          <div class="filterbar">
            @if (categories().length > 1) {
              <nav class="chips" aria-label="Categories">
                <button class="chip" type="button" [class.active]="activeCategory() === null" (click)="activeCategory.set(null)">All</button>
                @for (category of categories(); track category) {
                  <button class="chip" type="button" [class.active]="activeCategory() === category" (click)="activeCategory.set(category)">{{ category }}</button>
                }
              </nav>
            } @else {
              <span style="flex: 1"></span>
            }
            @if (bill() > 0) {
              <div class="bill" role="status" aria-label="Your bill so far">Bill {{ bill() | inr }}</div>
            }
          </div>
        }

        @if (menu().length === 0) {
          <p class="empty">The menu is empty right now. Please ask a member of staff.</p>
        }

        @for (group of groups(); track group.category) {
          <section class="stack" style="margin-bottom: 18px">
            <h2>{{ group.category }}</h2>
            @for (item of group.items; track item.id) {
              <article class="card dish">
                <div class="dish-info">
                  <div class="dish-name">{{ item.name }}</div>
                  @if (item.description) {
                    <div class="muted small">{{ item.description }}</div>
                  }
                  <div class="dish-price">{{ item.price | inr }}</div>
                </div>
                <div class="step">
                  @if (cart.quantityOf(item.id) > 0) {
                    <button type="button" [attr.aria-label]="'Remove one ' + item.name" (click)="cart.remove(item.id)">−</button>
                    <span class="qty" aria-live="polite">{{ cart.quantityOf(item.id) }}</span>
                  }
                  <button class="plus" type="button" [attr.aria-label]="'Add ' + item.name" (click)="cart.add(item)">+</button>
                </div>
              </article>
            }
          </section>
        }
      }
    </main>

    @if (!loading() && !error() && cart.count() > 0 && !sheetOpen()) {
      <div class="cartbar">
        <button class="btn btn-primary btn-block" type="button" (click)="sheetOpen.set(true)">
          <span>View cart · {{ cart.count() }} {{ cart.count() === 1 ? 'item' : 'items' }}</span>
          <span>{{ cart.total() | inr }}</span>
        </button>
      </div>
    }

    @if (sheetOpen()) {
      <div class="overlay" (click)="closeSheet()" role="presentation">
        <div class="sheet stack" role="dialog" aria-modal="true" aria-label="Your order" (click)="$event.stopPropagation()">
          <div class="row">
            <h2>Your order · Table {{ tableId() }}</h2>
            <span class="spacer"></span>
            <button class="btn btn-ghost btn-small" type="button" (click)="closeSheet()">Close</button>
          </div>

          @if (cart.lines().length === 0) {
            <p class="empty">Your cart is empty.</p>
          }

          <div>
            @for (line of cart.lines(); track line.menuItemId) {
              <div class="line">
                <div>
                  <div class="bold">{{ line.name }}</div>
                  <div class="muted small">{{ line.unitPrice | inr }} each</div>
                </div>
                <div class="step">
                  <button type="button" [attr.aria-label]="'Remove one ' + line.name" (click)="cart.remove(line.menuItemId)">−</button>
                  <span class="qty">{{ line.quantity }}</span>
                  <button class="plus" type="button" [attr.aria-label]="'Add one ' + line.name" [disabled]="line.quantity >= 20" (click)="addLine(line.menuItemId)">+</button>
                </div>
              </div>
            }
          </div>

          <div class="field">
            <label for="notes">Anything we should know? (optional)</label>
            <textarea id="notes" class="input" maxlength="500" placeholder="Less sugar, no onions…" [value]="notes()" (input)="onNotes($event)"></textarea>
          </div>

          <div class="total"><span>Total</span><span>{{ cart.total() | inr }}</span></div>

          @if (orderError()) {
            <div class="alert alert-error" role="alert">{{ orderError() }}</div>
          }

          <button class="btn btn-primary btn-block" style="min-height: 54px" type="button" [disabled]="placing() || cart.count() === 0" (click)="placeOrder()">
            {{ placing() ? 'Placing order…' : 'Place order' }}
          </button>
          <p class="muted small center">You pay at the counter. We bring your order to Table {{ tableId() }}.</p>
        </div>
      </div>
    }
  `
})
export class CustomerMenu {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tenantService = inject(TenantService);
  private readonly menuService = inject(MenuService);
  private readonly orderService = inject(OrderService);
  private readonly destroyRef = inject(DestroyRef);
  readonly cart = inject(CartService);

  readonly tenantId = signal('');
  readonly tableId = signal('');
  readonly tenant = signal<TenantInfo | null>(null);
  readonly menu = signal<MenuItem[]>([]);
  readonly loading = signal(true);
  readonly error = signal<{ title: string; body: string; retry: boolean } | null>(null);
  readonly activeCategory = signal<string | null>(null);
  /** Orders from this table placed on this device in the last few hours, newest first (served ones count towards the bill). */
  readonly orders = signal<Order[]>([]);
  readonly activeOrders = computed(() => this.orders().filter((o) => !isClosed(o.status)));
  /** What the customer owes so far: their orders that were not cancelled and not paid at the counter yet. */
  readonly bill = computed(() => billTotal(this.orders()));

  readonly sheetOpen = signal(false);
  readonly notes = signal('');
  readonly placing = signal(false);
  readonly orderError = signal<string | null>(null);

  readonly categories = computed(() => [...new Set(this.menu().map((m) => m.category))]);
  readonly groups = computed(() => {
    const active = this.activeCategory();
    return this.categories()
      .filter((c) => active === null || c === active)
      .map((category) => ({
        category,
        items: this.menu().filter((m) => m.category === category)
      }));
  });

  constructor() {
    const params = this.route.snapshot.paramMap;
    this.tenantId.set((params.get('tenantId') ?? '').trim().toLowerCase());
    this.tableId.set(params.get('tableId') ?? '');
    this.load();

    // Keep the statuses on this page fresh without needing a reload.
    const timer = setInterval(() => this.loadActiveOrders(), 15000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  load(): void {
    const tableNumber = Number(this.tableId());
    if (!this.tenantId() || !Number.isInteger(tableNumber) || tableNumber < 1) {
      this.loading.set(false);
      this.error.set({
        title: 'This QR code looks wrong',
        body: 'Please scan the QR code on your table again, or ask a member of staff.',
        retry: false
      });
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.tenantService.setCustomerTenant(this.tenantId());
    this.cart.init(this.tenantId(), this.tableId());

    forkJoin({ tenant: this.tenantService.getInfo(), menu: this.menuService.getMenuItems() }).subscribe({
      next: ({ tenant, menu }) => {
        this.tenant.set(tenant);
        this.menu.set(menu);
        this.cart.reconcile(menu);
        this.loading.set(false);
        this.loadActiveOrders();
      },
      error: (err: unknown) => {
        this.loading.set(false);
        if (err instanceof HttpErrorResponse && err.status === 404) {
          this.error.set({
            title: "We couldn't find this cafe",
            body: 'The QR code may be out of date. Please ask a member of staff.',
            retry: false
          });
        } else {
          this.error.set({
            title: "Can't reach the cafe right now",
            body: 'Check your internet connection and try again.',
            retry: true
          });
        }
      }
    });
  }

  private loadActiveOrders(): void {
    const tenantId = this.tenantId();
    const tableId = this.tableId();
    if (!tenantId || !tableId) return;

    const ids = this.orderService.recallOrders(tenantId, tableId);
    if (ids.length === 0) {
      this.orders.set([]);
      return;
    }

    forkJoin(
      ids.map((id) =>
        this.orderService.get(id).pipe(
          map((order) => ({ id, order, gone: false })),
          catchError((err: unknown) =>
            of({ id, order: null as Order | null, gone: err instanceof HttpErrorResponse && err.status === 404 })
          )
        )
      )
    ).subscribe((results) => {
      const keep: Order[] = [];
      for (const result of results) {
        const order = result.order;
        const tooOld = order ? Date.now() - new Date(order.createdAt).getTime() > ORDER_MEMORY_MS : false;
        // Once staff mark the table paid, its orders are done for the customer, even ones the kitchen
        // had not finished (staff overrode them), so they leave the list and the bill.
        const settled = !!order && !!order.paidAt;
        if (result.gone || tooOld || order?.status === 'Cancelled' || settled) {
          // Cancelled, very old, or paid orders no longer matter to the customer or the bill.
          this.orderService.forgetOrder(tenantId, tableId, result.id);
        } else if (order) {
          keep.push(order);
        } else {
          // A temporary network problem: keep showing what we knew instead of dropping the order.
          const previous = this.orders().find((o) => o.publicId === result.id);
          if (previous) keep.push(previous);
        }
      }
      keep.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      this.orders.set(keep);
    });
  }

  statusText(order: Order): string {
    return statusLabel(order.status);
  }

  /** "2× Masala Chai, Veg Sandwich": enough to tell two orders from the same table apart. */
  summary(order: Order): string {
    const text = order.items.map((i) => (i.quantity > 1 ? `${i.quantity}× ${i.name}` : i.name)).join(', ');
    return text.length > 44 ? `${text.slice(0, 43)}…` : text;
  }

  ago(order: Order): string {
    return timeAgo(order.createdAt);
  }

  addLine(menuItemId: number): void {
    const item = this.menu().find((m) => m.id === menuItemId);
    if (item) this.cart.add(item);
  }

  onNotes(event: Event): void {
    this.notes.set((event.target as HTMLTextAreaElement).value);
  }

  closeSheet(): void {
    if (!this.placing()) this.sheetOpen.set(false);
  }

  placeOrder(): void {
    if (this.placing() || this.cart.count() === 0) return;
    this.placing.set(true);
    this.orderError.set(null);

    const notes = this.notes().trim();
    this.orderService
      .create({
        tableNumber: Number(this.tableId()),
        notes: notes || undefined,
        items: this.cart.lines().map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity }))
      })
      .subscribe({
        next: (order) => {
          this.orderService.rememberOrder(this.tenantId(), this.tableId(), order.publicId);
          this.cart.clear();
          this.notes.set('');
          this.sheetOpen.set(false);
          this.placing.set(false);
          void this.router.navigate(['/order', order.publicId]);
        },
        error: (err: unknown) => {
          this.placing.set(false);
          if (err instanceof HttpErrorResponse && err.status === 429) {
            this.orderError.set('Too many orders from this device. Please wait a minute and try again.');
          } else if (err instanceof HttpErrorResponse && err.status === 400) {
            this.orderError.set(
              (err.error as { message?: string } | null)?.message ??
                'Something in your order is no longer available.'
            );
            // The menu may have changed (item sold out). Refresh so the cart matches.
            this.menuService.getMenuItems().subscribe((menu) => {
              this.menu.set(menu);
              this.cart.reconcile(menu);
            });
          } else {
            this.orderError.set("We couldn't send your order. Check your connection and try again.");
          }
        }
      });
  }
}
