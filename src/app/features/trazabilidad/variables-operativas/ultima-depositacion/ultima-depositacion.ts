import { Component, computed, inject, signal, OnInit, input, model, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { UltimaDepositacionService } from './services/ultima-depositacion';
import { UltimoShiftingService } from '../../../../core/services/ultimo-shifting';
import { RegistroMesa, RegistroConDias } from '../../../../shared/components/models/registro-depositacion-ui.model';
import { Grietas } from '../../../../shared/components/models/grietas.models';
import { CondicionMesas, FiltroDatos, BloqueVisual, TipoResumen } from '../../../../shared/components/condicion-mesas/condicion-mesas';
import { claseColor, textoValor, TipoDato } from '../../../../shared/components/utils/clase-color';
import { FeaturePosicionEsparcidor } from '../../../../shared/components/models/ultima-posicion-esparcidor.model';
import { IconoEsparcidor } from '../../../../shared/components/iconos/icono-esparcidor';
import { IconoGrieta } from '../../../../shared/components/iconos/icono-grieta';

interface ItemLeyenda {
  clase: string;
  texto: string;
}

/** Leyenda de colores de cada capa. */
const LEYENDAS: Record<TipoDato, { titulo: string; items: ItemLeyenda[] }> = {
  'Última depositación': {
    titulo: 'Última depositación',
    items: [
      { clase: 'antiguedad-hoy', texto: 'Últimas 24 horas' },
      { clase: 'antiguedad-semana', texto: '2 a 7 días' },
      { clase: 'antiguedad-antigua', texto: 'Más de 7 días' },
      { clase: 'sin-datos', texto: 'Sin datos' },
    ],
  },
  UGM: {
    titulo: 'UGM',
    items: [
      ...[10, 20, 21, 24, 30, 40].map(n => ({ clase: `ugm-${n}`, texto: `UGM${n}` })),
      { clase: 'sin-datos', texto: 'Sin datos' },
    ],
  },
  'Granulometría': {
    titulo: 'Granulometría #200 (%)',
    items: [
      { clase: 'granulo-alta', texto: 'Alta (≥ 16)' },
      { clase: 'granulo-media', texto: 'Media (10–15)' },
      { clase: 'granulo-baja', texto: 'Baja (≤ 9)' },
      { clase: 'sin-datos', texto: 'Sin datos' },
    ],
  },
};

const NOMBRE_PERIODO: Record<string, string> = {
  semana: 'Última semana',
  mes: 'Último mes',
  shifting: 'Último shifting',
};

// ─────────────────────────────────────────────
// Tipos
// ─────────────────────────────────────────────

interface BloqueRegistro {
  dias: number;
  ugm: number;
  ugmClave: number; // 24, 30, etc.
  granulometria: number;
}

type Columna =
  | 'fecha' | 'mesa' | 'modulo' | 'lugar' | 'ciclo' | 'comportamiento'
  | 'granulometria200' | 'estrategiaRiego' | 'tiempoDrenajeDias'
  | 'ugm.valor10' | 'ugm.valor20' | 'ugm.valor21'
  | 'ugm.valor24' | 'ugm.valor30' | 'ugm.valor40'
  | 'composicion.ovn' | 'composicion.sulf';

// ─────────────────────────────────────────────
// Constantes
// ─────────────────────────────────────────────

const MESAS_POR_BLOQUE = 10;
const BLOQUES_POR_LUGAR = 330 / MESAS_POR_BLOQUE;
const TOTAL_BLOQUES = BLOQUES_POR_LUGAR * 2 + 1; // 67: el último es el bloque especial (mesa 331)
const MESA_GIRO = 331;
const LUGARES = ['barranco', 'cordillera'] as const;

// ─────────────────────────────────────────────

@Component({
  selector: 'app-ultima-depositacion',
  imports: [CondicionMesas, NgTemplateOutlet, IconoEsparcidor, IconoGrieta],
  templateUrl: './ultima-depositacion.html',
  styleUrl: './ultima-depositacion.scss',
})
export class UltimaDepositacion implements OnInit {

  // ═══════════════════════════════════════════
  // 1. API DEL COMPONENTE
  // ═══════════════════════════════════════════

  posicionEsparcidor = input<FeaturePosicionEsparcidor | null>(null);
  bloqueActual = input<number | null>(null);
  grietasSemana = input<Grietas[]>([]);
  grietasPorBloque = input<number[]>([]);

  bloqueSeleccionado = model<number | null>(null);

  expandidoEstado = output<boolean>();

  // ═══════════════════════════════════════════
  // 2. DEPENDENCIAS
  // ═══════════════════════════════════════════

  private ultimaDepositacionService = inject(UltimaDepositacionService);
  private ultimoShiftingService = inject(UltimoShiftingService);

  // ═══════════════════════════════════════════
  // 3. CONFIGURACIÓN FIJA
  // ═══════════════════════════════════════════

  readonly tiposDato: TipoDato[] = ['Última depositación', 'UGM', 'Granulometría'];

  private readonly diasPorPeriodo = { semana: 7, mes: 30 };

  readonly tiposResumen: TipoResumen[] = ['Valor más alto', 'Promedio'];

  // ═══════════════════════════════════════════
  // 4. ESTADO
  // ═══════════════════════════════════════════

  registros = signal<RegistroMesa[]>([]);
  cargando = signal(true);

  /** Código del shifting actual según el servicio de último shifting (null mientras no responde). */
  ultimoShifting = signal<number | null>(null);

  /**
   * Shifting que usa el filtro "Último shifting": el del servicio y, si aún no responde
   * o falla, el más alto presente en los registros.
   */
  shiftingActual = computed<number | null>(() => {
    const delServicio = this.ultimoShifting();
    if (delServicio !== null) return delServicio;

    const registros = this.registros();
    return registros.length ? Math.max(...registros.map(r => r.shifting)) : null;
  });

  expandido = signal(true);
  mesaSeleccionada = signal<number | null>(null);

  ordenColumna = signal<Columna | null>(null);
  ordenDireccion = signal<'asc' | 'desc'>('asc');

  // ═══════════════════════════════════════════
  // 5. FILTRO
  // ═══════════════════════════════════════════

  filtro = signal<FiltroDatos>({
    periodo: 'semana',
    desde: '',
    hasta: '',
    tipoDato: 'Última depositación',
    tipoResumen: 'Valor más alto'
  });

  borrador = signal<FiltroDatos>({ ...this.filtro() });

  /** La capa se aplica al instante (no pasa por el panel de filtros). */
  cambiarCapa(tipoDato: TipoDato) {
    this.filtro.update(f => ({ ...f, tipoDato }));
    this.borrador.update(b => ({ ...b, tipoDato }));
  }

  leyenda = computed(() => LEYENDAS[this.filtro().tipoDato]);

  /** Texto del filtro aplicado, visible con el panel cerrado. */
  resumenFiltro = computed(() => {
    const { periodo, desde, hasta, tipoDato, tipoResumen } = this.filtro();

    const shifting = this.shiftingActual();
    const partes = [
      periodo === 'shifting' && shifting !== null
        ? `Shifting ${shifting}`
        : periodo ? NOMBRE_PERIODO[periodo] : `${desde || '…'} – ${hasta || '…'}`,
    ];
    if (tipoDato === 'UGM') partes.push(tipoResumen);

    return partes.join(' · ');
  });

  copiarFiltro() {
    this.borrador.set({ ...this.filtro() });
  }

  cambiar(cambio: Partial<FiltroDatos>) {
    this.borrador.update(b => ({ ...b, ...cambio }));
  }

  aplicarFiltro() {
    this.filtro.set(this.borrador());
  }

  /** Cómo resumir la UGM de un bloque o mesa en el período (solo afecta al tipo de dato UGM). */
  modoResumen = computed<TipoResumen>(() => this.filtro().tipoResumen);

  // ═══════════════════════════════════════════
  // 6. REGISTROS: días y filtrado
  // ═══════════════════════════════════════════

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
      .map(registro => ({
        ...registro,
        dias: Math.abs(this.calcularDias(registro.fecha))
      }))
  );

  registrosFiltrados = computed(() => {
    const { periodo, desde, hasta } = this.filtro();

    // copia, para no ordenar el arreglo interno de registroConDias
    const todos = [...this.registroConDias()].sort(
      (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime()
    );

    // Por el campo shifting del registro, no por fechas
    if (periodo === 'shifting') {
      const shifting = this.shiftingActual();
      return shifting === null ? [] : todos.filter(r => r.shifting === shifting);
    }

    if (periodo) {
      const maxDias = this.diasPorPeriodo[periodo];
      return todos.filter(r => r.dias <= maxDias);
    }

    return todos.filter(r => {
      const fecha = String(r.fecha).slice(0, 10);
      return (!desde || fecha >= desde) && (!hasta || fecha <= hasta);
    });
  });

  // ═══════════════════════════════════════════
  // 7. VISTA GENERAL: un color por bloque
  // ═══════════════════════════════════════════

  // Agrupa los registros del período por bloque y resume cada grupo (misma regla que las casillas)
  registroPorBloques = computed(() => {
    const grupos: RegistroConDias[][] = Array.from({ length: TOTAL_BLOQUES }, () => []);

    for (const r of this.registrosFiltrados()) {
      const i = this.indiceBloque(r);
      if (i !== null) grupos[i].push(r);
    }

    const modo = this.modoResumen();
    return grupos.map(g => this.resumirRegistros(g, modo));
  });

  /**
   * Resume un grupo de registros (un bloque o una mesa):
   * fecha más reciente (en días), granulometría mayor y UGM según el modo:
   * - 'Valor más alto': la UGM con el valor individual más alto del período.
   * - 'Promedio': promedia cada UGM en el período y elige la de mayor promedio.
   * Si ninguna UGM es mayor que 0, queda ugmClave 0 ("Sin datos").
   */
  private resumirRegistros(registros: RegistroConDias[], modo: TipoResumen): BloqueRegistro {
    const resumen: BloqueRegistro = { dias: Infinity, ugm: 0, ugmClave: 0, granulometria: -Infinity };
    if (registros.length === 0) return resumen;

    const sumas = new Map<string, number>();

    for (const r of registros) {
      if (r.dias < resumen.dias) resumen.dias = r.dias;
      if (r.granulometria200 > resumen.granulometria) resumen.granulometria = r.granulometria200;

      for (const [clave, valor] of Object.entries(r.ugm)) {
        if (modo === 'Promedio') {
          sumas.set(clave, (sumas.get(clave) ?? 0) + valor);
        } else if (valor > resumen.ugm) {
          resumen.ugm = valor;
          resumen.ugmClave = Number(clave.replace('valor', ''));
        }
      }
    }

    if (modo === 'Promedio') {
      for (const [clave, suma] of sumas) {
        const promedio = Math.round((suma / registros.length) * 100) / 100;
        if (promedio > resumen.ugm) {
          resumen.ugm = promedio;
          resumen.ugmClave = Number(clave.replace('valor', ''));
        }
      }
    }

    return resumen;
  }

  /** Índice (0-based) del bloque de un registro, o null si la mesa o el lugar no son válidos. */
  private indiceBloque(r: RegistroConDias): number | null {
    if (r.mesa === MESA_GIRO) return TOTAL_BLOQUES - 1;
    if (!(r.mesa >= 1 && r.mesa < MESA_GIRO)) return null;

    const fila = LUGARES.indexOf((r.lugar ?? '').toLowerCase() as (typeof LUGARES)[number]);
    if (fila < 0) return null;

    return fila * BLOQUES_POR_LUGAR + Math.ceil(r.mesa / MESAS_POR_BLOQUE) - 1;
  }

  bloquesVisuales = computed<BloqueVisual[]>(() => {
    const tipoDato = this.filtro().tipoDato;
    return this.registroPorBloques().map(b => ({
      clase: claseColor(b, tipoDato),
      titulo: textoValor(b, tipoDato),
    }));
  });

  // ═══════════════════════════════════════════
  // 8. BLOQUE SELECCIONADO (detalle)
  // ═══════════════════════════════════════════

  bloqueActivo = computed<number | null>(
    () => this.bloqueSeleccionado() ?? this.bloqueActual()
  );

  seleccionarBloque(numero: number) {
    this.bloqueSeleccionado.set(numero);
    this.mesaSeleccionada.set(null);
  }

  volverAUltimaPosicion() {
    this.bloqueSeleccionado.set(null);
    this.mesaSeleccionada.set(null);
  }

  lugarBloque = computed<string | null>(() => {
    const s = this.bloqueActivo();
    if (s === null) return null;
    return s > BLOQUES_POR_LUGAR ? LUGARES[1] : LUGARES[0];
  });

  rangoDetalleBloque = computed(() => {
    let seccion = this.bloqueActivo();
    if (seccion === null) return { inicio: 0, fin: 0 };
    if (seccion === TOTAL_BLOQUES) return { inicio: 331, fin: 331 };

    if (seccion > BLOQUES_POR_LUGAR) seccion -= BLOQUES_POR_LUGAR;

    return { inicio: seccion * MESAS_POR_BLOQUE - (MESAS_POR_BLOQUE - 1), fin: seccion * MESAS_POR_BLOQUE };
  });

  mesasIndividuales = computed(() => {
    const { inicio, fin } = this.rangoDetalleBloque();
    return Array.from({ length: fin - inicio + 1 }, (_, i) => inicio + i);
  });

  mesasBloque = computed(() => {
    const { inicio, fin } = this.rangoDetalleBloque();
    const lugar = this.lugarBloque();
    if (!lugar) return [];

    return this.registrosFiltrados().filter(r =>
      r.mesa >= inicio && r.mesa <= fin &&
      (inicio === MESA_GIRO || r.lugar.toLowerCase() === lugar)
    );
  });

  grietasBloque = computed(() => {
    const { inicio, fin } = this.rangoDetalleBloque();
    const lugar = this.lugarBloque();
    if (!lugar) return [];

    return this.grietasSemana().filter(r =>
      r.mesa >= inicio &&
      r.mesa <= fin &&
      r.lugar.toLowerCase() === lugar
    );
  });

  mesasConGrieta = computed(() =>
    new Set(this.grietasBloque().map(g => g.mesa))
  );

  // ═══════════════════════════════════════════
  // 9. CASILLAS (una por mesa del bloque)
  // ═══════════════════════════════════════════

  mesaPosicionEsparcidor = computed<number | null>(() => {
    const codigo = this.posicionEsparcidor()?.properties.mesa_codigo;
    return codigo ? Number(codigo) : null;
  });

  casillasBloque = computed(() => {
    const registros = this.mesasBloque();
    const porGranulometria = this.filtro().tipoDato === 'Granulometría';
    const grietas = this.grietasBloque();
    const tipoDato = this.filtro().tipoDato;
    const modo = this.modoResumen();

    return this.mesasIndividuales().map(numeroMesa => {
      const delaMesa = registros.filter(r => r.mesa === numeroMesa);

      // registro que se muestra en la casilla (módulo/ciclo o granulometría)
      const elegido = [...delaMesa].sort((a, b) =>
        porGranulometria
          ? b.granulometria200 - a.granulometria200  // mayor granulometría primero
          : a.dias - b.dias                          // más reciente primero
      )[0] ?? null;

      // color y UGM con la misma regla que el bloque, sobre todo el período
      const resumen = this.resumirRegistros(delaMesa, modo);
      const hayUgm = resumen.ugmClave > 0;

      return {
        numeroMesa,
        registro: elegido,
        clase: claseColor(resumen, tipoDato),
        titulo: `Mesa ${numeroMesa} · ${textoValor(resumen, tipoDato)}`
          + (elegido ? ` · M${elegido.modulo}-T${elegido.ciclo} (${elegido.fecha})` : ''),
        ugmMax: hayUgm ? resumen.ugm : null,                // ej: 3.5
        ugmTipo: hayUgm ? String(resumen.ugmClave) : null,  // ej: '24'
        grietas,
      };
    });
  });

  seleccionarMesa(n: number) {
    this.mesaSeleccionada.update(actual => actual === n ? null : n);
  }

  /** Enter o espacio sobre una casilla enfocada equivale a un clic. */
  teclaMesa(evento: KeyboardEvent, n: number) {
    if (evento.key === 'Enter' || evento.key === ' ') {
      evento.preventDefault();
      this.seleccionarMesa(n);
    }
  }

  // ═══════════════════════════════════════════
  // 10. TABLA: orden
  // ═══════════════════════════════════════════

  ordenarPor(columna: Columna) {
    if (this.ordenColumna() === columna) {
      this.ordenDireccion.update(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      this.ordenColumna.set(columna);
      this.ordenDireccion.set('asc');
    }
  }

  indicador(columna: Columna) {
    if (this.ordenColumna() !== columna) return '⇅';
    return this.ordenDireccion() === 'asc' ? '▲' : '▼';
  }

  /** Valor de aria-sort para el encabezado de una columna. */
  ariaOrden(columna: Columna) {
    if (this.ordenColumna() !== columna) return 'none';
    return this.ordenDireccion() === 'asc' ? 'ascending' : 'descending';
  }

  valorDe(registro: any, ruta: string) {
    return ruta.split('.').reduce((obj, clave) => obj?.[clave], registro);
  }

  mesasOrdenadas = computed(() => {
    const columna = this.ordenColumna();
    const mesa = this.mesaSeleccionada();
    const lista = this.mesasBloque().filter(r => mesa === null || r.mesa === mesa);

    if (!columna) return lista;

    const dir = this.ordenDireccion() === 'asc' ? 1 : -1;

    return [...lista].sort((a, b) => {
      const va = this.valorDe(a, columna);
      const vb = this.valorDe(b, columna);

      if (va == null) return 1;
      if (vb == null) return -1;

      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;

      return String(va).localeCompare(String(vb), 'es', { numeric: true }) * dir;
    });
  });

  // ═══════════════════════════════════════════
  // 11. UI: expandir/contraer tabla
  // ═══════════════════════════════════════════

  alternarExpandido() {
    this.expandido.update(valor => !valor);
    this.expandidoEstado.emit(this.expandido());
  }

  // ═══════════════════════════════════════════
  // 12. CICLO DE VIDA
  // ═══════════════════════════════════════════

  ngOnInit() {
    this.ultimaDepositacionService.obtenerRegistros().subscribe({
      next: (datos) => {
        this.registros.set(datos);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false)
    });

    // Si falla, shiftingActual usa el shifting más alto de los registros
    this.ultimoShiftingService.obtenerUltimoShifting().subscribe({
      next: (codigo) => this.ultimoShifting.set(Number(codigo)),
      error: () => this.ultimoShifting.set(null),
    });
  }
}