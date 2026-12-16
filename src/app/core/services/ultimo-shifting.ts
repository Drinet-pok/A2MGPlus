import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { UltimoShifting } from '../../shared/components/models/ultimo-shifting.model';

@Injectable({
  providedIn: 'root',
})
export class UltimoShiftingService {
  private http = inject(HttpClient);

  /** Código (número) del shifting actual, p. ej. 17. */
  obtenerUltimoShifting(): Observable<number> {
    return this.http
      .get<UltimoShifting>(environment.ultimoShifting)
      .pipe(map(resp => resp.codigo));
  }
}
