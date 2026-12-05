import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { CreateOrderRequest, Order, OrderStatus } from './models';

@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);

  create(request: CreateOrderRequest): Observable<Order> {
    return this.http.post<Order>('/api/orders', request);
  }

  get(publicId: string): Observable<Order> {
    return this.http.get<Order>(`/api/orders/${publicId}`);
  }

  /** Customer cancels their own order. The server only allows it while the status is still New. */
  cancel(publicId: string): Observable<Order> {
    return this.http.post<Order>(`/api/orders/${publicId}/cancel`, {});
  }

  list(includeClosed: boolean): Observable<Order[]> {
    const params = new HttpParams().set('includeClosed', includeClosed);
    return this.http.get<Order[]>('/api/orders', { params });
  }

  updateStatus(id: number, status: OrderStatus): Observable<Order> {
    return this.http.patch<Order>(`/api/orders/${id}/status`, { status });
  }

  // ---- "your orders" memory, per cafe + table, kept in this browser ----
  // A table can place several orders in one visit; each one is tracked separately.
  private static readonly MAX_REMEMBERED = 20;

  private ordersKey(tenantId: string, tableId: number | string): string {
    return `orders:${tenantId.toLowerCase()}:${tableId}`;
  }

  private legacyKey(tenantId: string, tableId: number | string): string {
    return `lastOrder:${tenantId.toLowerCase()}:${tableId}`;
  }

  private readIds(key: string): string[] {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  private writeIds(key: string, ids: string[]): void {
    try {
      if (ids.length === 0) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, JSON.stringify(ids.slice(0, OrderService.MAX_REMEMBERED)));
      }
    } catch {
      /* storage can be blocked; each order page still works from its own URL */
    }
  }

  /** Adds a new order to this table's list (newest first). Earlier orders stay tracked. */
  rememberOrder(tenantId: string, tableId: number | string, publicId: string): void {
    const key = this.ordersKey(tenantId, tableId);
    const ids = this.readIds(key).filter((id) => id !== publicId);
    this.writeIds(key, [publicId, ...ids]);
  }

  /** Every order this browser placed from this table that we still follow, newest first. */
  recallOrders(tenantId: string, tableId: number | string): string[] {
    const key = this.ordersKey(tenantId, tableId);
    const ids = this.readIds(key);

    // Older versions kept just one order id under another key; carry it over once.
    try {
      const legacy = localStorage.getItem(this.legacyKey(tenantId, tableId));
      if (legacy) {
        localStorage.removeItem(this.legacyKey(tenantId, tableId));
        if (!ids.includes(legacy)) {
          ids.push(legacy);
          this.writeIds(key, ids);
        }
      }
    } catch {
      /* ignore */
    }
    return ids;
  }

  /** Stop following one order (it was served, cancelled or no longer exists). */
  forgetOrder(tenantId: string, tableId: number | string, publicId: string): void {
    const key = this.ordersKey(tenantId, tableId);
    this.writeIds(key, this.readIds(key).filter((id) => id !== publicId));
  }

  /** Which cafe and table did this order come from? Looked up from the browser's own memory. */
  findContext(publicId: string): { tenantId: string; tableId: string } | null {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith('orders:')) continue;
        if (this.readIds(key).includes(publicId)) {
          const [, tenantId, tableId] = key.split(':');
          if (tenantId && tableId) {
            return { tenantId, tableId };
          }
        }
      }
    } catch {
      /* ignore */
    }
    return null;
  }
}
