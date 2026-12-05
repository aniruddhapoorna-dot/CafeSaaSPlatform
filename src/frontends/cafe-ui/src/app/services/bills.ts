import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { TableBill } from './models';

@Injectable({ providedIn: 'root' })
export class BillsService {
  private readonly http = inject(HttpClient);

  /** Every table with unpaid orders, and what each owes. */
  list(): Observable<TableBill[]> {
    return this.http.get<TableBill[]>('/api/bills');
  }

  /** The customer paid at the counter: settle all of this table's unpaid orders. */
  pay(tableNumber: number): Observable<{ tableNumber: number; orders: number; total: number }> {
    return this.http.post<{ tableNumber: number; orders: number; total: number }>(
      `/api/bills/${tableNumber}/pay`,
      {}
    );
  }
}
