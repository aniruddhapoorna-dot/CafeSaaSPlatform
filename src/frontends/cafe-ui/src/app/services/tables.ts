import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { CafeTable } from './models';

@Injectable({ providedIn: 'root' })
export class TablesService {
  private readonly http = inject(HttpClient);

  list(): Observable<CafeTable[]> {
    return this.http.get<CafeTable[]>('/api/tables');
  }

  add(number: number): Observable<CafeTable> {
    return this.http.post<CafeTable>('/api/tables', { number });
  }

  remove(number: number): Observable<void> {
    return this.http.delete<void>(`/api/tables/${number}`);
  }
}
