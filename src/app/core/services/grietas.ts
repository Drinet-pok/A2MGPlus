import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { GrietasCriticas, GrietasPorMesa } from '../../shared/components/models/grietas-criticas.model';

@Injectable({
  providedIn: 'root',
})
export class GrietasService {
  private http = inject(HttpClient);

  private readonly urlGrietasCriticas = 'https://a2mgdemo.emt.cl/api/esparcidor/verdaderas/grietas/mesa';

  obtenerGrietasCriticas(): Observable<GrietasPorMesa> {
    return this.http.get<GrietasPorMesa>(this.urlGrietasCriticas);
  }

}
