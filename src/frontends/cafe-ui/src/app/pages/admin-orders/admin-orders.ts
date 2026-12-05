import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { InrPipe } from '../../pipes/inr.pipe';
import { AuthService } from '../../services/auth';
import { Order, OrderStatus } from '../../services/models';
import { OrderService } from '../../services/order';
import { canCancel, isClosed, isToday, nextStatus, timeAgo } from '../../services/order-status';
import { ConnectionState, connectOrderHub } from '../../services/realtime';

interface Column {
  status: OrderStatus;
  title: string;
}

@Component({
  selector: 'app-admin-orders',
  imports: [InrPipe],
  styles: [
    `
      .board { display: grid; gap: 14px; grid-template-columns: 1fr; align-items: start; }
      @media (min-width: 800px) { .board { grid-template-columns: repeat(3, 1fr); } }
      .col h2 { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
      .count { background: var(--line); border-radius: 999px; padding: 0 10px; font-size: 0.9rem; }
      .order { border-left: 6px solid var(--line); transition: background 0.4s; }
      .order.s-New { border-left-color: var(--info); }
      .order.s-Preparing { border-left-color: var(--warn); }
      .order.s-Ready { border-left-color: var(--brand); }
      .order.fresh { background: #fffbe6; animation: pop 0.5s ease-out; }
      @keyframes pop { from { transform: scale(0.97); } to { transform: scale(1); } }
      .table-no { font-size: 1.35rem; font-weight: 800; }
      ul { margin: 8px 0; padding-left: 0; list-style: none; }
      li { display: flex; gap: 8px; padding: 2px 0; }
      li b { min-width: 28px; }
      .note { background: var(--warn-soft); border-radius: 8px; padding: 6px 10px; font-size: 0.9rem; margin: 6px 0; }
      .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--brand); display: inline-block; }
      .dot.off { background: var(--warn); }
    `
  ],
  template: `
    <main class="page-wide stack">
      <div class="row-wrap">
        <h1>Orders</h1>
        <span class="muted small row" style="gap: 6px" role="status">
          <span class="dot" [class.off]="connection() !== 'live'"></span>
          {{ connectionLabel() }}
        </span>
        <span class="spacer"></span>
        <button class="btn btn-small" type="button" (click)="toggleSound()" [attr.aria-pressed]="soundOn()">
          {{ soundOn() ? '🔔 Sound on' : '🔕 Sound off' }}
        </button>
        <label class="checkbox">
          <input type="checkbox" [checked]="showCompleted()" (change)="toggleCompleted($event)" />
          Show completed today
        </label>
      </div>

      @if (error()) {
        <div class="alert alert-error" role="alert">{{ error() }}</div>
      }

      @if (notice(); as text) {
        <div class="alert alert-error row" role="status">
          <span>{{ text }}</span>
          <span class="spacer"></span>
          <button class="btn btn-small" type="button" (click)="notice.set(null)">OK</button>
        </div>
      }

      @if (loading()) {
        <div class="spinner" aria-label="Loading"></div>
      } @else {
        <div class="board">
          @for (col of columns; track col.status) {
            <section class="col" [attr.aria-label]="col.title">
              <h2>{{ col.title }} <span class="count">{{ byStatus(col.status).length }}</span></h2>
              <div class="stack">
                @for (order of byStatus(col.status); track order.id) {
                  <article class="card order" [class]="'card order s-' + order.status" [class.fresh]="fresh().has(order.id)">
                    <div class="row">
                      <span class="table-no">Table {{ order.tableNumber }}</span>
                      <span class="spacer"></span>
                      <span class="muted small">{{ ago(order) }}</span>
                    </div>
                    <ul>
                      @for (line of order.items; track line.menuItemId) {
                        <li><b>{{ line.quantity }}×</b><span>{{ line.name }}</span></li>
                      }
                    </ul>
                    @if (order.notes) {
                      <div class="note">📝 {{ order.notes }}</div>
                    }
                    <div class="row">
                      <span class="bold">{{ order.total | inr }}</span>
                      <span class="spacer"></span>
                      @if (cancellable(order)) {
                        <button class="btn btn-danger btn-small" type="button" [disabled]="busy().has(order.id)" (click)="cancel(order)">Cancel</button>
                      }
                      @if (advanceLabel(order); as label) {
                        <button class="btn btn-primary" type="button" [disabled]="busy().has(order.id)" (click)="advance(order)">{{ label }}</button>
                      }
                    </div>
                  </article>
                } @empty {
                  <p class="empty">Nothing here</p>
                }
              </div>
            </section>
          }
        </div>

        @if (showCompleted()) {
          <section>
            <h2 style="margin: 10px 0">Completed today <span class="count">{{ completed().length }}</span></h2>
            <div class="stack">
              @for (order of completed(); track order.id) {
                <article class="card row-wrap">
                  <span class="bold">Table {{ order.tableNumber }}</span>
                  <span class="badge" [class]="'badge badge-' + order.status">{{ order.status }}</span>
                  <span class="muted small">{{ summary(order) }}</span>
                  <span class="spacer"></span>
                  <span class="bold">{{ order.total | inr }}</span>
                  <span class="muted small">{{ ago(order) }}</span>
                </article>
              } @empty {
                <p class="empty">No completed orders yet today</p>
              }
            </div>
          </section>
        }
      }
    </main>
  `
})
export class AdminOrders {
  private readonly orderService = inject(OrderService);
  private readonly auth = inject(AuthService);

