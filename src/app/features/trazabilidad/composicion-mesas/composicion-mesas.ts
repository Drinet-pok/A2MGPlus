import { AfterViewInit, Component, computed, DestroyRef, ElementRef, inject, OnDestroy, signal, ViewChild, } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import L from 'leaflet';
import 'leaflet-rotate';

import { InfoDiaria } from '../../../shared/components/info-diaria/info-diaria';
import { PosicionMesasService } from '../../../core/services/posicion-mesas';
import { UltimaDepositacionService } from '../variables-operativas/ultima-depositacion/services/ultima-depositacion';
import { ShiftingsService } from '../../../core/services/shiftings';
import { FeaturePosicionMesas } from '../../../shared/components/models/posicion-mesas.model';
import { RegistroDepositacion } from '../../../shared/components/models/registro-depositacion.model';
import { Shifting } from '../../../shared/components/models/shiftings.model';
import { InfoOrtofoto } from '../../../shared/components/models/info-ortofotos.model';
import { InfoOrtofotosService } from '../../../core/services/info-ortofotos';
import { UltimaPosicionEsparcidorService } from '../../../core/services/ultima-posicion-esparcidor';
import { FeaturePosicionEsparcidor } from '../../../shared/components/models/ultima-posicion-esparcidor.model';
import { SelectorOrtofotos } from '../../../shared/components/selector-ortofotos/selector-ortofotos';

// ─────────────────────────────────────────────
// Tipos
// ─────────────────────────────────────────────

type Lado = 'barranco' | 'cordillera';

interface Depositacion {
  id: number;
  rango: string;
  mesaDesde: number;
  mesaHasta: number;
  posicion: Lado;
  altura: number;
  color: string;
  ugmMayor: string;
  valorUgmMayor: number;
  /** Proporción de UGM 24 (0–1), usada para el criterio de área crítica. */
  ugm24: number;
  fecha: string;
}

type Punto = { x: number; y: number };

type SeccionHerramientas =
  | 'filtros'
  | 'capas'
  | 'riesgos'
  | 'ortofotos'
  | 'topografias'
  | 'otros';

/**
 * Período de operación de un shifting: desde su fecha_inicio hasta la fecha_inicio del
 * siguiente (excluida). El último queda abierto (fin = null).
 */
interface PeriodoShifting {
  codigo: number;
  inicio: string; // 'yyyy-MM-dd'
  fin: string | null;
}

/** Fecha 'yyyy-MM-dd' de un registro o shifting (la API la envía con hora y zona). */
const soloFecha = (valor: unknown): string => String(valor ?? '').slice(0, 10);

// ─────────────────────────────────────────────
// Constantes
// ─────────────────────────────────────────────

const ALTURAS: Record<Lado, { min: number; max: number }> = {
  cordillera: { min: 100, max: 150 },
  barranco: { min: 100, max: 450 },
};

/** La API aún no envía `lugar`; mientras tanto todo se dibuja como barranco. */
const LADO_POR_DEFECTO: Lado = 'barranco';

/** true: dibuja las mesas. false: las oculta pero mantiene los datos. */
const MOSTRAR_MESAS = true;

/** 1 = mesas individuales, 10 = secciones de 10 mesas, etc. */
const MESAS_POR_SECCION = 10;

/** Máximo de mesas por trapecio; las depositaciones mayores se dividen. */
const MAX_MESAS_POR_POLIGONO = 30;

/** Factor de ancho de los trapecios. */
const FACTOR_ANCHO = 1.3;

const COLOR_SIN_UGM = '#d1d1d1';

/** Una depositación es crítica si su UGM 24 supera este valor (0.2 = 20 %). */
const UMBRAL_CRITICO_UGM24 = 0.2;
const COLOR_BORDE_CRITICO = '#d50000';

const UGM_COLORES = [
  { tipo: '10', campo: 'ugm_10', color: '#e77d78' },
  { tipo: '20', campo: 'ugm_20', color: '#f1d05d' },
  { tipo: '21', campo: 'ugm_21', color: '#d1d1d1' },
  { tipo: '24', campo: 'ugm_24', color: '#d66c9d' },
  { tipo: '30', campo: 'ugm_30', color: '#6592c0' },
  { tipo: '40', campo: 'ugm_40', color: '#77b58a' },
] as const;

const METROS_POR_GRADO_LAT = 111320;

/** Rotación del mapa en grados (leaflet-rotate). */
const BEARING_MAPA = 43;

/** Opciones de "Mostrar mesas" en la planeación de shifting. */
const OPCIONES_AGRUPACION = [1, 10] as const;

// ─────────────────────────────────────────────

@Component({
  selector: 'app-composicion-mesas',
  imports: [InfoDiaria, SelectorOrtofotos],
  templateUrl: './composicion-mesas.html',
  styleUrl: './composicion-mesas.scss',
})
export class ComposicionMesas implements AfterViewInit, OnDestroy {

