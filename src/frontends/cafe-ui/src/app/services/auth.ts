import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

export interface LoginResponse {
  token: string;
  username: string;
  tenantId: string;
  role: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  readonly currentUser = signal<string | null>(localStorage.getItem('admin_user'));
  readonly token = signal<string | null>(localStorage.getItem('admin_token'));
  readonly tenantId = signal<string | null>(localStorage.getItem('tenantId'));

  login(credentials: {
    username: string;
    password: string;
    tenantId?: string;
  }): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/auth/login', credentials).pipe(
      tap((res) => {
        localStorage.setItem('admin_token', res.token);
        localStorage.setItem('admin_user', res.username);
        if (res.tenantId) {
          localStorage.setItem('tenantId', res.tenantId);
          localStorage.setItem('lastTenant', res.tenantId);
          this.tenantId.set(res.tenantId);
        }
        this.token.set(res.token);
        this.currentUser.set(res.username);
      })
    );
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<void>('/api/auth/change-password', { currentPassword, newPassword });
  }

  logout(): void {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_user');
    localStorage.removeItem('tenantId');
    this.token.set(null);
    this.currentUser.set(null);
    this.tenantId.set(null);
  }

  isAuthenticated(): boolean {
    return !!this.token();
  }
}
