import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { InrPipe } from '../../pipes/inr.pipe';
import { MenuService } from '../../services/menu';
import { MenuItem, MenuItemRequest } from '../../services/models';

interface Draft {
  id: number | null;
  name: string;
  description: string;
  category: string;
  price: string;
  isAvailable: boolean;
  /** True while the owner is typing a brand-new category instead of picking an existing one. */
  addingCategory: boolean;
}

const NEW_CATEGORY = '__new__';

const emptyDraft = (): Draft => ({
  id: null,
  name: '',
  description: '',
  category: '',
  price: '',
  isAvailable: true,
  addingCategory: false
});

@Component({
  selector: 'app-admin-menu',
  imports: [InrPipe],
  styles: [
    `
      .dish { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
      .dish-info { flex: 1; min-width: 180px; }
      .off { opacity: 0.6; }
      textarea.input { resize: vertical; min-height: 84px; font: inherit; }
      .link { background: none; border: 0; padding: 0; color: var(--primary, #2563eb); cursor: pointer; font: inherit; text-decoration: underline; }
      .grid { display: grid; gap: 12px; grid-template-columns: 1fr; }
      @media (min-width: 600px) { .grid { grid-template-columns: 1fr 1fr; } .full { grid-column: 1 / -1; } }
    `
  ],
  template: `
    <main class="page-wide stack" style="max-width: 800px">
      <div class="row-wrap">
        <h1>Menu</h1>
        <span class="spacer"></span>
        @if (!draft()) {
          <button class="btn btn-primary" type="button" (click)="startAdd()">+ Add dish</button>
        }
      </div>

      @if (error()) {
        <div class="alert alert-error" role="alert">{{ error() }}</div>
      }

      @if (draft(); as d) {
        <form class="card stack" (submit)="save($event)">
          <h2>{{ d.id === null ? 'New dish' : 'Edit dish' }}</h2>
          <div class="grid">
            <div class="field">
              <label for="name">Name</label>
              <input id="name" class="input" maxlength="100" required [value]="d.name" (input)="patch('name', $event)" />
            </div>
            <div class="field">
              <label for="category">Category</label>
              @if (categories().length > 0 && !d.addingCategory) {
                <select id="category" class="input" required [value]="d.category" (change)="pickCategory($event)">
                  <option value="" disabled [selected]="!d.category">Choose a category…</option>
                  @for (c of categories(); track c) {
                    <option [value]="c" [selected]="c === d.category">{{ c }}</option>
                  }
                  <option [value]="newCategoryValue">+ New category…</option>
                </select>
              } @else {
                <input id="category" class="input" maxlength="50" required placeholder="New category, e.g. Desserts" [value]="d.category" (input)="patch('category', $event)" />
                @if (categories().length > 0) {
                  <button class="link small" type="button" (click)="useExistingCategory()">Pick an existing category instead</button>
                }
              }
            </div>
            <div class="field">
              <label for="price">Price (₹)</label>
              <input id="price" class="input" type="number" inputmode="decimal" min="0.01" step="0.01" required [value]="d.price" (input)="patch('price', $event)" />
            </div>
            <label class="checkbox" style="align-self: end">
              <input type="checkbox" [checked]="d.isAvailable" (change)="patchAvailable($event)" />
              Available to order
            </label>
            <div class="field full">
              <label for="description">Description <span class="muted small">(optional, shown to customers under the name)</span></label>
              <textarea id="description" class="input" rows="3" maxlength="500" placeholder="e.g. Grilled vegetables with cheese. Served with fries." [value]="d.description" (input)="patch('description', $event)"></textarea>
              <span class="muted small">{{ d.description.length }}/500</span>
            </div>
          </div>
          @if (formError()) {
            <div class="alert alert-error" role="alert">{{ formError() }}</div>
          }
          <div class="row">
            <button class="btn btn-primary" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save' }}</button>
            <button class="btn" type="button" (click)="draft.set(null)">Cancel</button>
          </div>
        </form>
      }

      @if (loading()) {
        <div class="spinner" aria-label="Loading"></div>
      } @else if (items().length === 0) {
        <p class="empty">No dishes yet. Add your first one.</p>
      }

      @for (group of groups(); track group.category) {
        <section class="stack">
          <h2>{{ group.category }}</h2>
          @for (item of group.items; track item.id) {
            <article class="card dish" [class.off]="!item.isAvailable">
              <div class="dish-info">
                <div class="bold">{{ item.name }} <span class="muted">· {{ item.price | inr }}</span></div>
                @if (item.description) {
                  <div class="muted small">{{ item.description }}</div>
                }
              </div>
              <label class="checkbox">
                <input type="checkbox" [checked]="item.isAvailable" [disabled]="busy() === item.id" (change)="toggle(item, $event)" />
                Available
              </label>
              <button class="btn btn-small" type="button" (click)="startEdit(item)">Edit</button>
              <button class="btn btn-danger btn-small" type="button" [disabled]="busy() === item.id" (click)="remove(item)">Delete</button>
            </article>
          }
        </section>
      }
    </main>
  `
})
export class AdminMenu {
  private readonly menu = inject(MenuService);

