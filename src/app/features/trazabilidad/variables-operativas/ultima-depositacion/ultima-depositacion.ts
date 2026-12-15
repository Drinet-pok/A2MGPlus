import { Component, computed, inject, signal, OnInit, input, model, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { UltimaDepositacionService } from './services/ultima-depositacion';
import { RegistroMesa, RegistroConDias } from '../../../../shared/components/models/registro-depositacion-ui.model';
import { Grietas } from '../../../../shared/components/models/grietas.models';
import { CondicionMesas, FiltroDatos, BloqueVisual, TipoResumen } from '../../../../shared/components/condicion-mesas/condicion-mesas';
import { claseColor } from '../../../../shared/components/utils/clase-color';
import { FeaturePosicionEsparcidor } from '../../../../shared/components/models/ultima-posicion-esparcidor.model';

// ─────────────────────────────────────────────
// Tipos
// ─────────────────────────────────────────────

interface BloqueRegistro {
  dias: number;
  ugm: number;
  ugmClave: number; // 24, 30, etc.
  granulometria: number;
}

export interface Shifting {
  id: string;
  nombre: string;
  desde: string; // 'yyyy-MM-dd'
  hasta: string;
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
const TOTAL_BLOQUES = BLOQUES_POR_LUGAR * 2 + 1; // 45: el último es el bloque especial
const MESA_GIRO = 331;
const LUGARES = ['barranco', 'cordillera'] as const;

// ─────────────────────────────────────────────

@Component({
  selector: 'app-ultima-depositacion',
  imports: [CondicionMesas, NgTemplateOutlet],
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

  // ═══════════════════════════════════════════
  // 3. CONFIGURACIÓN FIJA
  // ═══════════════════════════════════════════

  readonly shiftings: Shifting[] = [
    { id: 'S17', nombre: 'Shifting 17', desde: '2026-05-02', hasta: '2026-11-20' },
    { id: 'S18', nombre: 'Shifting 18', desde: '2026-01-30', hasta: '2027-11-30' },
  ];

  readonly tiposDato = ['Ultima Depositación', 'UGM', 'Granulometría'];

  private readonly diasPorPeriodo = { semana: 7, mes: 30 };

  readonly tiposResumen: TipoResumen[] = ['Valor prioritario', 'Valor más alto', 'Promedio'];

  // ═══════════════════════════════════════════
  // 4. ESTADO
  // ═══════════════════════════════════════════

  registros = signal<RegistroMesa[]>([]);
  cargando = signal(true);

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
    tipoDato: 'Ultima Depositación',
    tipoResumen: 'Valor prioritario'
  });

  borrador = signal<FiltroDatos>({ ...this.filtro() });

  copiarFiltro() {
    this.borrador.set({ ...this.filtro() });
  }

  cambiar(cambio: Partial<FiltroDatos>) {
    this.borrador.update(b => ({ ...b, ...cambio }));
  }

  aplicarFiltro() {
    this.filtro.set(this.borrador());
  }

  seleccionarShifting(id: string) {
    const s = this.shiftings.find(x => x.id === id);
    if (!s) return;
    this.cambiar({ desde: s.desde, hasta: s.hasta, periodo: 'shifting' });
  }

  modoResumen = computed<TipoResumen>(() =>
    this.filtro().tipoDato === 'UGM' ? this.filtro().tipoResumen : 'Valor prioritario'
  );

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

    if (periodo === 'shifting') {
      const s = this.shiftingVigente();
      return todos.filter(r => {
        const fecha = String(r.fecha).slice(0, 10);
        return fecha >= s.desde && fecha <= s.hasta;
      });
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

  /** Shifting que contiene la fecha de hoy; si hoy cae entre dos, el último iniciado. */
  private shiftingVigente(): Shifting {
    const hoy = new Date().toLocaleDateString('sv-SE'); // 'yyyy-MM-dd' en hora local
    return this.shiftings.find(s => hoy >= s.desde && hoy <= s.hasta)
      ?? [...this.shiftings].filter(s => s.desde <= hoy).pop()
      ?? this.shiftings[0];
  }

  // ═══════════════════════════════════════════
  // 7. VISTA GENERAL: un color por bloque
  // ═══════════════════════════════════════════

  // Recorre el registro de cada bloque y devuelve la fecha más reciente (en días), la UGM mayor y la granulometría mayor
  registroPorBloques = computed(() => {
    const bloques: BloqueRegistro[] = Array.from({ length: TOTAL_BLOQUES }, () => ({
      dias: Infinity,
      ugm: -Infinity,
      ugmClave: 0,
      granulometria: -Infinity,
    }));

    for (const r of this.registrosFiltrados()) {
      const columna = Math.max(0, Math.ceil(r.mesa / MESAS_POR_BLOQUE) - 1);

      const fila = LUGARES.indexOf(r.lugar.toLowerCase() as any);
      if (fila < 0) continue;

      const i = fila * BLOQUES_POR_LUGAR + columna;

      if (r.dias < bloques[i].dias) bloques[i].dias = r.dias;
      if (r.granulometria200 > bloques[i].granulometria) bloques[i].granulometria = r.granulometria200;

      const maxUgm = Object.entries(r.ugm).reduce(
        (max, [clave, valor]) => (valor > max.valor ? { clave, valor } : max),
        { clave: '', valor: -Infinity }
      );

      if (maxUgm.valor > bloques[i].ugm) {
        bloques[i].ugm = maxUgm.valor;
        bloques[i].ugmClave = Number(maxUgm.clave.replace('valor', ''));
      }
    }

    return bloques;
  });

  bloquesVisuales = computed<BloqueVisual[]>(() =>
    this.registroPorBloques().map(b => ({
      clase: claseColor(b, this.filtro().tipoDato),
    }))
  );

  obtenerColorClase(reg: RegistroConDias): string {
    const maxUgm = Object.entries(reg.ugm).reduce(
      (max, [clave, valor]) => (valor > max.valor ? { clave, valor } : max),
      { clave: '', valor: -Infinity }
    );

    return claseColor(
      {
        dias: reg.dias,
        ugm: maxUgm.valor,
        ugmClave: Number(maxUgm.clave.replace('valor', '')),
        granulometria: reg.granulometria200,
      },
      this.filtro().tipoDato
    );
  }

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

    return this.mesasIndividuales().map(numeroMesa => {
      const delaMesa = registros.filter(r => r.mesa === numeroMesa);

      const elegido = [...delaMesa].sort((a, b) =>
        porGranulometria
          ? b.granulometria200 - a.granulometria200  // mayor granulometría primero
          : a.dias - b.dias                          // más reciente primero
      )[0] ?? null;

      let ugmMax: number | null = null;
      let ugmTipo: string | null = null;

      if (elegido) {
        const [clave, valor] = Object.entries(elegido.ugm)
          .reduce((max, actual) => (actual[1] > max[1] ? actual : max));

        ugmMax = valor;                          // ej: 3.5
        ugmTipo = clave.replace('valor', '');    // ej: '24'
      }

      return { numeroMesa, registro: elegido, ugmMax, ugmTipo, grietas };
    });
  });

  seleccionarMesa(n: number) {
    this.mesaSeleccionada.update(actual => actual === n ? null : n);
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
    if (this.ordenColumna() !== columna) return '';
    return this.ordenDireccion() === 'asc' ? '▲' : '▼';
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
  }
}