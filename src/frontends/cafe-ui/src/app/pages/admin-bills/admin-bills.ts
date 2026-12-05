import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { InrPipe } from '../../pipes/inr.pipe';
import { AuthService } from '../../services/auth';
import { BillsService } from '../../services/bills';
import { Order, TableBill } from '../../services/models';
import { statusLabel, timeAgo } from '../../services/order-status';
import { ConnectionState, connectOrderHub } from '../../services/realtime';

@Component({
  selector: 'app-admin-bills',
  imports: [InrPipe],
  styles: [
    `
      .bills { display: grid; gap: 14px; grid-template-columns: 1fr; }
      @media (min-width: 800px) { .bills { grid-template-columns: 1fr 1fr; } }
      .head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
      .table-no { font-size: 1.35rem; font-weight: 800; }
      .grand { font-size: 1.35rem; font-weight: 800; color: var(--brand); }
      .order { border-top: 1px solid var(--line); padding-top: 8px; margin-top: 8px; }
      .order .meta { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
      .line { display: flex; justify-content: space-between; gap: 10px; padding: 1px 0; }
      .pending { background: var(--warn-soft); color: var(--warn); border-radius: 8px; padding: 6px 10px; font-size: 0.9rem; margin-top: 8px; }
      .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--brand); display: inline-block; }
      .dot.off { background: var(--warn); }
    `
  ],
  template: `
    <main class="page-wide stack">
      <div class="row-wrap">
        <h1>Bills</h1>
        <span class="muted small row" style="gap: 6px" role="status">
          <span class="dot" [class.off]="connection() !== 'live'"></span>
          {{ connection() === 'live' ? 'Live' : 'Updating every minute' }}
        </span>
      </div>
      <p class="muted">Tables that still owe money. When a customer pays at the counter, tap <b>Mark paid</b>.</p>

      @if (error()) {
        <div class="alert alert-error" role="alert">{{ error() }}</div>
      }

      @if (loading()) {
        <div class="spinner" aria-label="Loading"></div>
      } @else if (bills().length === 0) {
        <p class="empty">No unpaid tables right now.</p>
      } @else {
        <div class="bills">
          @for (bill of bills(); track bill.tableNumber) {
            <article class="card">
              <div class="head">
                <span class="table-no">Table {{ bill.tableNumber }}</span>
                <span class="grand">{{ bill.total | inr }}</span>
              </div>

              @for (order of bill.orders; track order.id) {
                <div class="order">
                  <div class="meta">
                    <span class="badge badge-{{ order.status }}">{{ label(order) }}</span>
                    <span class="muted small">{{ ago(order) }}</span>
                    <span class="spacer"></span>
                    <span class="bold">{{ order.total | inr }}</span>
                  </div>
                  @for (line of order.items; track line.menuItemId) {
                    <div class="line small">
                      <span>{{ line.quantity }} × {{ line.name }}</span>
                      <span>{{ line.unitPrice * line.quantity | inr }}</span>
                    </div>
                  }
                </div>
              }

              @if (unfinished(bill) > 0) {
                <p class="pending">
                  {{ unfinished(bill) }} {{ unfinished(bill) === 1 ? 'order is' : 'orders are' }} not served yet.
                </p>
              }

              <button class="btn btn-primary btn-block" style="margin-top: 12px" type="button"
                [disabled]="paying() === bill.tableNumber" (click)="pay(bill)">
                {{ paying() === bill.tableNumber ? 'Saving…' : 'Mark paid ' + (bill.total | inr) }}
              </button>
            </article>
          }
        </div>
      }
    </main>
  `
})
export class AdminBills {
  private readonly billsService = inject(BillsService);
  private readonly auth = inject(AuthService);

  readonly bills = signal<TableBill[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly paying = signal<number | null>(null);
  readonly connection = signal<ConnectionState>('connecting');

  constructor() {
    this.refresh();

    // Any order change (new order, status, cancel, paid on another screen) may change a bill.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => this.refresh(), 400);
    };

    const hub = connectOrderHub({
      accessToken: () => this.auth.token(),
      onCreated: soon,
      onUpdated: soon,
      onState: (state) => this.connection.set(state),
      onConnected: () => this.refresh()
    });
    const poll = setInterval(() => this.refresh(), 60000);

    inject(DestroyRef).onDestroy(() => {
      hub.stop();
      clearInterval(poll);
      clearTimeout(timer);
    });
  }

  label(order: Order): string {
    return statusLabel(order.status);
  }

  ago(order: Order): string {
    return timeAgo(order.createdAt);
  }

  /** Orders on this bill that the customer has not been served yet. */
  unfinished(bill: TableBill): number {
    return bill.orders.filter((o) => o.status !== 'Served').length;
  }

  pay(bill: TableBill): void {
    if (this.paying() !== null) return;

    const amount = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(bill.total);
    const message =
      this.unfinished(bill) > 0
        ? `Table ${bill.tableNumber} still has orders that are not served yet.\nMark everything paid anyway (${amount})?`
        : `Mark Table ${bill.tableNumber} as paid (${amount})?`;
    if (!confirm(message)) return;

    this.paying.set(bill.tableNumber);
    this.error.set(null);
    this.billsService.pay(bill.tableNumber).subscribe({
      next: () => {
        this.paying.set(null);
        this.bills.update((list) => list.filter((b) => b.tableNumber !== bill.tableNumber));
        this.refresh();
      },
      error: (err: unknown) => {
        this.paying.set(null);
        const text = err instanceof HttpErrorResponse ? (err.error as { message?: string } | null)?.message : undefined;
        this.error.set(text ?? 'Could not mark the table as paid. Please try again.');
        this.refresh();
      }
    });
  }

  private refresh(): void {
    this.billsService.list().subscribe({
      next: (bills) => {
        this.bills.set(bills);
        this.loading.set(false);
        this.error.set(null);
      },
      error: () => {
        this.loading.set(false);
        if (this.bills().length === 0) {
          this.error.set("Can't load the bills. We'll keep trying.");
        }
      }
    });
  }
}