  readonly columns: Column[] = [
    { status: 'New', title: 'New' },
    { status: 'Preparing', title: 'Preparing' },
    { status: 'Ready', title: 'Ready' }
  ];

  readonly orders = signal<Order[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly connection = signal<ConnectionState>('connecting');
  readonly showCompleted = signal(false);
  /** Shown when an order is cancelled by someone other than this screen (usually the customer). */
  readonly notice = signal<string | null>(null);
  readonly soundOn = signal(localStorage.getItem('soundOn') !== 'false');
  readonly fresh = signal<ReadonlySet<number>>(new Set());
  readonly busy = signal<ReadonlySet<number>>(new Set());
  private readonly now = signal(Date.now());

  readonly completed = computed(() =>
    this.orders()
      .filter((o) => isClosed(o.status) && isToday(o.updatedAt))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  );

  readonly connectionLabel = computed(() => {
    switch (this.connection()) {
      case 'live':
        return 'Live';
      case 'connecting':
        return 'Connecting…';
      default:
        return 'Reconnecting… (refreshing every minute)';
    }
  });

  private audio: AudioContext | null = null;

  constructor() {
    this.refresh(true);

    const hub = connectOrderHub({
      accessToken: () => this.auth.token(),
      onCreated: (order) => {
        this.upsert(order);
        this.markFresh(order.id);
        this.beep();
      },
      onUpdated: (order) => {
        const before = this.orders().find((o) => o.id === order.id);
        if (order.status === 'Cancelled' && before && before.status !== 'Cancelled' && !this.busy().has(order.id)) {
          this.notice.set(`Table ${order.tableNumber} cancelled their order: ${this.summary(order)}.`);
          this.beep();
        }
        this.upsert(order);
      },
      onState: (state) => this.connection.set(state),
      onConnected: () => this.refresh(false)
    });

    const poll = setInterval(() => this.refresh(false), 60000);
    const clock = setInterval(() => this.now.set(Date.now()), 30000);

    inject(DestroyRef).onDestroy(() => {
      hub.stop();
      clearInterval(poll);
      clearInterval(clock);
      void this.audio?.close();
    });
  }

  byStatus(status: OrderStatus): Order[] {
    // Oldest first: that is the order the kitchen should work in.
    return this.orders()
      .filter((o) => o.status === status)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  ago(order: Order): string {
    return timeAgo(isClosed(order.status) ? order.updatedAt : order.createdAt, this.now());
  }

  summary(order: Order): string {
    return order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ');
  }

  cancellable(order: Order): boolean {
    return canCancel(order.status);
  }

  advanceLabel(order: Order): string | null {
    switch (nextStatus(order.status)) {
      case 'Preparing':
        return 'Start';
      case 'Ready':
        return 'Mark ready';
      case 'Served':
        return 'Served';
      default:
        return null;
    }
  }

  advance(order: Order): void {
    const next = nextStatus(order.status);
    if (next) this.changeStatus(order, next);
  }

  cancel(order: Order): void {
    if (confirm(`Cancel the order for table ${order.tableNumber}?`)) {
      this.changeStatus(order, 'Cancelled');
    }
  }

  toggleCompleted(event: Event): void {
    this.showCompleted.set((event.target as HTMLInputElement).checked);
    this.refresh(false);
  }

  toggleSound(): void {
    const on = !this.soundOn();
    this.soundOn.set(on);
    try {
      localStorage.setItem('soundOn', String(on));
    } catch {
      /* ignore */
    }
    if (on) this.beep(); // a click is the user gesture browsers require before allowing sound
  }

  private changeStatus(order: Order, status: OrderStatus): void {
    this.setBusy(order.id, true);
    this.error.set(null);
    this.orderService.updateStatus(order.id, status).subscribe({
      next: (updated) => {
        this.upsert(updated);
        this.setBusy(order.id, false);
      },
      error: () => {
        this.setBusy(order.id, false);
        this.error.set('Could not update that order. It may have changed. Refreshing…');
        this.refresh(false);
      }
    });
  }

  private refresh(initial: boolean): void {
    this.orderService.list(this.showCompleted()).subscribe({
      next: (orders) => {
        this.orders.set(orders);
        this.loading.set(false);
        if (!initial) this.error.set(null);
      },
      error: () => {
        this.loading.set(false);
        if (initial || this.orders().length === 0) {
          this.error.set("Can't load orders. We'll keep trying.");
        }
      }
    });
  }

  private upsert(order: Order): void {
    const rest = this.orders().filter((o) => o.id !== order.id);
    const keep = !isClosed(order.status) || this.showCompleted();
    this.orders.set(keep ? [...rest, order] : rest);
  }

  private markFresh(id: number): void {
    this.fresh.set(new Set([...this.fresh(), id]));
    setTimeout(() => {
      const next = new Set(this.fresh());
      next.delete(id);
      this.fresh.set(next);
    }, 8000);
  }

  private setBusy(id: number, on: boolean): void {
    const next = new Set(this.busy());
    if (on) next.add(id);
    else next.delete(id);
    this.busy.set(next);
  }

  private beep(): void {
    if (!this.soundOn()) return;
    try {
      this.audio ??= new AudioContext();
      const ctx = this.audio;
      void ctx.resume();
      const start = ctx.currentTime;
      [880, 1175].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, start + i * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.25, start + i * 0.18 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + i * 0.18 + 0.16);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start + i * 0.18);
        osc.stop(start + i * 0.18 + 0.18);
      });
    } catch {
      /* no audio support: the visual highlight still shows */
    }
  }
}
