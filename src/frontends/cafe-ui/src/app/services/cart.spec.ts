import { TestBed } from '@angular/core/testing';
import { CartService } from './cart';

const chai = { id: 1, name: 'Chai', price: 40 };
const coffee = { id: 2, name: 'Coffee', price: 60.5 };

describe('CartService', () => {
  let cart: CartService;

  beforeEach(() => {
    sessionStorage.clear();
    cart = TestBed.inject(CartService);
    cart.init('mysuru-coffee-bar', 3);
  });

  it('adds items, counts them and totals the price', () => {
    cart.add(chai);
    cart.add(chai);
    cart.add(coffee);
    expect(cart.count()).toBe(3);
    expect(cart.total()).toBeCloseTo(140.5);
    expect(cart.quantityOf(1)).toBe(2);
  });

  it('removes one at a time and drops the line at zero', () => {
    cart.add(chai);
    cart.add(chai);
    cart.remove(1);
    expect(cart.quantityOf(1)).toBe(1);
    cart.remove(1);
    expect(cart.lines()).toEqual([]);
    cart.remove(1); // removing something that is not there is harmless
    expect(cart.count()).toBe(0);
  });

  it('caps one dish at 20 (the server limit)', () => {
    for (let i = 0; i < 30; i++) cart.add(chai);
    expect(cart.quantityOf(1)).toBe(20);
  });

  it('persists per cafe and table in sessionStorage', () => {
    cart.add(chai);
    cart.init('mysuru-coffee-bar', 4);
    expect(cart.count()).toBe(0);
    cart.init('MYSURU-coffee-bar', 3);
    expect(cart.quantityOf(1)).toBe(1);
  });

  it('ignores corrupt stored data', () => {
    sessionStorage.setItem('cart:mysuru-coffee-bar:9', '{not json');
    cart.init('mysuru-coffee-bar', 9);
    expect(cart.lines()).toEqual([]);
  });

  it('reconcile drops dishes that left the menu and refreshes prices', () => {
    cart.add(chai);
    cart.add(coffee);
    cart.reconcile([{ id: 1, name: 'Masala Chai', description: '', category: 'x', price: 45, isAvailable: true }]);
    expect(cart.lines()).toEqual([
      { menuItemId: 1, name: 'Masala Chai', unitPrice: 45, quantity: 1 }
    ]);
  });

  it('clear empties the cart and storage', () => {
    cart.add(chai);
    cart.clear();
    expect(cart.count()).toBe(0);
    expect(sessionStorage.getItem('cart:mysuru-coffee-bar:3')).toBe('[]');
  });
});
