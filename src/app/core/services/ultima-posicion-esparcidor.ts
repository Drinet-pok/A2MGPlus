import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { FeaturePosicionEsparcidor, UltimaPosicionEsparcidor } from '../../shared/components/models/ultima-posicion-esparcidor.model';
import { FeatureUltimaPosicionMesa, UltimaPosicionMesa } from '../../shared/components/models/ultima-posicion-mesa.model';
import { environment } from '../../../environments/environment';


@Injectable({ providedIn: 'root' })
export class UltimaPosicionEsparcidorService {
  private http = inject(HttpClient);

  obtenerUltimaPosicion(): Observable<FeaturePosicionEsparcidor | null> {
    return this.http
      .get<UltimaPosicionEsparcidor>(environment.posicionEsparcidor)
      .pipe(map(resp => resp.features[0] ?? null));
  }
}
