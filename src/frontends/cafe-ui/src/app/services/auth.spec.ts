import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('starts logged out', () => {
    expect(service.isAuthenticated()).toBe(false);
  });

  it('posts to the relative login URL and stores token, tenant and last tenant', () => {
    service.login({ username: 'admin', password: 'x', tenantId: 'mysuru-coffee-bar' }).subscribe();
    const req = httpMock.expectOne('/api/auth/login');
    expect(req.request.method).toBe('POST');
    req.flush({ token: 'jwt-token', username: 'admin', tenantId: 'mysuru-coffee-bar', role: 'Admin' });

    expect(service.isAuthenticated()).toBe(true);
    expect(service.tenantId()).toBe('mysuru-coffee-bar');
    expect(localStorage.getItem('admin_token')).toBe('jwt-token');
    expect(localStorage.getItem('tenantId')).toBe('mysuru-coffee-bar');
    expect(localStorage.getItem('lastTenant')).toBe('mysuru-coffee-bar');
  });

  it('logout clears the session but remembers the last cafe for the login form', () => {
    service.login({ username: 'admin', password: 'x' }).subscribe();
    httpMock
      .expectOne('/api/auth/login')
      .flush({ token: 't', username: 'admin', tenantId: 'mysuru-coffee-bar', role: 'Admin' });

    service.logout();

    expect(service.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('admin_token')).toBeNull();
    expect(localStorage.getItem('tenantId')).toBeNull();
    expect(localStorage.getItem('lastTenant')).toBe('mysuru-coffee-bar');
  });

  it('sends both passwords when changing the password', () => {
    service.changePassword('old-pass', 'new-password').subscribe();
    const req = httpMock.expectOne('/api/auth/change-password');
    expect(req.request.body).toEqual({ currentPassword: 'old-pass', newPassword: 'new-password' });
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
