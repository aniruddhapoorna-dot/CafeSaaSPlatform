import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { InrPipe } from '../../pipes/inr.pipe';
import { Order } from '../../services/models';
import { OrderService } from '../../services/order';
import { STATUS_STEPS, canCustomerCancel, isClosed, statusLabel } from '../../services/order-status';
import { ConnectionState, connectOrderHub } from '../../services/realtime';

@Component({
  selector: 'app-order-status',
  imports: [InrPipe, RouterLink],
  styles: [
    `
      .steps { display: flex; align-items: flex-start; }
      .stepper { flex: 1; text-align: center; position: relative; }
      .stepper::before { content: ''; position: absolute; top: 17px; left: -50%; right: 50%; height: 4px; background: var(--line); }
      .stepper:first-child::before { display: none; }
      .stepper.done::before, .stepper.current::before { background: var(--brand); }
      .dot { position: relative; z-index: 1; width: 36px; height: 36px; margin: 0 auto 6px; border-radius: 50%; background: var(--line); color: var(--muted); display: grid; place-items: center; font-weight: 700; }
      .stepper.done .dot { background: var(--brand); color: #fff; }
      .stepper.current .dot { background: var(--brand); color: #fff; box-shadow: 0 0 0 6px var(--brand-soft); }
      .stepper .label { font-size: 0.78rem; color: var(--muted); }
      .stepper.current .label { color: var(--ink); font-weight: 700; }
      .headline { font-size: 1.6rem; font-weight: 750; text-align: center; margin: 4px 0 2px; }
      .line { display: flex; justify-content: space-between; gap: 10px; padding: 6px 0; }
      .live { display: inline-flex; align-items: center; gap: 6px; }
      .live i { width: 8px; height: 8px; border-radius: 50%; background: var(--brand); }
      .live.off i { background: var(--warn); }
    `
  ],
  template: `
    <main class="page stack">
      @if (loading()) {
        <div class="spinner" aria-label="Loading"></div>
      } @else if (failed()) {
        <div class="card stack center" style="margin-top: 12vh">
          <h2>Can't reach the cafe right now</h2>
          <p class="muted">Check your internet connection and try again.</p>
          <button class="btn btn-primary" type="button" (click)="retry()">Try again</button>
        </div>
      } @else if (notFound()) {
        <div class="card stack center" style="margin-top: 12vh">
          <h2>We can't find this order</h2>
          <p class="muted">Check the link, or ask a member of staff.</p>
        </div>
      } @else if (order(); as o) {
        <div class="card stack" [class.alert-error]="o.status === 'Cancelled'">
          <p class="muted center small">Table {{ o.tableNumber }}</p>
          <div class="headline" role="status" aria-live="polite">{{ headline() }}</div>

          @if (o.status === 'Cancelled') {
            <p class="center">This order was cancelled. Please speak to a member of staff.</p>
          } @else {
            <div class="steps" aria-label="Order progress">
              @for (step of steps; track step; let i = $index) {
                <div class="stepper" [class.done]="i < currentIndex()" [class.current]="i === currentIndex()">
                  <div class="dot">{{ i < currentIndex() ? '✓' : i + 1 }}</div>
                  <div class="label">{{ label(step) }}</div>
                </div>
              }
            </div>
          }
        </div>

        <div class="card">
          <h3 style="margin-bottom: 6px">Your order</h3>
          @for (line of o.items; track line.menuItemId) {
            <div class="line">
              <span>{{ line.quantity }} × {{ line.name }}</span>
              <span>{{ line.unitPrice * line.quantity | inr }}</span>
            </div>
          }
          @if (o.notes) {
            <p class="muted small" style="margin-top: 6px">Note: {{ o.notes }}</p>
          }
          <hr style="border: none; border-top: 1px solid var(--line); margin: 10px 0" />
          <div class="line bold"><span>Total</span><span>{{ o.total | inr }}</span></div>
          @if (o.paidAt) {
            <p class="muted small">Paid. Thank you!</p>
          } @else {
            <p class="muted small">Pay at the counter.</p>
          }
        </div>

        @if (canCancel()) {
          <div class="card stack">
            <button class="btn btn-danger btn-block" type="button" [disabled]="cancelling()" (click)="cancelOrder()">
              {{ cancelling() ? 'Cancelling…' : 'Cancel this order' }}
            </button>
            <p class="muted small center">You can cancel until the kitchen starts preparing it.</p>
          </div>
        } @else if (o.status === 'Preparing' || o.status === 'Ready') {
          <p class="muted small center">It's already being prepared, so it can't be cancelled here. Please ask a member of staff if you need a change.</p>
        }
        @if (cancelError()) {
          <div class="alert alert-error" role="alert">{{ cancelError() }}</div>
        }

        <div class="row-wrap" style="justify-content: space-between">
          <span class="muted small live" [class.off]="connection() !== 'live'">
            <i></i>{{ connection() === 'live' ? 'Updating live' : 'Reconnecting…' }}
          </span>
        </div>

        @if (menuLink(); as link) {
          <a class="btn btn-block" [routerLink]="link">{{ closed() ? 'Order again' : 'Order more' }}</a>
        }
      }
    </main>
  `
})
export class OrderStatusPage {
  private readonly route = inject(ActivatedRoute);
  private readonly orders = inject(OrderService);

