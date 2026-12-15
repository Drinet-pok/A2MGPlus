import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class SismosService {
  private http = inject(HttpClient);

contarUltimas24h() {
  const desde = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  return this.http
    .get<{ metadata: { count: number } }>(environment.sismos, {
      params: {
        format: 'geojson',
        latitude: -22.573896,
        longitude: -69.863801,
        maxradiuskm: 500,
        starttime: desde,
      },
    })
    .pipe(map(r => r.metadata.count));
}
}
