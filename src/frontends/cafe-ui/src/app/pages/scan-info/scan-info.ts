import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-scan-info',
  imports: [RouterLink],
  template: `
    <main class="page center stack" style="padding-top: 18vh">
      <div style="font-size: 3.5rem" aria-hidden="true">☕</div>
      <h1>Scan the QR code on your table</h1>
      <p class="muted">
        Point your phone camera at the QR code on your table to see the menu and place your order.
      </p>
      <p class="small muted"><a routerLink="/admin/login">Staff login</a></p>
    </main>
  `
})
export class ScanInfo {}
