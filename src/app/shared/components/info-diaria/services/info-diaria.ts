import { Injectable } from '@angular/core';
import { delay, of } from 'rxjs';

import { PRECIPITACIONES_MOCK } from '../../../../core/services/mocks/precipitaciones.mock';
import { TRABAJOS_DIAS_MOCK } from '../../../../core/services/mocks/trabajos-dia.mock';
import { VIENTO_MOCK } from '../../../../core/services/mocks/viento.mock';

@Injectable({
  providedIn: 'root',
})
export class InfoDiariaService {
  obtenerPrecipitaciones() {
    return of(PRECIPITACIONES_MOCK).pipe(delay(300));
  }

  obtenerTrabajosDias() {
    return of(TRABAJOS_DIAS_MOCK).pipe(delay(300));
  }

  obtenerViento() {
    return of(VIENTO_MOCK).pipe(delay(300));
  }
}
