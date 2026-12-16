import { Component, computed, inject, signal } from '@angular/core';
import { SismosService } from '../../../core/services/sismos';
import { InfoDiariaService } from './services/info-diaria';
import { PrecipitacionesModel } from '../../../core/services/mocks/precipitaciones.mock';
import { TrabajosDiasModel } from '../../../core/services/mocks/trabajos-dia.mock';
import { VientoModel } from '../../../core/services/mocks/viento.mock';


@Component({
  selector: 'app-info-diaria',
  imports: [],
  templateUrl: './info-diaria.html',
  styleUrl: './info-diaria.scss',
})
export class InfoDiaria {
  private service = inject(InfoDiariaService);
  private sismos = inject(SismosService);

  precipitaciones = signal<PrecipitacionesModel[]>([]);
  viento = signal<VientoModel[]>([]);
  trabajosDias = signal<TrabajosDiasModel[]>([]);
  sismosDia = signal<number | null>(null);

  precipitacionActual = computed(() => {
    const lista = this.precipitaciones();
    if (lista.length === 0) return null;

    return lista.reduce((ultima, actual) =>
      new Date(actual.fecha).getTime() > new Date(ultima.fecha).getTime() ? actual : ultima
    ).precipitacion;
  });

  vientoActual = computed(() => {
    const lista = this.viento();
    if (lista.length === 0) return null;

    return lista.reduce((ultima, actual) =>
      new Date(actual.fecha).getTime() > new Date(ultima.fecha).getTime() ? actual : ultima
    ).velocidad;
  });

  trabajosDiasActual = computed(() => {
    const lista = this.trabajosDias();
    if (lista.length === 0) return null;

    return lista.reduce((ultima, actual) =>
      new Date(actual.fecha).getTime() > new Date(ultima.fecha).getTime() ? actual : ultima
    ).trabajo;
  });

  ngOnInit() {
    this.sismos.contarUltimas24h().subscribe(n => this.sismosDia.set(n));
    this.service.obtenerPrecipitaciones().subscribe(d => this.precipitaciones.set(d));
    this.service.obtenerViento().subscribe(d => this.viento.set(d));
    this.service.obtenerTrabajosDias().subscribe(d => this.trabajosDias.set(d));
  }
}