  @ViewChild('mapa', { static: true })
  private mapaEl!: ElementRef<HTMLDivElement>;

  // Dependencias
  private posicionMesasService = inject(PosicionMesasService);
  private depositacionService = inject(UltimaDepositacionService);
  private shiftingsService = inject(ShiftingsService);
  private infoOrtofotosService = inject(InfoOrtofotosService);
  private esparcidorService = inject(UltimaPosicionEsparcidorService);
  private destroyRef = inject(DestroyRef);

  // Estado para el template
  expandido = signal(true);

  /** Ortofoto elegida en el selector antes de que exista el mapa; se carga en ngAfterViewInit. */
  private ortofotoPendiente?: InfoOrtofoto;

  readonly urlPlantilla = signal('');
  readonly ultimaTesela = signal('(aún no se pide ninguna)');
  readonly teselasOk = signal(0);
  readonly teselasError = signal(0);
  readonly ortofotoVisible = signal(true);

  readonly mesasVisibles = signal(true);
  /** Ícono del esparcidor en su última posición ("Posición actual"). */
  readonly esparcidorVisible = signal(true);
  readonly depositacionesVisibles = signal(true);
  readonly areasCriticas = signal(false);

  /** Secciones desplegadas del panel de herramientas. */
  readonly seccionesAbiertas = signal(
    new Set<SeccionHerramientas>(['filtros', 'capas', 'riesgos', 'ortofotos'])
  );

  // Planeación de shifting
  readonly opcionesAgrupacion = OPCIONES_AGRUPACION;
  readonly planeacionAbierta = signal(false);
  readonly direccionPlaneacion = signal<Lado>('barranco');
  readonly distanciaPlaneacion = signal<number | null>(null);
  readonly agrupacionPlaneacion = signal<number>(OPCIONES_AGRUPACION[0]);
  private capaPlaneacion?: L.GeoJSON;

  // Filtro por shifting y fechas
  private readonly registros = signal<RegistroDepositacion[]>([]);
  private readonly shiftings = signal<Shifting[]>([]);

  /** Código del shifting elegido en "Muestreo"; null = todos los shiftings. */
  readonly shiftingSeleccionado = signal<number | null>(null);

  readonly fechaDesde = signal('');
  readonly fechaHasta = signal('');

  /** Períodos de cada shifting, ordenados por fecha de inicio. */
  private readonly periodosShifting = computed<PeriodoShifting[]>(() => {
    const ordenados = [...this.shiftings()].sort((a, b) =>
      soloFecha(a.fecha_inicio).localeCompare(soloFecha(b.fecha_inicio))
    );
    return ordenados.map((s, i) => ({
      codigo: s.codigo,
      inicio: soloFecha(s.fecha_inicio),
      fin: i < ordenados.length - 1 ? soloFecha(ordenados[i + 1].fecha_inicio) : null,
    }));
  });

  /** Opciones del select de shifting: el más reciente primero. */
  readonly opcionesShifting = computed(() =>
    [...this.periodosShifting()].map(p => p.codigo).sort((a, b) => b - a)
  );

  /** Registros del shifting elegido (todos si no hay uno elegido). */
  private readonly registrosDelShifting = computed(() => {
    const codigo = this.shiftingSeleccionado();
    const periodo = this.periodosShifting().find(p => p.codigo === codigo);
    if (!periodo) return this.registros();

    return this.registros().filter(r => {
      const fecha = soloFecha(r.fecha);
      return fecha >= periodo.inicio && (periodo.fin === null || fecha < periodo.fin);
    });
  });

  /** Fechas con registros en el shifting elegido: únicas y ordenadas. Son los pasos del slider. */
  readonly fechasDisponibles = computed(() =>
    [...new Set(this.registrosDelShifting().map(r => soloFecha(r.fecha)).filter(Boolean))].sort()
  );

  readonly primeraFecha = computed(() => this.fechasDisponibles()[0] ?? '');
  readonly ultimaFecha = computed(() => this.fechasDisponibles().at(-1) ?? '');

  /** Posición del extremo izquierdo del slider: primera fecha disponible >= fechaDesde. */
  readonly indiceDesde = computed(() => {
    const fechas = this.fechasDisponibles();
    const i = fechas.findIndex(f => f >= this.fechaDesde());
    return i < 0 ? Math.max(0, fechas.length - 1) : i;
  });

  /** Posición del extremo derecho del slider: última fecha disponible <= fechaHasta. */
  readonly indiceHasta = computed(() => {
    const hasta = this.fechaHasta();
    const fechas = this.fechasDisponibles();
    return Math.max(0, fechas.filter(f => f <= hasta).length - 1);
  });

