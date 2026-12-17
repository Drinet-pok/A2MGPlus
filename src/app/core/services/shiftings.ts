import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Shifting } from '../../shared/components/models/shiftings.model';

@Injectable({
  providedIn: 'root',
})
export class ShiftingsService {
  private http = inject(HttpClient);

  /** Todos los shiftings registrados, tal como los entrega la API. */
  obtenerShiftings(): Observable<Shifting[]> {
    return this.http.get<Shifting[]>(environment.shiftings);
  }
}
