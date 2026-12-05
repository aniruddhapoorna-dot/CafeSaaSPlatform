import { Routes } from '@angular/router';
import { authGuard } from './guards/auth-guard';

export const routes: Routes = [
  {
    path: 'cafe/:tenantId/table/:tableId',
    loadComponent: () => import('./pages/customer-menu/customer-menu').then((m) => m.CustomerMenu)
  },
  {
    path: 'order/:publicId',
    loadComponent: () => import('./pages/order-status/order-status').then((m) => m.OrderStatusPage)
  },
  {
    path: 'admin/login',
    loadComponent: () => import('./pages/admin-login/admin-login').then((m) => m.AdminLogin)
  },
  {
    path: 'admin',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/admin-shell/admin-shell').then((m) => m.AdminShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'orders' },
      {
        path: 'orders',
        loadComponent: () =>
          import('./pages/admin-orders/admin-orders').then((m) => m.AdminOrders)
      },
      {
        path: 'bills',
        loadComponent: () => import('./pages/admin-bills/admin-bills').then((m) => m.AdminBills)
      },
      {
        path: 'menu',
        loadComponent: () => import('./pages/admin-menu/admin-menu').then((m) => m.AdminMenu)
      },
      {
        path: 'tables',
        loadComponent: () =>
          import('./pages/admin-tables/admin-tables').then((m) => m.AdminTables)
      }
    ]
  },
  // Old bookmark from the first prototype.
  { path: 'admin/dashboard', redirectTo: 'admin/orders' },
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./pages/scan-info/scan-info').then((m) => m.ScanInfo)
  },
  {
    path: '**',
    loadComponent: () => import('./pages/scan-info/scan-info').then((m) => m.ScanInfo)
  }
];
