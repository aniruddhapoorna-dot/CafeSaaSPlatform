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

  list(includeClosed: boolean): Observable<Order[]> {
    const params = new HttpParams().set('includeClosed', includeClosed);
    return this.http.get<Order[]>('/api/orders', { params });
  }

  updateStatus(id: number, status: OrderStatus): Observable<Order> {
    return this.http.patch<Order>(`/api/orders/${id}/status`, { status });
  }

  // ---- "your current order" memory, per cafe + table, kept in this browser ----
  private lastOrderKey(tenantId: string, tableId: number | string): string {
    return `lastOrder:${tenantId.toLowerCase()}:${tableId}`;
  }

  rememberOrder(tenantId: string, tableId: number | string, publicId: string): void {
    try {
      localStorage.setItem(this.lastOrderKey(tenantId, tableId), publicId);
    } catch {
      /* storage can be blocked; the order page still works from the URL */
    }
  }

  recallOrder(tenantId: string, tableId: number | string): string | null {
    try {
      return localStorage.getItem(this.lastOrderKey(tenantId, tableId));
    } catch {
      return null;
    }
  }

  forgetOrder(tenantId: string, tableId: number | string): void {
    try {
      localStorage.removeItem(this.lastOrderKey(tenantId, tableId));
    } catch {
      /* ignore */
    }
  }

  /** Which cafe and table did this order come from? Looked up from the browser's own memory. */
  findContext(publicId: string): { tenantId: string; tableId: string } | null {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('lastOrder:') && localStorage.getItem(key) === publicId) {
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
