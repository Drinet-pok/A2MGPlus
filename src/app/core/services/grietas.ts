import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { GrietasCriticas, GrietasPorMesa } from '../../shared/components/models/grietas-criticas.model';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class GrietasService {
  private http = inject(HttpClient);

  private readonly urlGrietasCriticas = environment.grietasCriticas;

  obtenerGrietasCriticas(): Observable<GrietasPorMesa> {
    return this.http.get<GrietasPorMesa>(this.urlGrietasCriticas);
  }

}
