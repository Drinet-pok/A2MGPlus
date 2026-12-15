import { AfterViewInit, Component, DestroyRef, ElementRef, inject, OnDestroy, signal, ViewChild, } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import L from 'leaflet';
import 'leaflet-rotate';

import { InfoDiaria } from '../../../shared/components/info-diaria/info-diaria';
import { PosicionMesasService } from '../../../core/services/posicion-mesas';
import { UltimaDepositacionService } from '../variables-operativas/ultima-depositacion/services/ultima-depositacion';
import { FeaturePosicionMesas } from '../../../shared/components/models/posicion-mesas.model';
import { RegistroDepositacion } from '../../../shared/components/models/registro-depositacion.model';
import { environment } from '../../../../environments/environment';

// ─────────────────────────────────────────────
// Tipos
// ─────────────────────────────────────────────

type Lado = 'barranco' | 'cordillera';

interface Ortofoto {
  id: number;
  nombre: string;
}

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
  fecha: string;
}

type Punto = { x: number; y: number };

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

const UGM_COLORES = [
  { tipo: '10', campo: 'ugm_10', color: '#e77d78' },
  { tipo: '20', campo: 'ugm_20', color: '#f1d05d' },
  { tipo: '21', campo: 'ugm_21', color: '#d1d1d1' },
  { tipo: '24', campo: 'ugm_24', color: '#d66c9d' },
  { tipo: '30', campo: 'ugm_30', color: '#6592c0' },
  { tipo: '40', campo: 'ugm_40', color: '#77b58a' },
] as const;

const METROS_POR_GRADO_LAT = 111320;

// ─────────────────────────────────────────────

@Component({
  selector: 'app-composicion-mesas',
  imports: [InfoDiaria],
  templateUrl: './composicion-mesas.html',
  styleUrl: './composicion-mesas.scss',
})
export class ComposicionMesas implements AfterViewInit, OnDestroy {

  @ViewChild('mapa', { static: true })
  private mapaEl!: ElementRef<HTMLDivElement>;

  // Dependencias
  private posicionMesasService = inject(PosicionMesasService);
  private depositacionService = inject(UltimaDepositacionService);
  private destroyRef = inject(DestroyRef);

  // Configuración fija
  private readonly URL_ORTOFOTOS = environment.ortofotos;

  private readonly BOUNDS = L.latLngBounds(
    [-22.594, -69.886],
    [-22.549, -69.838]
  );

  readonly ortofotos: Ortofoto[] = Array.from({ length: 30 }, (_, i) => ({
    id: i + 1,
    nombre: `Ortofoto ${i + 1}`,
  }));

  // Estado para el template
  expandido = signal(true);
  ortofotoSeleccionada = 1;

  readonly urlPlantilla = signal('');
  readonly ultimaTesela = signal('(aún no se pide ninguna)');
  readonly teselasOk = signal(0);
  readonly teselasError = signal(0);
  readonly ortofotoVisible = signal(true);

  readonly mesasVisibles = signal(true);
  readonly depositacionesVisibles = signal(true);

  private registros: RegistroDepositacion[] = [];
  readonly fechaDesde = signal('');   // ← agregar
  readonly fechaHasta = signal('');   // ← agregar

  readonly fechasDisponibles = signal<string[]>([]);   // únicas y ordenadas
  readonly posicionSlider = signal(0);

  // Mapa y capas
  private map!: L.Map;
  private capaOrtofoto?: L.TileLayer;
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
      bearing: 43,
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

    this.cargarOrtofoto(this.ortofotoSeleccionada);
    this.cargarDatos();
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

  cambiarOrtofoto(event: Event): void {
    const id = Number((event.target as HTMLSelectElement).value);
    this.ortofotoSeleccionada = id;
    this.cargarOrtofoto(id);
  }

  // ═══════════════════════════════════════════
  // ORTOFOTOS
  // ═══════════════════════════════════════════

  private cargarOrtofoto(id: number): void {
    if (this.capaOrtofoto) {
      this.map.removeLayer(this.capaOrtofoto);
    }

    const url = `${this.URL_ORTOFOTOS}/${id}/tiles/{z}/{x}/{y}.png`;

    this.urlPlantilla.set(url);
    this.ultimaTesela.set('(esperando teselas...)');
    this.teselasOk.set(0);
    this.teselasError.set(0);

    this.capaOrtofoto = L.tileLayer(url, {
      minZoom: 14,
      maxZoom: 22,
      maxNativeZoom: 20,
      bounds: this.BOUNDS,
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
  // CARGA DE DATOS (mesas + depositaciones)
  // ═══════════════════════════════════════════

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
          this.registros = registros;
          const fechas = [...new Set(
            registros.map(r => String((r as any).fecha ?? '').slice(0, 10)).filter(Boolean)
          )].sort();

          this.fechasDisponibles.set(fechas);
          this.posicionSlider.set(Math.max(0, fechas.length - 1));
          this.redibujarTrapecios();
        },
        error: err => console.error('[MAPA] Error al cargar datos:', err),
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

  /** Mesas individuales (MESAS_POR_SECCION = 1) o secciones de N mesas. */
  private construirGeoJsonMesas(mesas: FeaturePosicionMesas[]): any {
    const cantidad = Math.max(1, Math.floor(MESAS_POR_SECCION));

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

  cambiarFecha(campo: 'desde' | 'hasta', event: Event): void {
    const valor = (event.target as HTMLInputElement).value;

    if (campo === 'desde') {
      this.fechaDesde.set(valor);
    } else {
      this.fechaHasta.set(valor);

      // mover el deslizador a la última fecha disponible <= valor
      const fechas = this.fechasDisponibles();
      const idx = valor ? fechas.filter(f => f <= valor).length - 1 : fechas.length - 1;
      this.posicionSlider.set(Math.max(0, idx));
    }

    this.redibujarTrapecios();
  }

  limpiarFechas(): void {
    this.fechaDesde.set('');
    this.fechaHasta.set('');
    this.posicionSlider.set(Math.max(0, this.fechasDisponibles().length - 1));
    this.redibujarTrapecios();
  }

  private registrosFiltrados(): RegistroDepositacion[] {
    const desde = this.fechaDesde();
    const hasta = this.fechaHasta();

    if (!desde && !hasta) return this.registros;

    return this.registros.filter(r => {
      const fecha = String((r as any).fecha ?? '').slice(0, 10);
      if (!fecha) return false; // sin fecha: se excluye al filtrar
      return (!desde || fecha >= desde) && (!hasta || fecha <= hasta);
    });
  }

  private redibujarTrapecios(): void {
    if (!this.mesasPorId.size) return; // aún no cargan las mesas
    this.dibujarTrapecios(this.construirDepositaciones(this.registrosFiltrados()));
  }



  cambiarSlider(event: Event): void {
    const i = Number((event.target as HTMLInputElement).value);
    const fechas = this.fechasDisponibles();

    this.posicionSlider.set(i);
    this.fechaHasta.set(i >= fechas.length - 1 ? '' : fechas[i]);

    this.redibujarTrapecios();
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

      secciones.forEach((seccion, index) => {
        const latLngs = this.construirTrapecio(seccion, d.posicion, d.altura);
        if (!latLngs) return;

        L.polygon(latLngs, {
          color: d.color,
          weight: 2,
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
            Valor UGM: ${(d.valorUgmMayor * 100).toFixed(2)}%
          `)
          .addTo(this.capaTrapecios);
      });
    }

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