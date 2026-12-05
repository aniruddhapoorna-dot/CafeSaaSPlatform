import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { TenantInfo } from './models';

/** Customer side: which cafe and table did the QR code point at? */
@Injectable({ providedIn: 'root' })
export class TenantService {
  private readonly http = inject(HttpClient);

  /** Remember the cafe for this browser tab so the interceptor can send X-Tenant-ID. */
  setCustomerTenant(tenantId: string): void {
    sessionStorage.setItem('tenantId', tenantId.trim().toLowerCase());
  }

  getInfo(): Observable<TenantInfo> {
    return this.http.get<TenantInfo>('/api/tenant');
  }
}
