import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BillsService } from './bills';

describe('BillsService', () => {
  let service: BillsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BillsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists the unpaid bills', () => {
    service.list().subscribe();
    const req = httpMock.expectOne('/api/bills');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('marks a table as paid', () => {
    service.pay(3).subscribe();
    const req = httpMock.expectOne('/api/bills/3/pay');
    expect(req.request.method).toBe('POST');
    req.flush({ tableNumber: 3, orders: 2, total: 330 });
  });
});
