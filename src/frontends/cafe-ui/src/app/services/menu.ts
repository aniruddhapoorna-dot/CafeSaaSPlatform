import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { MenuItem, MenuItemRequest } from './models';

export type { MenuItem } from './models';

@Injectable({ providedIn: 'root' })
export class MenuService {
  private readonly http = inject(HttpClient);

  /** Customer menu: available items only. */
  getMenuItems(): Observable<MenuItem[]> {
    return this.http.get<MenuItem[]>('/api/menu');
  }

  /** Admin: everything, including items marked unavailable. */
  getAll(): Observable<MenuItem[]> {
    return this.http.get<MenuItem[]>('/api/menu/all');
  }

  create(item: MenuItemRequest): Observable<MenuItem> {
    return this.http.post<MenuItem>('/api/menu', item);
  }

  update(id: number, item: MenuItemRequest): Observable<MenuItem> {
    return this.http.put<MenuItem>(`/api/menu/${id}`, item);
  }

  remove(id: number): Observable<void> {
    return this.http.delete<void>(`/api/menu/${id}`);
  }
}
