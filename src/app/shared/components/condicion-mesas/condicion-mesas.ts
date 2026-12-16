import { Component, computed, input, output, signal } from '@angular/core';
import { TipoDato } from '../utils/clase-color';
import { IconoEsparcidor } from '../iconos/icono-esparcidor';
import { IconoGrieta } from '../iconos/icono-grieta';

export type TipoFiltro = 'mes' | 'semana' | 'shifting';

export type TipoResumen = 'Valor más alto' | 'Promedio';

export interface FiltroDatos {
  periodo: TipoFiltro | null;
  desde: string;
  hasta: string;
  tipoDato: TipoDato;
  tipoResumen: TipoResumen;
}

export interface BloqueVisual {
  clase: string;
  /** Texto del valor para el tooltip (ej: "UGM24: 3.5%"). */
  titulo?: string;
}

const BLOQUES_POR_FILA = 33;
const MESAS_POR_BLOQUE = 10;

@Component({
  selector: 'app-condicion-mesas',
  imports: [IconoEsparcidor, IconoGrieta],
  templateUrl: './condicion-mesas.html',
  styleUrl: './condicion-mesas.scss',
})
export class CondicionMesas {

  readonly marcas: number[] = [
    0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100,
    110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 210, 220, 230, 240, 250, 260, 270, 280, 290, 300, 310, 320, 330
  ];

  mesas = input.required<BloqueVisual[]>();
  ultimo = computed(() => this.mesas().at(-1) ?? { clase: 'sin-datos' });
  mesasSinUltimo = computed(() => this.mesas().slice(0, -1));

  posicion = input<number | null>(null);

  seleccionada = input<number | null>(null);   // sección activa (1-67)
  seccionClick = output<number>();

  grietas = input<number[]>();

  /** Muestra un indicador de carga sobre la grilla. */
  cargando = input(false);

  /** Resumen legible del filtro aplicado (ej: "Última semana · Promedio"). */
  resumenFiltro = input<string>('');

  // Filtro

  mostrarFiltros = signal(false);

  aplicar = output<void>();
  cancelarPanel = output<void>();
  abrirPanel = output<void>();

  abrir() {
    this.abrirPanel.emit();
    this.mostrarFiltros.set(true);
  }

  filtrar() {
    this.aplicar.emit();
    this.mostrarFiltros.set(false);
  }

  cancelar() {
    this.cancelarPanel.emit();
    this.mostrarFiltros.set(false);
  }

  mitad = computed(() => Math.ceil(this.mesasSinUltimo().length / 2));
  primeraMitad = computed(() => this.mesasSinUltimo().slice(0, this.mitad()));
  segundaMitad = computed(() => this.mesasSinUltimo().slice(this.mitad()));

  /** Tooltip / etiqueta accesible de un bloque (número 1-based). */
  tituloBloque(numero: number, bloque: BloqueVisual): string {
    const valor = bloque.titulo ? ` · ${bloque.titulo}` : '';

    if (numero === BLOQUES_POR_FILA * 2 + 1) return `Mesa 331 (giro)${valor}`;

    const columna = (numero - 1) % BLOQUES_POR_FILA;
    const inicio = columna * MESAS_POR_BLOQUE + 1;
    return `Mesas ${inicio}–${inicio + MESAS_POR_BLOQUE - 1}${valor}`;
  }

  /** Enter o espacio sobre un bloque enfocado equivale a un clic. */
  teclaBloque(evento: KeyboardEvent, numero: number) {
    if (evento.key === 'Enter' || evento.key === ' ') {
      evento.preventDefault();
      this.seccionClick.emit(numero);
    }
  }
}
