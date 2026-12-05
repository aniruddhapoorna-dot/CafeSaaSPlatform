import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter, convertToParamMap } from '@angular/router';
import { AdminLogin } from './admin-login/admin-login';
import { CustomerMenu } from './customer-menu/customer-menu';
import { ScanInfo } from './scan-info/scan-info';

function setup(component: unknown, params: Record<string, string> = {}) {
  localStorage.clear();
  sessionStorage.clear();
  TestBed.configureTestingModule({
    imports: [component as never],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(params) } } }
    ]
  });
}

describe('ScanInfo page', () => {
  it('tells the visitor to scan the QR code', () => {
    setup(ScanInfo);
    const fixture = TestBed.createComponent(ScanInfo);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Scan the QR code on your table');
  });
});

describe('AdminLogin page', () => {
  it('prefills the last cafe and disables sign-in until filled', () => {
    setup(AdminLogin);
    localStorage.setItem('lastTenant', 'mysuru-coffee-bar');
    const fixture = TestBed.createComponent(AdminLogin);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect((el.querySelector('#tenant') as HTMLInputElement).value).toBe('mysuru-coffee-bar');
    expect((el.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('CustomerMenu page', () => {
  const menu = [
    { id: 1, name: 'Chai', description: 'Hot', category: 'Drinks', price: 40, isAvailable: true },
    { id: 2, name: 'Brownie', description: '', category: 'Dessert', price: 110, isAvailable: true }
  ];

  it('loads the cafe and menu, and adds to the cart', () => {
    setup(CustomerMenu, { tenantId: 'Mysuru-Coffee-Bar', tableId: '3' });
    const fixture = TestBed.createComponent(CustomerMenu);
    const http = TestBed.inject(HttpTestingController);

    http.expectOne('/api/tenant').flush({ id: 'mysuru-coffee-bar', name: 'Mysuru Coffee Bar' });
    http.expectOne('/api/menu').flush(menu);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(sessionStorage.getItem('tenantId')).toBe('mysuru-coffee-bar');
    expect(el.textContent).toContain('Mysuru Coffee Bar');
    expect(el.textContent).toContain('Table 3');
    expect(el.textContent).toContain('Chai');
    expect(el.textContent).toContain('Brownie');

    (el.querySelector('button[aria-label="Add Chai"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.textContent).toContain('View cart');
    expect(el.textContent).toContain('₹40');
    http.verify();
  });

  it('shows a friendly message for an unknown cafe', () => {
    setup(CustomerMenu, { tenantId: 'nope', tableId: '1' });
    const fixture = TestBed.createComponent(CustomerMenu);
    const http = TestBed.inject(HttpTestingController);

    http.expectOne('/api/tenant').flush({ message: 'x' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain("couldn't find this cafe");
  });

  it('rejects a QR code with a bad table number without calling the API', () => {
    setup(CustomerMenu, { tenantId: 'mysuru-coffee-bar', tableId: 'abc' });
    const fixture = TestBed.createComponent(CustomerMenu);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('QR code looks wrong');
    http.expectNone('/api/tenant');
  });
});
