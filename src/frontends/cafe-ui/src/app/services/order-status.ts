import { Order, OrderStatus } from './models';

/** The happy path, in order. Cancelled sits outside it. */
export const STATUS_STEPS: OrderStatus[] = ['New', 'Preparing', 'Ready', 'Served'];

export function statusLabel(status: OrderStatus): string {
  switch (status) {
    case 'New':
      return 'Order received';
    case 'Preparing':
      return 'Being prepared';
    case 'Ready':
      return 'Ready';
    case 'Served':
      return 'Served';
    case 'Cancelled':
      return 'Cancelled';
  }
}

export function isClosed(status: OrderStatus): boolean {
  return status === 'Served' || status === 'Cancelled';
}

/** The single forward step the backend allows, or null when there is none. */
export function nextStatus(status: OrderStatus): OrderStatus | null {
  const index = STATUS_STEPS.indexOf(status);
  if (index < 0 || index >= STATUS_STEPS.length - 1) {
    return null;
  }
  return STATUS_STEPS[index + 1];
}

export function canCancel(status: OrderStatus): boolean {
  return status === 'New' || status === 'Preparing' || status === 'Ready';
}

export function timeAgo(iso: string, now: number = Date.now()): string {
  const seconds = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ${minutes % 60} min ago`;
  return new Date(iso).toLocaleString();
}

/** True when the ISO timestamp falls on the same local calendar day as `now`. */
export function isToday(iso: string, now: Date = new Date()): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

/** The customer may cancel only before the kitchen starts (status "Order received"). */
export function canCustomerCancel(status: OrderStatus): boolean {
  return status === 'New';
}

/** What the customer owes so far: every order that is neither cancelled nor already paid at the counter. */
export function billTotal(orders: Pick<Order, 'status' | 'total' | 'paidAt'>[]): number {
  return orders.filter((o) => o.status !== 'Cancelled' && !o.paidAt).reduce((sum, o) => sum + o.total, 0);
}
