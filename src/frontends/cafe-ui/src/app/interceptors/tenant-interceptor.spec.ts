import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { tenantInterceptor } from './tenant-interceptor';

describe('tenantInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([tenantInterceptor])), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('sends the customer tenant from the QR route and no token', () => {
    sessionStorage.setItem('tenantId', 'blue-cafe');
    http.get('/api/menu').subscribe();
    const req = httpMock.expectOne('/api/menu');
    expect(req.request.headers.get('X-Tenant-ID')).toBe('blue-cafe');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush([]);
  });

  it('sends token and the admin tenant for a logged-in admin', () => {
    localStorage.setItem('admin_token', 'jwt');
    localStorage.setItem('tenantId', 'mysuru-coffee-bar');
    sessionStorage.setItem('tenantId', 'other');
    http.get('/api/orders').subscribe();
    const req = httpMock.expectOne('/api/orders');
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt');
    expect(req.request.headers.get('X-Tenant-ID')).toBe('mysuru-coffee-bar');
    req.flush([]);
  });

  it('adds no tenant header when none is known', () => {
    http.get('/api/tenant').subscribe();
    const req = httpMock.expectOne('/api/tenant');
    expect(req.request.headers.has('X-Tenant-ID')).toBe(false);
    req.flush({});
  });

  it('never touches requests to other origins', () => {
    localStorage.setItem('admin_token', 'jwt');
    http.get('https://example.com/data').subscribe();
    const req = httpMock.expectOne('https://example.com/data');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });
});
