import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../services/auth';
import { TenantService } from '../../services/tenant';

@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  styles: [
    `
      header { background: var(--surface); border-bottom: 1px solid var(--line); position: sticky; top: 0; z-index: 10; }
      .bar { max-width: 1200px; margin: 0 auto; padding: 8px 16px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
      .brand { font-weight: 750; }
      nav { display: flex; gap: 6px; flex: 1; }
      .nav-link { min-height: 40px; padding: 0 14px; display: inline-flex; align-items: center; border-radius: 10px; color: var(--ink); text-decoration: none; font-weight: 600; }
      .nav-link.active { background: var(--brand-soft); color: var(--brand); }
    `
  ],
  template: `
    <header class="no-print">
      <div class="bar">
        <span class="brand">☕ {{ cafeName() || auth.tenantId() }}</span>
        <nav aria-label="Admin">
          <a class="nav-link" routerLink="orders" routerLinkActive="active">Orders</a>
          <a class="nav-link" routerLink="bills" routerLinkActive="active">Bills</a>
          <a class="nav-link" routerLink="menu" routerLinkActive="active">Menu</a>
          <a class="nav-link" routerLink="tables" routerLinkActive="active">Tables &amp; QR</a>
        </nav>
        <button class="btn btn-small" type="button" (click)="openPassword()">Password</button>
        <button class="btn btn-small" type="button" (click)="logout()">Log out</button>
      </div>
    </header>

    <router-outlet />

    @if (passwordOpen()) {
      <div class="overlay no-print" (click)="passwordOpen.set(false)" role="presentation">
        <form class="sheet stack" role="dialog" aria-modal="true" aria-label="Change password" (click)="$event.stopPropagation()" (submit)="changePassword($event)">
          <h2>Change password</h2>
          <div class="field">
            <label for="cur">Current password</label>
            <input id="cur" class="input" type="password" autocomplete="current-password" [value]="current()" (input)="current.set(val($event))" />
          </div>
          <div class="field">
            <label for="new">New password <span class="muted small">(at least 8 characters)</span></label>
            <input id="new" class="input" type="password" autocomplete="new-password" [value]="next()" (input)="next.set(val($event))" />
          </div>
          @if (message(); as m) {
            <div class="alert" [class.alert-error]="m.error" [class.alert-ok]="!m.error" role="alert">{{ m.text }}</div>
          }
          <div class="row">
            <button class="btn btn-primary" type="submit" [disabled]="busy() || !current() || next().length < 8">Save</button>
            <button class="btn" type="button" (click)="passwordOpen.set(false)">Close</button>
          </div>
        </form>
      </div>
    }
  `
})
export class AdminShell {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly tenantService = inject(TenantService);
  private readonly title = inject(Title);

  /** The cafe's display name (shown in the header and the browser tab). */
  readonly cafeName = signal('');

  constructor() {
    this.tenantService.getInfo().subscribe({
      next: (tenant) => {
        this.cafeName.set(tenant.name);
        this.title.setTitle(`${tenant.name} · Staff`);
      },
      error: () => undefined // the header falls back to the cafe id
    });
  }

  readonly passwordOpen = signal(false);
  readonly current = signal('');
  readonly next = signal('');
  readonly busy = signal(false);
  readonly message = signal<{ text: string; error: boolean } | null>(null);

  val(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  openPassword(): void {
    this.current.set('');
    this.next.set('');
    this.message.set(null);
    this.passwordOpen.set(true);
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/admin/login']);
  }

  changePassword(event: Event): void {
    event.preventDefault();
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set(null);
    this.auth.changePassword(this.current(), this.next()).subscribe({
      next: () => {
        this.busy.set(false);
        this.current.set('');
        this.next.set('');
        this.message.set({ text: 'Password changed.', error: false });
      },
      error: (err: unknown) => {
        this.busy.set(false);
        const text =
          err instanceof HttpErrorResponse && err.status === 400
            ? ((err.error as { message?: string } | null)?.message ?? 'Could not change the password.')
            : 'Could not change the password. Try again.';
        this.message.set({ text, error: true });
      }
    });
  }
}
