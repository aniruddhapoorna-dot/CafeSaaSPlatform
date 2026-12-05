import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OrderService } from './order';

describe('OrderService', () => {
  let service: OrderService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(OrderService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('creates an order', () => {
    const body = { tableNumber: 2, items: [{ menuItemId: 1, quantity: 2 }] };
    service.create(body).subscribe();
    const req = httpMock.expectOne('/api/orders');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush({});
  });

  it('cancels an order by its public id', () => {
    service.cancel('abc-123').subscribe();
    const req = httpMock.expectOne('/api/orders/abc-123/cancel');
    expect(req.request.method).toBe('POST');
    req.flush({});
  });

  it('lists orders with the includeClosed flag', () => {
    service.list(true).subscribe();
    const req = httpMock.expectOne((r) => r.url === '/api/orders');
    expect(req.request.params.get('includeClosed')).toBe('true');
    req.flush([]);
  });

  it('patches the status', () => {
    service.updateStatus(7, 'Ready').subscribe();
    const req = httpMock.expectOne('/api/orders/7/status');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ status: 'Ready' });
    req.flush({});
  });

  it('tracks several orders from the same table separately, newest first', () => {
    service.rememberOrder('Mysuru-Coffee-Bar', 3, 'first');
    service.rememberOrder('mysuru-coffee-bar', 3, 'second');
    service.rememberOrder('mysuru-coffee-bar', 4, 'other-table');

    expect(service.recallOrders('mysuru-coffee-bar', 3)).toEqual(['second', 'first']);
    expect(service.recallOrders('mysuru-coffee-bar', 4)).toEqual(['other-table']);
    expect(service.recallOrders('mysuru-coffee-bar', 5)).toEqual([]);
    expect(service.findContext('first')).toEqual({ tenantId: 'mysuru-coffee-bar', tableId: '3' });
    expect(service.findContext('other-table')).toEqual({ tenantId: 'mysuru-coffee-bar', tableId: '4' });
  });

  it('forgets one order without losing the others', () => {
    service.rememberOrder('mysuru-coffee-bar', 3, 'a');
    service.rememberOrder('mysuru-coffee-bar', 3, 'b');
    service.forgetOrder('mysuru-coffee-bar', 3, 'a');
    expect(service.recallOrders('mysuru-coffee-bar', 3)).toEqual(['b']);
    service.forgetOrder('mysuru-coffee-bar', 3, 'b');
    expect(service.recallOrders('mysuru-coffee-bar', 3)).toEqual([]);
  });

  it('does not store the same order twice', () => {
    service.rememberOrder('mysuru-coffee-bar', 3, 'a');
    service.rememberOrder('mysuru-coffee-bar', 3, 'a');
    expect(service.recallOrders('mysuru-coffee-bar', 3)).toEqual(['a']);
  });

  it('carries over the single order id saved by the older version', () => {
    localStorage.setItem('lastOrder:mysuru-coffee-bar:3', 'old');
    service.rememberOrder('mysuru-coffee-bar', 3, 'new');
    expect(service.recallOrders('mysuru-coffee-bar', 3)).toEqual(['new', 'old']);
    expect(localStorage.getItem('lastOrder:mysuru-coffee-bar:3')).toBeNull();
  });
});
