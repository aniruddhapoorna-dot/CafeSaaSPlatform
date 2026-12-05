import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import QRCode from 'qrcode';
import { CafeTable } from '../../services/models';
import { TablesService } from '../../services/tables';
import { TenantService } from '../../services/tenant';
import { AuthService } from '../../services/auth';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-admin-tables',
  styles: [
    `
      .tables { display: flex; flex-wrap: wrap; gap: 8px; }
      .tbl { display: inline-flex; align-items: center; gap: 4px; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 4px 4px 4px 14px; font-weight: 650; }
      .tbl button { border: none; background: transparent; width: 32px; height: 32px; border-radius: 8px; cursor: pointer; color: var(--muted); font-size: 1.1rem; }
      .tbl button:hover { background: var(--danger-soft); color: var(--danger); }
      .qr-grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); }
      .qr-card { text-align: center; padding: 16px; border: 2px dashed var(--line); border-radius: 16px; background: #fff; break-inside: avoid; page-break-inside: avoid; }
      .qr-card img { width: 100%; max-width: 200px; height: auto; image-rendering: pixelated; }
      .qr-card .cafe { font-weight: 750; font-size: 1.1rem; }
      .qr-card .no { font-size: 1.9rem; font-weight: 800; margin: 2px 0; }
      .qr-card .url { font-size: 0.65rem; color: var(--muted); word-break: break-all; margin-top: 6px; }
      @media print {
        .qr-grid { grid-template-columns: repeat(2, 1fr); gap: 12px; }
        .qr-card { border: 1px solid #999; }
        .hide-print { display: none !important; }
      }
    `
  ],
  template: `
    <main class="page-wide stack">
      <div class="no-print stack">
        <div class="row-wrap">
          <h1>Tables &amp; QR codes</h1>
          <span class="spacer"></span>
          <button class="btn btn-primary" type="button" [disabled]="tables().length === 0 || generating()" (click)="printAll()">
            🖨 Print all QR codes
          </button>
        </div>

        @if (error()) {
          <div class="alert alert-error" role="alert">{{ error() }}</div>
        }

        <div class="card stack">
          <h2>Add tables</h2>
          <div class="row-wrap">
            <div class="field">
              <label for="one">Add one table number</label>
              <div class="row">
                <input id="one" class="input" style="width: 110px" type="number" min="1" inputmode="numeric" [value]="single()" (input)="single.set(val($event))" />
                <button class="btn" type="button" [disabled]="busy()" (click)="addOne()">Add</button>
              </div>
            </div>
            <div class="field">
              <label for="many">Or create tables 1 to N</label>
              <div class="row">
                <input id="many" class="input" style="width: 110px" type="number" min="1" max="200" inputmode="numeric" [value]="many()" (input)="many.set(val($event))" />
                <button class="btn" type="button" [disabled]="busy()" (click)="addRange()">Create</button>
              </div>
            </div>
          </div>
        </div>

        @if (loading()) {
          <div class="spinner" aria-label="Loading"></div>
        } @else if (tables().length === 0) {
          <p class="empty">No tables yet. Add some above, then print their QR codes.</p>
        } @else {
          <div class="tables">
            @for (t of tables(); track t.id) {
              <span class="tbl">Table {{ t.number }}
                <button type="button" [attr.aria-label]="'Delete table ' + t.number" title="Delete table" (click)="remove(t)">✕</button>
              </span>
            }
          </div>
        }
      </div>

      @if (tables().length > 0) {
        <p class="muted small no-print">
          Each QR code opens <b>{{ baseUrl }}/cafe/{{ tenantId() }}/table/&lt;number&gt;</b>. Print, cut and stick one on each table.
        </p>

        <div class="qr-grid">
          @for (t of tables(); track t.id) {
            <article class="qr-card" [class.hide-print]="printOnly() !== null && printOnly() !== t.number">
              <div class="cafe">{{ cafeName() }}</div>
              <div class="no">Table {{ t.number }}</div>
              @if (qr()[t.number]; as src) {
                <img [src]="src" [alt]="'QR code for table ' + t.number" />
              } @else {
                <div class="spinner"></div>
              }
              <div class="bold">Scan to order</div>
              <div class="url">{{ urlFor(t.number) }}</div>
              <button class="btn btn-small no-print" style="margin-top: 10px" type="button" (click)="printOne(t.number)">Print this one</button>
            </article>
          }
        </div>
      }
    </main>
  `
})
export class AdminTables {
  private readonly tablesService = inject(TablesService);
  private readonly tenantService = inject(TenantService);
  private readonly auth = inject(AuthService);

