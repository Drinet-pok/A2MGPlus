import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { delay, map, of } from 'rxjs';
import { FeatureRegistroDepositacionesMesa, RegistroDepositacion, RegistroDepositacionesMesa, } from '../../../../../shared/components/models/registro-depositacion.model';
import { RegistroMesa } from '../../../../../shared/components/models/registro-depositacion-ui.model';
import { GRIETAS_MOCK } from '../../../../../core/services/mocks/grietas.mock';
import { environment } from '../../../../../../environments/environment';

const MESAS_POR_LUGAR = 330;
const COMPORTAMIENTOS = ['EA', 'EM', 'EB', 'EM-EA'] as const;
type Comportamiento = typeof COMPORTAMIENTOS[number];

const num = (v: unknown): number => Number(v ?? 0) || 0;

const redondear = (v: number, decimales: number): number => {
  const f = 10 ** decimales;
  return Math.round(v * f) / f;
};

const esComportamiento = (v: string): v is Comportamiento =>
  (COMPORTAMIENTOS as readonly string[]).includes(v);

@Injectable({ providedIn: 'root' })
export class UltimaDepositacionService {
  private http = inject(HttpClient);

  obtenerRegistros() {
    return this.http
      .get<RegistroDepositacionesMesa>(environment.registroDepositacionMesa)
      .pipe(map(fc => fc.features.map(f => this.mapear(f))));
  }

  obtenerGrietas() {
    return of(GRIETAS_MOCK).pipe(delay(300));
  }

  obtenerDepositacionesGenerales() {
    return this.http.get<RegistroDepositacion[]>(environment.registroDepositaciones);
  }

  private mapear(f: FeatureRegistroDepositacionesMesa): RegistroMesa {
    const p = f.properties;

    return {
      id: p.depositacion_id,
      fecha: (p.fecha ?? '').slice(0, 10),
      modulo: num(p.modulo),
      ugm: {
        valor10: redondear(num(p.ugm_10), 2),
        valor20: redondear(num(p.ugm_20), 2),
        valor21: redondear(num(p.ugm_21), 2),
        valor24: redondear(num(p.ugm_24), 2),
        valor30: redondear(num(p.ugm_30), 2),
        valor40: redondear(num(p.ugm_40), 2),
      },
      ugmDesconocido: redondear(num(p.ugm_desconocido), 2),
      composicion: {
        ovn: redondear(num(p.ovn), 2),
        sulf: redondear(num(p.sulf), 2),
      },
      granulometria200: p.granulometria_tipo === '200' ? num(p.granulometria_valor) : 0,
      estrategiaRiego: p.estrategia_riesgo,
      tiempoDrenajeDias: redondear(num(p.tiempo_drenaje), 1),
      mesa: this.resolverMesa(num(p.mesa_id), p.rango_depositacion),
      lugar: p.lugar ?? '',
      comportamiento: esComportamiento(p.comportamiento) ? p.comportamiento : null,
      ciclo: p.ciclo,
    };
  }

  /** Provisorio: mesa_id parece continuo (1-660). Reemplazar cuando el backend entregue la mesa exacta. */
  private resolverMesa(mesaId: number, rango: string): number {
    const mesa = mesaId > MESAS_POR_LUGAR ? mesaId - MESAS_POR_LUGAR : mesaId;

    const [a, b] = (rango ?? '').split('-').map(Number);
    const min = Math.min(a, b);
    const max = Math.max(a, b);

    /*if (!(mesa >= min && mesa <= max)) {
      console.warn(`mesa_id ${mesaId} → ${mesa} fuera del rango "${rango}"`);
    }*/
    return mesa;
  }
}