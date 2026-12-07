import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { FeaturePosicionMesas,PosicionMesas } from '../../features/variables-operativas/ultima-depositacion/models/posicion-mesas.model';

@Injectable({
  providedIn: 'root',
})
export class PosicionMesasService {
  private http = inject(HttpClient);
  private readonly url = 'https://a2mgdemo.emt.cl/api/esparcidor/mesas';

  /** FeatureCollection completa: es lo que se le pasa directo a L.geoJSON() */
  obtenerPosicionMesas(): Observable<PosicionMesas> {
    return this.http.get<PosicionMesas>(this.url);
  }

  /** Solo el arreglo de features, por si lo necesitas sin el contenedor */
  obtenerFeaturesMesas(): Observable<FeaturePosicionMesas[]> {
    return this.obtenerPosicionMesas().pipe(map(resp => resp.features));
  }
}