  // Mapa y capas
  private map!: L.Map;
  private capaOrtofoto?: L.TileLayer;
  private marcadorEsparcidor?: L.Marker;
  private capaMesas?: L.GeoJSON;
  private capaTrapecios = L.layerGroup();

  /** Mesas del último shifting, indexadas por mesa_id */
  private mesasPorId = new Map<number, FeaturePosicionMesas>();

  // ═══════════════════════════════════════════
  // CICLO DE VIDA
  // ═══════════════════════════════════════════

  ngAfterViewInit(): void {
    this.map = L.map(this.mapaEl.nativeElement, {
      rotate: true,
      bearing: BEARING_MAPA,
      rotateControl: { closeOnZeroBearing: false },
      zoomDelta: 0.25,
      zoomSnap: 0.25,
      wheelPxPerZoomLevel: 120,
    } as any).setView([-22.568247, -69.867218], 17);

    const satelite = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles © Esri — Maxar, Earthstar Geographics',
        maxNativeZoom: 16,
        maxZoom: 22,
        zIndex: 1,
      }
    ).addTo(this.map);

    this.capaTrapecios.addTo(this.map);

    if (this.ortofotoPendiente) {
      this.cargarOrtofoto(this.ortofotoPendiente);
      this.ortofotoPendiente = undefined;
    }
    this.cargarDatos();
    this.cargarEsparcidor();
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  // ═══════════════════════════════════════════
  // UI
  // ═══════════════════════════════════════════

  expandirHerramientas(): void {
    this.expandido.update(v => !v);
  }

  /** La emite SelectorOrtofotos al cargar el listado y cada vez que se elige otra ortofoto. */
  cambiarOrtofoto(ortofoto: InfoOrtofoto): void {
    if (!this.map) {
      // Con el listado ya en caché el selector emite antes de que se cree el mapa.
      this.ortofotoPendiente = ortofoto;
      return;
    }
    this.cargarOrtofoto(ortofoto);
  }

  // ═══════════════════════════════════════════
  // ORTOFOTOS
  // ═══════════════════════════════════════════

  private cargarOrtofoto(ortofoto: InfoOrtofoto): void {
    if (this.capaOrtofoto) {
      this.map.removeLayer(this.capaOrtofoto);
    }

    const url = this.infoOrtofotosService.urlTiles(ortofoto.gid);

    this.urlPlantilla.set(url);
    this.ultimaTesela.set('(esperando teselas...)');
    this.teselasOk.set(0);
    this.teselasError.set(0);

    this.capaOrtofoto = L.tileLayer(url, {
      minZoom: 14,
      maxZoom: 22,
      maxNativeZoom: ortofoto.max_zoom,
      bounds: L.latLngBounds(ortofoto.bounds),
      zIndex: 10,
    });

    this.capaOrtofoto.on('tileloadstart', (e: any) => {
      this.ultimaTesela.set(e.tile?.src ?? '');
    });

    this.capaOrtofoto.on('tileload', () => {
      this.teselasOk.update(n => n + 1);
    });

    this.capaOrtofoto.on('tileerror', (e: any) => {
      this.teselasError.update(n => n + 1);
      this.ultimaTesela.set(`ERROR: ${e.tile?.src ?? ''}`);
    });

    if (this.ortofotoVisible()) {
      this.capaOrtofoto.addTo(this.map);
    }
  }

  alternarOrtofoto(): void {
    const visible = !this.ortofotoVisible();
    this.ortofotoVisible.set(visible);

    if (!this.capaOrtofoto) return;

    if (visible) {
      this.capaOrtofoto.addTo(this.map);
    } else {
      this.map.removeLayer(this.capaOrtofoto);
    }
  }

  alternarMesas(): void {
    const visible = !this.mesasVisibles();
    this.mesasVisibles.set(visible);

    if (!this.capaMesas) return;

    if (visible) {
      this.capaMesas.addTo(this.map);
    } else {
      this.map.removeLayer(this.capaMesas);
    }
  }

  alternarEsparcidor(): void {
    const visible = !this.esparcidorVisible();
    this.esparcidorVisible.set(visible);

    if (!this.marcadorEsparcidor) return;

    if (visible) {
      this.marcadorEsparcidor.addTo(this.map);
    } else {
      this.map.removeLayer(this.marcadorEsparcidor);
    }
  }

  alternarDepositaciones(): void {
    const visible = !this.depositacionesVisibles();
    this.depositacionesVisibles.set(visible);

    if (visible) {
      this.capaTrapecios.addTo(this.map);
    } else {
      this.map.removeLayer(this.capaTrapecios);
    }
  }

  // ═══════════════════════════════════════════
  // PLANEACIÓN DE SHIFTING
  // ═══════════════════════════════════════════

  /** Resalta con borde rojo las depositaciones con UGM 24 > 20 %. */
  alternarAreasCriticas(): void {
    this.areasCriticas.update(v => !v);
    this.redibujarTrapecios();
  }

  // ═══════════════════════════════════════════
  // SECCIONES DESPLEGABLES DE HERRAMIENTAS
  // ═══════════════════════════════════════════

  estaAbierta(seccion: SeccionHerramientas): boolean {
    return this.seccionesAbiertas().has(seccion);
  }

  alternarSeccion(seccion: SeccionHerramientas): void {
    this.seccionesAbiertas.update(actuales => {
      const nuevas = new Set(actuales);
      if (nuevas.has(seccion)) {
        nuevas.delete(seccion);
      } else {
        nuevas.add(seccion);
      }
      return nuevas;
    });
  }

  abrirPlaneacion(): void {
    this.planeacionAbierta.set(true);
  }

  cambiarDireccionPlaneacion(event: Event): void {
    this.direccionPlaneacion.set((event.target as HTMLSelectElement).value as Lado);
  }

  cambiarDistanciaPlaneacion(event: Event): void {
    const valor = (event.target as HTMLInputElement).value;
    this.distanciaPlaneacion.set(valor === '' ? null : Number(valor));
  }

  cambiarAgrupacionPlaneacion(event: Event): void {
    this.agrupacionPlaneacion.set(Number((event.target as HTMLSelectElement).value));
  }

  /** Cierra el panel, borra la proyección y deja el formulario como al inicio. */
  cancelarPlaneacion(): void {
    this.quitarCapaPlaneacion();
    this.planeacionAbierta.set(false);
    this.direccionPlaneacion.set('barranco');
    this.distanciaPlaneacion.set(null);
    this.agrupacionPlaneacion.set(OPCIONES_AGRUPACION[0]);
  }

  /** Dibuja las mesas actuales desplazadas según la dirección y distancia elegidas. */
  aplicarPlaneacion(): void {
    const distancia = this.distanciaPlaneacion();
    if (distancia === null || !Number.isFinite(distancia) || distancia <= 0) return;
    if (!this.mesasPorId.size) return;

    const { dLat, dLng } = this.calcularDesplazamiento(this.direccionPlaneacion(), distancia);

    const desplazadas: FeaturePosicionMesas[] = [...this.mesasPorId.values()].map(f => ({
      ...f,
      geometry: {
        ...f.geometry,
        coordinates: f.geometry.coordinates.map(([lng, lat]) => [lng + dLng, lat + dLat]),
      },
    }));

    this.quitarCapaPlaneacion();

    this.capaPlaneacion = L.geoJSON(
      this.construirGeoJsonMesas(desplazadas, this.agrupacionPlaneacion()),
      {
        style: () => ({
          color: '#e65100',
          weight: 2,
          dashArray: '6 4',
          fillColor: '#ff9800',
          fillOpacity: 0.3,
          // Sin popup ni clics: deja pasar los clics a los polígonos de abajo
          interactive: false,
        }),
      }
    ).addTo(this.map);
  }

  private quitarCapaPlaneacion(): void {
    this.capaPlaneacion?.remove();
    this.capaPlaneacion = undefined;
  }

  /**
   * Desplazamiento en grados para mover `distancia` metros hacia arriba (barranco) o
   * hacia abajo (cordillera) de la pantalla. Con el mapa rotado `bearing` grados en
   * sentido horario, "arriba" corresponde al azimut geográfico -bearing.
   */
  private calcularDesplazamiento(lado: Lado, distancia: number): { dLat: number; dLng: number } {
    const bearing: number = (this.map as any).getBearing?.() ?? BEARING_MAPA;
    const azimut = ((lado === 'barranco' ? -bearing : 180 - bearing) * Math.PI) / 180;

    const norte = distancia * Math.cos(azimut);
    const este = distancia * Math.sin(azimut);

    const lat0 = this.map.getCenter().lat;
    const mLng = METROS_POR_GRADO_LAT * Math.cos((lat0 * Math.PI) / 180);

    return { dLat: norte / METROS_POR_GRADO_LAT, dLng: este / mLng };
  }



  // ═══════════════════════════════════════════
  // CARGA DE DATOS (mesas + depositaciones)
  // ═══════════════════════════════════════════

  // ═══════════════════════════════════════════
  // ESPARCIDOR (posición actual)
  // ═══════════════════════════════════════════

  private cargarEsparcidor(): void {
    this.esparcidorService
      .obtenerUltimaPosicion()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: pos => {
          if (pos) this.dibujarEsparcidor(pos);
        },
        error: err => console.error('[ESPARCIDOR] Error al cargar la posición:', err),
      });
  }

  private dibujarEsparcidor(feature: FeaturePosicionEsparcidor): void {
    const [longitud, latitud] = feature.geometry.coordinates;
    const { mesa_codigo, fecha, shifting } = feature.properties;

    const icono = L.icon({
      iconUrl: 'esparcidor.svg',
      iconSize: [60, 60],
      iconAnchor: [20, 50],
      popupAnchor: [0, -20],
    });

    this.marcadorEsparcidor?.remove();
    this.marcadorEsparcidor = L.marker([latitud, longitud], { icon: icono }).bindPopup(`
      <strong>Mesa ${mesa_codigo}</strong><br>
      Shifting: ${shifting}<br>
      Fecha: ${new Date(fecha).toLocaleString('es-CL')}
    `);

    if (this.esparcidorVisible()) {
      this.marcadorEsparcidor.addTo(this.map);
    }
  }

  private cargarDatos(): void {
    forkJoin({
      mesas: this.posicionMesasService.obtenerPosicionMesas(),
      registros: this.depositacionService.obtenerDepositacionesGenerales(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ mesas, registros }) => {
          if (!mesas.features?.length) {
            console.warn('[MESAS] No se recibieron mesas.');
            return;
          }

          const mesasUltimo = this.mesasDelUltimoShifting(mesas.features);
          console.log('Depositaciones recibidas:', registros);

          this.mesasPorId = new Map(
            mesasUltimo.map(f => [Number(f.properties.mesa_id), f])
          );

          this.dibujarMesas(mesasUltimo);
          this.registros.set(registros);
          this.reiniciarFechas();
          this.redibujarTrapecios();
        },
        error: err => console.error('[MAPA] Error al cargar datos:', err),
      });

    // Aparte del forkJoin: si falla, el mapa igual carga y el filtro queda en "Todos"
    this.shiftingsService
      .obtenerShiftings()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: shiftings => {
          this.shiftings.set(shiftings);
          // Por defecto, el shifting actual (el de código más alto)
          this.aplicarShifting(this.opcionesShifting()[0] ?? null);
        },
        error: err => console.error('[SHIFTINGS] Error al cargar shiftings:', err),
      });
  }

  private mesasDelUltimoShifting(features: FeaturePosicionMesas[]): FeaturePosicionMesas[] {
    const maxShifting = Math.max(...features.map(f => Number(f.properties.shifting)));
    return features.filter(f => Number(f.properties.shifting) === maxShifting);
  }

  // ═══════════════════════════════════════════
  // DEPOSITACIONES: de registro de API a dibujable
  // ═══════════════════════════════════════════

  private construirDepositaciones(registros: RegistroDepositacion[]): Depositacion[] {
    const depositaciones: Depositacion[] = [];
    const omitidos: number[] = [];

    for (const registro of registros) {
      const rango = this.interpretarRango(String(registro.rango_depositacion ?? ''));

      if (!rango) {
        omitidos.push(registro.gid);
        continue;
      }

      const id = Number(registro.gid);
      const lado = this.obtenerLado(registro);
      const ugm = this.obtenerColorUgm(registro);

      depositaciones.push({
        id,
        rango: String(registro.rango_depositacion),
        mesaDesde: rango[0],
        mesaHasta: rango[1],
        posicion: lado,
        altura: this.obtenerAlturaTrapecio(id, lado),
        color: ugm.color,
        ugmMayor: ugm.tipo,
        valorUgmMayor: ugm.valor,
        ugm24: Number(registro.ugm_24 ?? 0),
        fecha: String(registro.fecha ?? '').slice(0, 10),   // ← nuevo
      });
    }

    if (omitidos.length) {
      console.warn('[DEPOSITACIÓN] Registros con rango inválido (gid):', omitidos);
    }

    depositaciones.sort((a, b) =>
      a.fecha.localeCompare(b.fecha) || a.id - b.id
    );
    return depositaciones;
  }

  /** "134-139" → [134, 139]; acepta rangos invertidos ("167-164") y un solo número. */
  private interpretarRango(rango: string): [number, number] | null {
    const valores = rango.split('-').map(v => Number(v.trim()));

    if (valores.length === 1 && Number.isFinite(valores[0])) {
      return [valores[0], valores[0]];
    }

    if (valores.length !== 2 || valores.some(v => !Number.isFinite(v))) {
      return null;
    }

    return [Math.min(...valores), Math.max(...valores)];
  }

  /** Usa `lugar` si la API lo envía; si no, el lado por defecto. */
  private obtenerLado(registro: RegistroDepositacion): Lado {
    const lugar = String(registro.lugar ?? '').trim().toLowerCase();

    if (lugar.includes('cordillera')) return 'cordillera';
    if (lugar.includes('barranco')) return 'barranco';

    return LADO_POR_DEFECTO;
  }

  /** Altura determinista según el id y el lado. */
  private obtenerAlturaTrapecio(id: number, posicion: Lado): number {
    const { min, max } = ALTURAS[posicion];
    return min + (Math.abs(id * 37) % (max - min + 1));
  }

  /** Color según la UGM de mayor valor (gris si todas son 0). */
  private obtenerColorUgm(registro: RegistroDepositacion): {
    color: string;
    tipo: string;
    valor: number;
  } {
    const mayor = UGM_COLORES
      .map(u => ({ ...u, valor: Number(registro[u.campo] ?? 0) }))
      .reduce((a, b) => (b.valor > a.valor ? b : a));

    return {
      color: mayor.valor > 0 ? mayor.color : COLOR_SIN_UGM,
      tipo: mayor.tipo,
      valor: mayor.valor,
    };
  }

  // ═══════════════════════════════════════════
  // MESAS: capa de polígonos
  // ═══════════════════════════════════════════

  private dibujarMesas(mesasUltimo: FeaturePosicionMesas[]): void {
    this.capaMesas?.remove();
    this.capaMesas = undefined;

    if (!MOSTRAR_MESAS) return;

    this.capaMesas = L.geoJSON(this.construirGeoJsonMesas(mesasUltimo), {
      style: (feature: any) => {
        const esSeccion = feature?.properties?.tipo === 'seccion';

        return {
          color: esSeccion ? '#1565c0' : '#1e88e5',
          weight: esSeccion ? 2 : 1.5,
          fillColor: esSeccion ? '#42a5f5' : '#1e88e5',
          fillOpacity: esSeccion ? 0.2 : 0.35,
        };
      },

      onEachFeature: (feature, layer) => {
        const p = feature.properties;

        layer.bindPopup(
          p.tipo === 'seccion'
            ? `<strong>Sección de mesas</strong><br>
               Mesas: ${p.desde}–${p.hasta}<br>
               Cantidad: ${p.cantidadMesas}<br>
               Shifting: ${p.shifting}`
            : `Mesa ${p.codigo}<br>Shifting ${p.shifting}`
        );
      },
    }).addTo(this.map);

    if (this.mesasVisibles()) {
      this.capaMesas.addTo(this.map);
    }
  }

  /** Mesas individuales (mesasPorSeccion = 1) o secciones de N mesas. */
  private construirGeoJsonMesas(
    mesas: FeaturePosicionMesas[],
    mesasPorSeccion: number = MESAS_POR_SECCION
  ): any {
    const cantidad = Math.max(1, Math.floor(mesasPorSeccion));

    const ordenadas = [...mesas].sort(
      (a, b) => Number(a.properties.codigo) - Number(b.properties.codigo)
    );

    if (cantidad === 1) {
      return {
        type: 'FeatureCollection',
        features: ordenadas.map(f => ({
          ...f,
          geometry: { type: 'Polygon', coordinates: [f.geometry.coordinates] },
        })),
      };
    }

    const secciones: any[] = [];

    for (let i = 0; i < ordenadas.length; i += cantidad) {
      const grupo = ordenadas.slice(i, i + cantidad);

      const coordenadas: number[][] = grupo.flatMap(
        mesa => mesa.geometry.coordinates.slice(0, -1)
      );

      const contorno = this.construirContornoSeccion(coordenadas);

      if (contorno.length < 4) {
        console.warn('[MESAS] No se pudo construir el contorno de la sección:', i);
        continue;
      }

      const codigos = grupo.map(f => Number(f.properties.codigo));

      secciones.push({
        type: 'Feature',
        properties: {
          tipo: 'seccion',
          desde: Math.min(...codigos),
          hasta: Math.max(...codigos),
          cantidadMesas: grupo.length,
          shifting: grupo[0].properties.shifting,
        },
        geometry: { type: 'Polygon', coordinates: [contorno] },
      });
    }

    return { type: 'FeatureCollection', features: secciones };
  }

  /** Contorno exterior (envolvente convexa, algoritmo de Andrew) de un conjunto de puntos. */
  private construirContornoSeccion(coordenadas: number[][]): number[][] {
    const puntos: Punto[] = coordenadas
      .map(([lng, lat]) => ({ x: lng, y: lat }))
      .sort((a, b) => a.x - b.x || a.y - b.y);

    const unicos = puntos.filter(
      (p, i) => i === 0 || p.x !== puntos[i - 1].x || p.y !== puntos[i - 1].y
    );

    if (unicos.length <= 2) {
      return unicos.map(p => [p.x, p.y]);
    }

    const cruz = (o: Punto, a: Punto, b: Punto) =>
      (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

    const semiContorno = (lista: Punto[]): Punto[] => {
      const res: Punto[] = [];

      for (const punto of lista) {
        while (
          res.length >= 2 &&
          cruz(res[res.length - 2], res[res.length - 1], punto) <= 0
        ) {
          res.pop();
        }
        res.push(punto);
      }

      return res;
    };

    const inferior = semiContorno(unicos);
    const superior = semiContorno([...unicos].reverse());

    const contorno = [...inferior.slice(0, -1), ...superior.slice(0, -1)]
      .map(p => [p.x, p.y]);

    if (contorno.length) {
      contorno.push([...contorno[0]]);
    }

    return contorno;
  }

  // ═══════════════════════════════════════════
  // FILTRO: shifting, fechas y slider
  // ═══════════════════════════════════════════

  cambiarShifting(event: Event): void {
    const valor = (event.target as HTMLSelectElement).value;
    this.aplicarShifting(valor === '' ? null : Number(valor));
  }

  /** Elige un shifting y abre el período a todas sus fechas. */
  private aplicarShifting(codigo: number | null): void {
    this.shiftingSeleccionado.set(codigo);
    this.reiniciarFechas();
    this.redibujarTrapecios();
  }

  /** Lleva desde/hasta a la primera y la última fecha disponibles (slider completo). */
  private reiniciarFechas(): void {
    this.fechaDesde.set(this.primeraFecha());
    this.fechaHasta.set(this.ultimaFecha());
  }

  /**
   * Fecha escrita o elegida en el calendario. Se limita a las fechas del shifting y a no
   * cruzar el otro extremo; el slider se mueve solo, porque sus índices se derivan de las fechas.
   */
  cambiarFecha(campo: 'desde' | 'hasta', event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!this.fechasDisponibles().length) return;

    const primera = this.primeraFecha();
    const ultima = this.ultimaFecha();
    let valor = input.value;

    if (campo === 'desde') {
      valor = valor || primera; // vaciar el campo = sin límite inferior
      valor = valor < primera ? primera : valor;
      valor = valor > this.fechaHasta() ? this.fechaHasta() : valor;
      this.fechaDesde.set(valor);
    } else {
      valor = valor || ultima;
      valor = valor > ultima ? ultima : valor;
      valor = valor < this.fechaDesde() ? this.fechaDesde() : valor;
      this.fechaHasta.set(valor);
    }

    input.value = valor; // por si el valor se ajustó y la señal no cambió
    this.redibujarTrapecios();
  }

  limpiarFechas(): void {
    this.reiniciarFechas();
    this.redibujarTrapecios();
  }

  /** Extremo izquierdo del slider: no puede pasar al derecho. */
  cambiarSliderDesde(event: Event): void {
    const input = event.target as HTMLInputElement;
    const i = Math.min(Number(input.value), this.indiceHasta());
    input.value = String(i);

    this.fechaDesde.set(this.fechasDisponibles()[i] ?? '');
    this.redibujarTrapecios();
  }

  /** Extremo derecho del slider: no puede pasar al izquierdo. */
  cambiarSliderHasta(event: Event): void {
    const input = event.target as HTMLInputElement;
    const i = Math.max(Number(input.value), this.indiceDesde());
    input.value = String(i);

    this.fechaHasta.set(this.fechasDisponibles()[i] ?? '');
    this.redibujarTrapecios();
  }

  /** Registros del shifting elegido dentro del período desde–hasta. */
  private registrosFiltrados(): RegistroDepositacion[] {
    const desde = this.fechaDesde();
    const hasta = this.fechaHasta();

    return this.registrosDelShifting().filter(r => {
      const fecha = soloFecha(r.fecha);
      if (!fecha) return false; // sin fecha: se excluye al filtrar
      return (!desde || fecha >= desde) && (!hasta || fecha <= hasta);
    });
  }

  private redibujarTrapecios(): void {
    if (!this.mesasPorId.size) return; // aún no cargan las mesas
    this.dibujarTrapecios(this.construirDepositaciones(this.registrosFiltrados()));
  }

  // ═══════════════════════════════════════════
  // TRAPECIOS
  // ═══════════════════════════════════════════

  private dibujarTrapecios(depositaciones: Depositacion[]): void {
    this.capaTrapecios.clearLayers();

    // Mesas ordenadas por código, una sola vez
    const mesasPorCodigo = [...this.mesasPorId.entries()]
      .map(([id, f]) => ({ id, codigo: Number(f.properties.codigo) }))
      .filter(m => Number.isFinite(m.codigo))
      .sort((a, b) => a.codigo - b.codigo);

    const sinMesas: number[] = [];
    const criticos: L.Polygon[] = [];

    for (const d of depositaciones) {
      const ids = mesasPorCodigo
        .filter(m => m.codigo >= d.mesaDesde && m.codigo <= d.mesaHasta)
        .map(m => m.id);

      if (!ids.length) {
        sinMesas.push(d.id);
        continue;
      }

      // Dividir en grupos de máximo MAX_MESAS_POR_POLIGONO
      const secciones: number[][] = [];
      for (let i = 0; i < ids.length; i += MAX_MESAS_POR_POLIGONO) {
        secciones.push(ids.slice(i, i + MAX_MESAS_POR_POLIGONO));
      }

      const critica = this.areasCriticas() && d.ugm24 > UMBRAL_CRITICO_UGM24;

      secciones.forEach(seccion => {
        const latLngs = this.construirTrapecio(seccion, d.posicion, d.altura);
        if (!latLngs) return;

        const poligono = L.polygon(latLngs, {
          color: critica ? COLOR_BORDE_CRITICO : d.color,
          weight: critica ? 4 : 2,
          fillColor: d.color,
          fillOpacity: 0.45,
        })
          .bindPopup(`
            <strong>Depositación ${d.id}</strong><br>
            Fecha: ${d.fecha}<br>
            Rango original: ${d.mesaDesde}–${d.mesaHasta}<br>
            Lugar: ${d.posicion}<br>
            Altura: ${d.altura} m<br>
            UGM mayor: ${d.ugmMayor}<br>
            Valor UGM: ${(d.valorUgmMayor * 100).toFixed(2)}%<br>
            UGM 24: ${(d.ugm24 * 100).toFixed(2)}%
          `)
          .addTo(this.capaTrapecios);

        if (critica) criticos.push(poligono);
      });
    }

    // Bordes rojos por encima de los trapecios vecinos
    criticos.forEach(p => p.bringToFront());

    if (sinMesas.length) {
      console.warn('[TRAPECIOS] Depositaciones sin mesas en el último shifting (gid):', sinMesas);
    }

    // Mantener los trapecios sobre las mesas
    this.map.createPane('trapecios');
    this.map.getPane('trapecios')!.style.zIndex = '450';
  }

  /**
   * Trapecio que parte del borde del grupo de mesas y se extiende `altura` metros:
   * barranco hacia arriba, cordillera hacia abajo.
   */
  private construirTrapecio(
    mesaIds: number[],
    lado: Lado,
    altura: number
  ): L.LatLngTuple[] | null {
    const feats = mesaIds
      .map(id => this.mesasPorId.get(id))
      .filter((f): f is FeaturePosicionMesas => !!f);

    if (!feats.length) return null;

    // Origen local en metros
    const [lng0, lat0] = feats[0].geometry.coordinates[0];
    const mLat = METROS_POR_GRADO_LAT;
    const mLng = METROS_POR_GRADO_LAT * Math.cos((lat0 * Math.PI) / 180);

    const aMetros = ([lng, lat]: number[]) => ({
      x: (lng - lng0) * mLng,
      y: (lat - lat0) * mLat,
    });

    // Eje largo de la primera mesa
    const anillo = feats[0].geometry.coordinates.slice(0, -1).map(aMetros);

    let mejor = { len: 0, dx: 0, dy: 0 };

    for (let i = 0; i < anillo.length; i++) {
      const p = anillo[i];
      const q = anillo[(i + 1) % anillo.length];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const len = Math.hypot(dx, dy);

      if (len > mejor.len) mejor = { len, dx, dy };
    }

    if (mejor.len === 0) return null;

    // Eje principal (u) orientado hacia arriba y su perpendicular (v)
    let u = { x: mejor.dx / mejor.len, y: mejor.dy / mejor.len };
    if (u.y < 0) u = { x: -u.x, y: -u.y };
    const v = { x: -u.y, y: u.x };

    // Proyectar todos los puntos sobre los ejes
    let aMin = Infinity, aMax = -Infinity;
    let bMin = Infinity, bMax = -Infinity;

    for (const f of feats) {
      for (const c of f.geometry.coordinates) {
        const { x, y } = aMetros(c);
        const a = x * u.x + y * u.y;
        const b = x * v.x + y * v.y;

        aMin = Math.min(aMin, a);
        aMax = Math.max(aMax, a);
        bMin = Math.min(bMin, b);
        bMax = Math.max(bMax, b);
      }
    }

    const dir = lado === 'barranco' ? 1 : -1;
    const a0 = lado === 'barranco' ? aMax : aMin;
    const a1 = a0 + dir * altura;

    const bc = (bMin + bMax) / 2;
    const mitadAncha = ((bMax - bMin) / 2) * FACTOR_ANCHO;

    const puntos: [number, number][] = [
      [a0, bMin],
      [a0, bMax],
      [a1, bc + mitadAncha],
      [a1, bc - mitadAncha],
    ];

    // Coordenadas locales → latitud / longitud
    return puntos.map(([a, b]) => {
      const x = a * u.x + b * v.x;
      const y = a * u.y + b * v.y;

      return [lat0 + y / mLat, lng0 + x / mLng] as L.LatLngTuple;
    });
  }
}