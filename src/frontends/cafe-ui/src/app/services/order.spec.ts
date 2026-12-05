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

  it('remembers, recalls, finds and forgets the current order per cafe and table', () => {
    service.rememberOrder('Demo-Cafe', 3, 'abc');
    expect(service.recallOrder('demo-cafe', 3)).toBe('abc');
    expect(service.recallOrder('demo-cafe', 4)).toBeNull();
    expect(service.findContext('abc')).toEqual({ tenantId: 'demo-cafe', tableId: '3' });
    service.forgetOrder('demo-cafe', 3);
    expect(service.recallOrder('demo-cafe', 3)).toBeNull();
  });
});
