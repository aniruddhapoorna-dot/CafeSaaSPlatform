import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth';

@Component({
  selector: 'app-admin-login',
  template: `
    <main class="page" style="padding-top: 10vh">
      <form class="card stack" (submit)="submit($event)" autocomplete="on">
        <div class="center">
          <div style="font-size: 2.6rem" aria-hidden="true">☕</div>
          <h1>Staff login</h1>
        </div>

        <div class="field">
          <label for="tenant">Cafe ID <span class="muted small">(leave blank if you only have one)</span></label>
          <input id="tenant" class="input" name="tenant" autocapitalize="none" autocomplete="organization" [value]="tenantId()" (input)="tenantId.set(value($event))" />
        </div>
        <div class="field">
          <label for="username">Username</label>
          <input id="username" class="input" name="username" autocapitalize="none" autocomplete="username" required [value]="username()" (input)="username.set(value($event))" />
        </div>
        <div class="field">
          <label for="password">Password</label>
          <input id="password" class="input" type="password" name="password" autocomplete="current-password" required [value]="password()" (input)="password.set(value($event))" />
        </div>

        @if (error()) {
          <div class="alert alert-error" role="alert">{{ error() }}</div>
        }

        <button class="btn btn-primary btn-block" type="submit" [disabled]="busy() || !username() || !password()">
          {{ busy() ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>
    </main>
  `
})
export class AdminLogin {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly tenantId = signal(localStorage.getItem('lastTenant') ?? '');
  readonly username = signal('');
  readonly password = signal('');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  submit(event: Event): void {
    event.preventDefault();
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);

    const tenantId = this.tenantId().trim().toLowerCase();
    this.auth
      .login({
        username: this.username().trim(),
        password: this.password(),
        tenantId: tenantId || undefined
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          void this.router.navigate(['/admin/orders']);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          const status = err instanceof HttpErrorResponse ? err.status : 0;
          if (status === 429) {
            this.error.set('Too many attempts. Please wait a minute and try again.');
          } else if (status === 401 || status === 400) {
            this.error.set('Wrong cafe ID, username or password.');
          } else {
            this.error.set("Can't reach the server. Check your connection and try again.");
          }
        }
      });
  }
}