  readonly items = signal<MenuItem[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly draft = signal<Draft | null>(null);
  readonly formError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly busy = signal<number | null>(null);

  readonly newCategoryValue = NEW_CATEGORY;

  readonly categories = computed(() => [...new Set(this.items().map((i) => i.category))].sort());
  readonly groups = computed(() =>
    this.categories().map((category) => ({
      category,
      items: this.items()
        .filter((i) => i.category === category)
        .sort((a, b) => a.name.localeCompare(b.name))
    }))
  );

  constructor() {
    this.load();
  }

  load(): void {
    this.menu.getAll().subscribe({
      next: (items) => {
        this.items.set(items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set("Can't load the menu. Please refresh.");
      }
    });
  }

  startAdd(): void {
    this.formError.set(null);
    // With no categories yet, go straight to typing the first one.
    this.draft.set({ ...emptyDraft(), addingCategory: this.categories().length === 0 });
  }

  pickCategory(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.draft.update((d) => {
      if (!d) return d;
      return value === NEW_CATEGORY
        ? { ...d, category: '', addingCategory: true }
        : { ...d, category: value, addingCategory: false };
    });
  }

  useExistingCategory(): void {
    this.draft.update((d) => (d ? { ...d, category: '', addingCategory: false } : d));
  }

  startEdit(item: MenuItem): void {
    this.formError.set(null);
    this.draft.set({
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      price: String(item.price),
      isAvailable: item.isAvailable,
      addingCategory: false
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  patch(field: 'name' | 'description' | 'category' | 'price', event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.draft.update((d) => (d ? { ...d, [field]: value } : d));
  }

  patchAvailable(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.draft.update((d) => (d ? { ...d, isAvailable: checked } : d));
  }

  save(event: Event): void {
    event.preventDefault();
    const d = this.draft();
    if (!d || this.saving()) return;

    const price = Number(d.price);
    if (!d.name.trim() || !d.category.trim() || !(price > 0)) {
      this.formError.set('Name, category and a price above 0 are required.');
      return;
    }

    // "snacks" and "Snacks" are the same category: reuse the existing spelling.
    const typed = d.category.trim();
    const category = this.categories().find((c) => c.toLowerCase() === typed.toLowerCase()) ?? typed;

    const request: MenuItemRequest = {
      name: d.name.trim(),
      description: d.description.trim() || undefined,
      category,
      price,
      isAvailable: d.isAvailable
    };

    this.saving.set(true);
    this.formError.set(null);
    const call = d.id === null ? this.menu.create(request) : this.menu.update(d.id, request);
    call.subscribe({
      next: (saved) => {
        this.items.update((list) =>
          d.id === null ? [...list, saved] : list.map((i) => (i.id === saved.id ? saved : i))
        );
        this.saving.set(false);
        this.draft.set(null);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.formError.set(this.messageOf(err, 'Could not save the dish.'));
      }
    });
  }

  toggle(item: MenuItem, event: Event): void {
    const isAvailable = (event.target as HTMLInputElement).checked;
    this.busy.set(item.id);
    this.menu
      .update(item.id, {
        name: item.name,
        description: item.description || undefined,
        category: item.category,
        price: item.price,
        isAvailable
      })
      .subscribe({
        next: (saved) => {
          this.items.update((list) => list.map((i) => (i.id === saved.id ? saved : i)));
          this.busy.set(null);
        },
        error: (err: unknown) => {
          // Put the checkbox back to what the server still has.
          (event.target as HTMLInputElement).checked = item.isAvailable;
          this.busy.set(null);
          this.error.set(this.messageOf(err, 'Could not update availability.'));
        }
      });
  }

  remove(item: MenuItem): void {
    if (!confirm(`Delete "${item.name}"? Past orders keep their own copy of the name and price.`)) {
      return;
    }
    this.busy.set(item.id);
    this.menu.remove(item.id).subscribe({
      next: () => {
        this.items.update((list) => list.filter((i) => i.id !== item.id));
        this.busy.set(null);
      },
      error: (err: unknown) => {
        this.busy.set(null);
        this.error.set(this.messageOf(err, 'Could not delete the dish.'));
      }
    });
  }

  private messageOf(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { message?: string; errors?: Record<string, string[]> } | null;
      if (body?.message) return body.message;
      if (body?.errors) return Object.values(body.errors).flat().join(' ');
    }
    return fallback;
  }
}
