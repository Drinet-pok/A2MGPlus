import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import { InfoOrtofoto } from '../../shared/components/models/info-ortofotos.model';

/** Listado de ortofotos disponibles. La API no requiere autenticación. */
@Injectable({
  providedIn: 'root',
})
export class InfoOrtofotosService {
  private http = inject(HttpClient);

  /** Se pide una sola vez por sesión y se comparte entre las vistas que lo usen. */
  private readonly infoOrtofotos$ = this.http
    .get<InfoOrtofoto[]>(environment.infoOrtofotos)
    .pipe(shareReplay({ bufferSize: 1, refCount: false }));

  obtenerInfoOrtofotos(): Observable<InfoOrtofoto[]> {
    return this.infoOrtofotos$;
  }

  /** Plantilla de tiles de una ortofoto, según su gid. */
  urlTiles(gid: number): string {
    return `${environment.ortofotos}/${gid}/tiles/{z}/{x}/{y}.png`;
  }
}
