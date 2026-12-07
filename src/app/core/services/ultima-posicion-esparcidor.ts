import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { FeaturePosicionEsparcidor, UltimaPosicionEsparcidor } from '../../features/variables-operativas/ultima-depositacion/models/ultima-posicion-esparcidor.model';
import { FeatureUltimaPosicionMesa, UltimaPosicionMesa } from '../../features/variables-operativas/ultima-depositacion/models/ultima-posicion-mesa.model';


@Injectable({ providedIn: 'root' })
export class UltimaPosicionEsparcidorService {
  private http = inject(HttpClient);

  obtenerUltimaPosicion(): Observable<FeaturePosicionEsparcidor | null> {
    return this.http
      .get<UltimaPosicionEsparcidor>('https://a2mgdemo.emt.cl/api/esparcidor/lastposicion/mesa')
      .pipe(map(resp => resp.features[0] ?? null));
  }
}
