import {
  billTotal,
  canCancel,
  canCustomerCancel,
  isClosed,
  isToday,
  nextStatus,
  statusLabel,
  timeAgo
} from './order-status';

describe('order status helpers', () => {
  it('walks forward one step at a time', () => {
    expect(nextStatus('New')).toBe('Preparing');
    expect(nextStatus('Preparing')).toBe('Ready');
    expect(nextStatus('Ready')).toBe('Served');
    expect(nextStatus('Served')).toBeNull();
    expect(nextStatus('Cancelled')).toBeNull();
  });

  it('knows which orders are closed and cancellable', () => {
    expect(isClosed('Served')).toBe(true);
    expect(isClosed('Cancelled')).toBe(true);
    expect(isClosed('Ready')).toBe(false);
    expect(canCancel('New')).toBe(true);
    expect(canCancel('Served')).toBe(false);
    expect(canCancel('Cancelled')).toBe(false);
  });

  it('has a friendly label for every status', () => {
    expect(statusLabel('Preparing')).toBe('Being prepared');
    expect(statusLabel('Cancelled')).toBe('Cancelled');
  });

  it('formats time ago', () => {
    const now = new Date('2026-12-05T10:00:00Z').getTime();
    expect(timeAgo('2026-12-05T09:59:50Z', now)).toBe('just now');
    expect(timeAgo('2026-12-05T09:55:00Z', now)).toBe('5 min ago');
    expect(timeAgo('2026-12-05T08:30:00Z', now)).toBe('1 h 30 min ago');
    expect(timeAgo('2026-12-05T10:05:00Z', now)).toBe('just now'); // clock skew never goes negative
  });

  it('detects "today" in local time', () => {
    const now = new Date(2026, 11, 5, 15, 0, 0);
    expect(isToday(new Date(2026, 11, 5, 1, 0, 0).toISOString(), now)).toBe(true);
    expect(isToday(new Date(2026, 11, 4, 23, 0, 0).toISOString(), now)).toBe(false);
  });

  it('lets the customer cancel only an order the kitchen has not started', () => {
    expect(canCustomerCancel('New')).toBe(true);
    expect(canCustomerCancel('Preparing')).toBe(false);
    expect(canCustomerCancel('Ready')).toBe(false);
    expect(canCustomerCancel('Served')).toBe(false);
    expect(canCustomerCancel('Cancelled')).toBe(false);
  });

  it('adds up the bill without cancelled orders', () => {
    expect(billTotal([])).toBe(0);
    expect(
      billTotal([
        { status: 'New', total: 100, paidAt: null },
        { status: 'Served', total: 50.5, paidAt: null },
        { status: 'Cancelled', total: 999, paidAt: null },
        { status: 'Served', total: 300, paidAt: '2026-12-05T12:00:00Z' }
      ])
    ).toBe(150.5);
  });
});
