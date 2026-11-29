import { Component, computed, input, model, signal } from '@angular/core';
import { InfoDiaria } from '../../shared/components/info-diaria/info-diaria';
import { Georreferencia } from '../../shared/components/georreferencia/georreferencia';
import { FiltroDatos, CondicionMesas, BloqueVisual } from '../../shared/components/condicion-mesas/condicion-mesas';
import { claseColor } from '../../shared/components/utils/clase-color';
import { ResumenGeneralModel } from './models/resumen-general.model';

//Cambias a datos de resumen general

interface BloqueRegistro {
  dias: number;
  ugm: number;
  ugmClave: number; // 24, 30, etc.
  granulometria: number;
}

//Cambias a datos de resumen general

const MESAS_POR_BLOQUE = 10;
const BLOQUES_POR_LUGAR = 330 / MESAS_POR_BLOQUE;
const TOTAL_BLOQUES = BLOQUES_POR_LUGAR * 2 + 1; // 45: el último es el bloque especial
const MESA_GIRO = 331;


@Component({
  selector: 'app-resumen-general',
  imports: [InfoDiaria, Georreferencia, CondicionMesas],
  templateUrl: './resumen-general.html',
  styleUrl: './resumen-general.scss',
})
export class ResumenGeneral {


  filtro = signal<FiltroDatos>({
    periodo: 'semana',
    desde: '',
    hasta: '',
    tipoDato: 'Ultima Depositación',
    tipoResumen: 'Valor prioritario'
  });

  borrador = signal<FiltroDatos>({ ...this.filtro() });

  mesaSeleccionada = signal<number | null>(null);

  registros = signal<ResumenGeneralModel[]>([]);
  cargando = signal(true);

  private readonly diasPorPeriodo = { semana: 7, mes: 30, shifting: 360 };

  calcularDias(fechaObjetivo: Date | string): number {
    const MS_POR_DIA = 1000 * 60 * 60 * 24;

    const hoy = new Date();
    const objetivo = typeof fechaObjetivo === 'string'
      ? new Date(
        Number(fechaObjetivo.slice(0, 4)),
        Number(fechaObjetivo.slice(5, 7)) - 1,
        Number(fechaObjetivo.slice(8, 10))
      )
      : new Date(fechaObjetivo);

    hoy.setHours(0, 0, 0, 0);
    objetivo.setHours(0, 0, 0, 0);

    const diferenciaMs = objetivo.getTime() - hoy.getTime();

    return Math.round(diferenciaMs / MS_POR_DIA);
  }

  registroConDias = computed(() =>
    this.registros()
      .filter(registro => registro.mesa <= MESA_GIRO)
      .map(registro => ({
        ...registro,
        dias: Math.abs(this.calcularDias(registro.fecha))
      }))
  );
  registrosFiltrados = computed(() => {
    const { periodo, desde, hasta } = this.filtro();
    const todos = this.registroConDias();

    todos.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

    // Período rápido: semana / mes / shifting
    if (periodo) {
      const maxDias = this.diasPorPeriodo[periodo];
      return todos.filter(r => r.dias <= maxDias);
    }

    // Rango de fechas: desde/hasta vacío = sin límite
    return todos.filter(r => {
      const fecha = String(r.fecha).slice(0, 10); // 'yyyy-MM-dd'
      return (!desde || fecha >= desde) && (!hasta || fecha <= hasta);
    });
  });

  registroPorBloques = computed(() => {
    const bloques: BloqueRegistro[] = Array.from({ length: TOTAL_BLOQUES }, () => ({
      dias: Infinity,
      ugm: -Infinity,
      ugmClave: 0,
      granulometria: -Infinity,
    }));

    for (const r of this.registrosFiltrados()) {
      const columna = Math.max(0, Math.ceil(r.mesa / MESAS_POR_BLOQUE) - 1);

      let fila: number;

      if (r.lugar === 'Cordillera') fila = 0;
      else if (r.lugar === 'Barranco') fila = 1;
      else continue;

      const i = fila * BLOQUES_POR_LUGAR + columna;

      if (r.dias < bloques[i].dias) bloques[i].dias = r.dias;
    }

    return bloques;
  });

  bloquesVisuales = computed<BloqueVisual[]>(() =>
    this.registroPorBloques().map(b => ({
      clase: claseColor(b, this.filtro().tipoDato),
    }))
  );

  copiarFiltro() {
    this.borrador.set(this.filtro());
  }

  cambiar(cambio: Partial<FiltroDatos>) {
    this.borrador.update(b => ({ ...b, ...cambio }));
  }


  aplicarFiltro() {
    this.filtro.set(this.borrador());
  }

  bloqueActual = input<number | null>(null);

  bloqueSeleccionado = model<number | null>(null);

  bloqueActivo = computed<number | null>(
    () => this.bloqueSeleccionado() ?? this.bloqueActual()
  );

  seleccionarBloque(numero: number) {
    this.bloqueSeleccionado.set(numero);
    this.mesaSeleccionada.set(null);
  }
}
