import { Injectable, computed, signal } from '@angular/core';
import { MenuItem } from './models';

export interface CartLine {
  menuItemId: number;
  name: string;
  unitPrice: number;
  quantity: number;
}

const MAX_PER_ITEM = 20;

/** Signal-based cart, saved in sessionStorage per cafe + table so a refresh keeps it. */
@Injectable({ providedIn: 'root' })
export class CartService {
  private storageKey = '';

  readonly lines = signal<CartLine[]>([]);
  readonly count = computed(() => this.lines().reduce((n, l) => n + l.quantity, 0));
  readonly total = computed(() =>
    this.lines().reduce((sum, l) => sum + l.unitPrice * l.quantity, 0)
  );

  /** Call when the menu page opens. Loads the saved cart for this cafe and table. */
  init(tenantId: string, tableId: number | string): void {
    this.storageKey = `cart:${tenantId.toLowerCase()}:${tableId}`;
    let loaded: CartLine[] = [];
    try {
      const raw = sessionStorage.getItem(this.storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        loaded = parsed.filter(
          (l) =>
            l &&
            Number.isInteger(l.menuItemId) &&
            typeof l.name === 'string' &&
            typeof l.unitPrice === 'number' &&
            Number.isInteger(l.quantity) &&
            l.quantity > 0
        );
      }
    } catch {
      loaded = [];
    }
    this.lines.set(loaded);
  }

  quantityOf(menuItemId: number): number {
    return this.lines().find((l) => l.menuItemId === menuItemId)?.quantity ?? 0;
  }

  add(item: Pick<MenuItem, 'id' | 'name' | 'price'>): void {
    const current = this.lines();
    const existing = current.find((l) => l.menuItemId === item.id);
    if (existing) {
      if (existing.quantity >= MAX_PER_ITEM) return;
      this.set(
        current.map((l) => (l.menuItemId === item.id ? { ...l, quantity: l.quantity + 1 } : l))
      );
    } else {
      this.set([
        ...current,
        { menuItemId: item.id, name: item.name, unitPrice: item.price, quantity: 1 }
      ]);
    }
  }

  remove(menuItemId: number): void {
    const next = this.lines()
      .map((l) => (l.menuItemId === menuItemId ? { ...l, quantity: l.quantity - 1 } : l))
      .filter((l) => l.quantity > 0);
    this.set(next);
  }

  /** Drop lines whose dish is no longer on the menu (sold out or deleted) and refresh prices. */
  reconcile(menu: MenuItem[]): void {
    const byId = new Map(menu.map((m) => [m.id, m]));
    const next = this.lines()
      .filter((l) => byId.has(l.menuItemId))
      .map((l) => {
        const m = byId.get(l.menuItemId)!;
        return { ...l, name: m.name, unitPrice: m.price };
      });
    this.set(next);
  }

  clear(): void {
    this.set([]);
  }

  private set(lines: CartLine[]): void {
    this.lines.set(lines);
    if (!this.storageKey) return;
    try {
      sessionStorage.setItem(this.storageKey, JSON.stringify(lines));
    } catch {
      /* private mode: the cart still works in memory */
    }
  }
}