  readonly steps = STATUS_STEPS;
  readonly order = signal<Order | null>(null);
  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly failed = signal(false);
  readonly connection = signal<ConnectionState>('connecting');

  readonly cancelling = signal(false);
  readonly cancelError = signal<string | null>(null);

  readonly canCancel = computed(() => {
    const o = this.order();
    return o ? canCustomerCancel(o.status) && !o.paidAt : false;
  });

  readonly closed = computed(() => {
    const o = this.order();
    return o ? isClosed(o.status) : false;
  });
  readonly currentIndex = computed(() => {
    const o = this.order();
    return o ? STATUS_STEPS.indexOf(o.status) : 0;
  });
  readonly headline = computed(() => {
    const o = this.order();
    if (!o) return '';
    if (o.status === 'Ready') return 'Your order is ready!';
    if (o.status === 'Served') return 'Enjoy your meal!';
    return statusLabel(o.status);
  });
  readonly menuLink = computed(() => {
    const o = this.order();
    if (!o) return null;
    const ctx = this.orders.findContext(o.publicId);
    const tenantId = ctx?.tenantId ?? sessionStorage.getItem('tenantId');
    if (!tenantId) return null;
    return ['/cafe', tenantId, 'table', ctx?.tableId ?? o.tableNumber];
  });

  private publicId = '';

  constructor() {
    this.publicId = this.route.snapshot.paramMap.get('publicId') ?? '';
    this.fetch(true);

    const hub = connectOrderHub({
      onUpdated: (updated) => {
        if (updated.publicId === this.publicId) this.order.set(updated);
      },
      onState: (state) => this.connection.set(state),
      onConnected: (connection) => {
        // Group membership is lost on reconnect, so join again every time.
        void connection.invoke('WatchOrder', this.publicId).catch(() => undefined);
        this.fetch(false);
      }
    });

    const poll = setInterval(() => this.fetch(false), 15000);

    inject(DestroyRef).onDestroy(() => {
      hub.stop();
      clearInterval(poll);
    });
  }

  retry(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.fetch(true);
  }

  cancelOrder(): void {
    if (this.cancelling() || !this.canCancel()) return;
    if (!confirm('Cancel this order?')) return;

    this.cancelling.set(true);
    this.cancelError.set(null);
    this.orders.cancel(this.publicId).subscribe({
      next: (order) => {
        this.order.set(order);
        this.cancelling.set(false);
      },
      error: (err: unknown) => {
        this.cancelling.set(false);
        if (err instanceof HttpErrorResponse && err.status === 409) {
          this.cancelError.set(
            (err.error as { message?: string } | null)?.message ??
              "The kitchen has already started this order, so it can't be cancelled."
          );
        } else if (err instanceof HttpErrorResponse && err.status === 429) {
          this.cancelError.set('Too many requests. Please wait a minute and try again.');
        } else {
          this.cancelError.set("We couldn't cancel the order. Check your connection and try again.");
        }
        this.fetch(false); // show the true, current status
      }
    });
  }

  label(step: (typeof STATUS_STEPS)[number]): string {
    return step === 'New' ? 'Received' : step === 'Preparing' ? 'Preparing' : step;
  }

  private fetch(initial: boolean): void {
    if (!this.publicId) {
      this.loading.set(false);
      this.notFound.set(true);
      return;
    }
    this.orders.get(this.publicId).subscribe({
      next: (order) => {
        this.order.set(order);
        this.notFound.set(false);
        this.failed.set(false);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        if (initial) {
          const missing = err instanceof HttpErrorResponse && err.status === 404;
          this.loading.set(false);
          this.notFound.set(missing);
          this.failed.set(!missing);
        }
      }
    });
  }
}