  readonly baseUrl = window.location.origin;
  readonly tenantId = computed(() => this.auth.tenantId() ?? '');

  readonly tables = signal<CafeTable[]>([]);
  readonly qr = signal<Record<number, string>>({});
  readonly cafeName = signal('');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly generating = signal(false);
  readonly error = signal<string | null>(null);
  readonly single = signal('');
  readonly many = signal('');
  readonly printOnly = signal<number | null>(null);

  constructor() {
    this.tenantService.getInfo().subscribe({
      next: (info) => this.cafeName.set(info.name),
      error: () => this.cafeName.set(this.tenantId())
    });
    this.load();
    window.addEventListener('afterprint', this.resetPrint);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('afterprint', this.resetPrint));
  }

  private readonly resetPrint = () => this.printOnly.set(null);

  val(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  urlFor(number: number): string {
    return `${this.baseUrl}/cafe/${this.tenantId()}/table/${number}`;
  }

  load(): void {
    this.tablesService.list().subscribe({
      next: (tables) => {
        this.tables.set(tables);
        this.loading.set(false);
        void this.generate(tables);
      },
      error: () => {
        this.loading.set(false);
        this.error.set("Can't load tables. Please refresh.");
      }
    });
  }

  private async generate(tables: CafeTable[]): Promise<void> {
    const have = this.qr();
    const next: Record<number, string> = { ...have };
    for (const t of tables) {
      next[t.number] = await QRCode.toDataURL(this.urlFor(t.number), {
        width: 400,
        margin: 1,
        errorCorrectionLevel: 'M'
      });
    }
    this.qr.set(next);
  }

  async addOne(): Promise<void> {
    const n = Number(this.single());
    if (!Number.isInteger(n) || n < 1 || n > 1000) {
      this.error.set('Enter a whole table number between 1 and 1000.');
      return;
    }
    await this.create([n]);
    this.single.set('');
  }

  async addRange(): Promise<void> {
    const n = Number(this.many());
    if (!Number.isInteger(n) || n < 1 || n > 200) {
      this.error.set('Enter how many tables to create (1 to 200).');
      return;
    }
    const existing = new Set(this.tables().map((t) => t.number));
    const numbers = Array.from({ length: n }, (_, i) => i + 1).filter((x) => !existing.has(x));
    await this.create(numbers);
    this.many.set('');
  }

  private async create(numbers: number[]): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      for (const number of numbers) {
        try {
          await firstValueFrom(this.tablesService.add(number));
        } catch (err) {
          // 409 = already exists, which is fine when creating a range.
          if (!(err instanceof HttpErrorResponse && err.status === 409)) throw err;
          if (numbers.length === 1) this.error.set(`Table ${number} already exists.`);
        }
      }
      const tables = await firstValueFrom(this.tablesService.list());
      this.tables.set(tables);
      await this.generate(tables);
    } catch {
      this.error.set('Could not add the table(s). Please try again.');
    } finally {
      this.busy.set(false);
    }
  }

  remove(table: CafeTable): void {
    if (!confirm(`Delete table ${table.number}? Its printed QR code will stop working.`)) return;
    this.tablesService.remove(table.number).subscribe({
      next: () => this.tables.update((list) => list.filter((t) => t.id !== table.id)),
      error: () => this.error.set('Could not delete that table.')
    });
  }

  printAll(): void {
    this.printOnly.set(null);
    setTimeout(() => window.print(), 50);
  }

  printOne(number: number): void {
    this.printOnly.set(number);
    setTimeout(() => window.print(), 50);
  }
}
