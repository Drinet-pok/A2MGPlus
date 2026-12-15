import { AfterViewInit, Component, inject, OnDestroy } from '@angular/core';
import * as L from 'leaflet';
import 'leaflet-rotate';
import { UltimaPosicionEsparcidorService } from '../../../core/services/ultima-posicion-esparcidor';
import { FeaturePosicionEsparcidor } from '../models/ultima-posicion-esparcidor.model';
import { PosicionMesasService } from '../../../core/services/posicion-mesas';
import { FeaturePosicionMesas } from '../models/posicion-mesas.model';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-georreferencia',
  imports: [],
  templateUrl: './georreferencia.html',
  styleUrl: './georreferencia.scss',
})
export class Georreferencia implements AfterViewInit, OnDestroy {
  private map!: L.Map;
  private marcadorEsparcidor?: L.Marker;
  private capaSecciones = L.featureGroup();
  private divisor?: L.Polygon;
  private resizeObserver?: ResizeObserver;
  private rafId = 0;
  private poligonosVisibles = false;
  private vistaLista = false; // true cuando ya se ajustó la vista al menos una vez
  private rendererMesas = L.canvas({ padding: 0.5 });

  private serviceEsparcidor = inject(UltimaPosicionEsparcidorService);
  private servicePosicionMesas = inject(PosicionMesasService);

  /**
   * true  → mapa libre (drag y zoom fino) + panel de debug.
   * false → mapa bloqueado y ajustado a los polígonos.
   */
  private readonly MODO_AJUSTE = false;

  /** Rotación del mapa (grados) */
  private readonly BEARING = 43;

  /** Separación (metros) antes de la mesa inicial y después de la final */
  private readonly MARGEN_M = 20;

  /** Códigos preferidos para la mesa inicial y final del shifting actual */
  private readonly CODIGO_INICIAL = '1';
  private readonly CODIGO_FINAL = '330';

  /** Grosor del divisor como fracción del largo de la franja */
  private readonly GROSOR_DIVISOR = 0.05;

  private readonly CENTRO_DEFECTO: L.LatLngTuple = [-22.56989970847931, -69.86796584702523];

  private readonly MODO_VISTA: 'ancho' | 'contain' = 'ancho';


  /** Vértices [lng, lat] de la mesa inicial y final (se llenan al cargar la API) */
  private poligonoInicial: [number, number][] = [];
  private poligonoFinal: [number, number][] = [];

  /** Mesas del shifting actual */
  private mesasActuales: FeaturePosicionMesas[] = [];

  /** Vértices (lat, lng) de los polígonos inicial y final */
  private get puntosAjuste(): L.LatLng[] {
    return [...this.poligonoInicial, ...this.poligonoFinal].map(([lng, lat]) =>
      L.latLng(lat, lng)
    );
  }

  ngAfterViewInit() {
    const libre = this.MODO_AJUSTE;

    this.map = L.map('map', {
      rotate: true,
      bearing: this.BEARING,
      center: this.CENTRO_DEFECTO,
      zoom: 16,
      zoomSnap: 0,
      zoomDelta: 0.1,
      minZoom: 0,
      maxZoom: 25,
      dragging: libre,
      scrollWheelZoom: false, // en modo ajuste se usa el handler propio
      doubleClickZoom: false,
      touchZoom: libre,
      boxZoom: false,
      keyboard: false,
      zoomControl: false,
    } as any);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxNativeZoom: 19,
      maxZoom: 25,
    }).addTo(this.map);

    const bounds = L.latLngBounds([-22.594, -69.886], [-22.549, -69.838]);

    L.tileLayer(`${environment.ortofotos}/1/tiles/{z}/{x}/{y}.png`, {
      minZoom: 14,
      maxNativeZoom: 19,
      maxZoom: 25,
      bounds,
    }).addTo(this.map);

    this.agregarBotonPoligonos();

    if (this.MODO_AJUSTE) {
      this.agregarPanelDebug();
      this.activarZoomFino();
    }

    // Marcador del esparcidor
    this.serviceEsparcidor.obtenerUltimaPosicion().subscribe(pos => {
      if (!pos) return;
      this.agregarMarcadorEsparcidor(pos);
    });

    // Mesas: todo lo que depende de ellas va aquí dentro, cuando los datos ya llegaron
    this.servicePosicionMesas.obtenerFeaturesMesas().subscribe({
      next: mesas => {
        if (!mesas?.length) return;

        // Mantener las coordenadas originales como un solo anillo.
        if (!this.obtenerLimitesMesas(mesas)) return;

        this.dibujarMesas();
        this.agregarDivisor();
        this.ajustarAPoligonos();
      },
      error: err => console.error('Error cargando mesas', err),
    });

    const el = this.map.getContainer();
    this.resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(this.rafId);
      this.rafId = requestAnimationFrame(() => {
        this.map.invalidateSize({ animate: false });
        // En modo bloqueado siempre se reajusta; en modo libre solo si aún no se ajustó
        this.resizeObserver = new ResizeObserver(() => {
          cancelAnimationFrame(this.rafId);
          this.rafId = requestAnimationFrame(() => {
            this.map.invalidateSize({ animate: false });
            this.ajustarAPoligonos();
          });
        });
      });
    });
    this.resizeObserver.observe(el);
    if (el.parentElement) this.resizeObserver.observe(el.parentElement);

    (window as any).map = this.map;
  }

  /**
   * Filtra las mesas por el shifting más alto y obtiene la mesa inicial y la final.
   * Usa los códigos '1' y '330'; si no existen, usa el código numérico menor y mayor.
   */
  private obtenerLimitesMesas(mesas: FeaturePosicionMesas[]): boolean {
    const shiftingActual = mesas.reduce(
      (max, m) => Math.max(max, m.properties.shifting),
      -Infinity
    );

    console.log('shiftingActual:', shiftingActual, typeof shiftingActual);
    const delShifting = mesas.filter(m => m.properties.shifting === shiftingActual);
    if (!delShifting.length) return false;

    const codigo = (m: FeaturePosicionMesas) => String(m.properties.codigo).trim();
    const numero = (m: FeaturePosicionMesas) => Number(codigo(m));

    const ordenadas = [...delShifting].sort((a, b) => numero(a) - numero(b));

    const mesaInicial =
      delShifting.find(m => codigo(m) === this.CODIGO_INICIAL) ?? ordenadas[0];
    const mesaFinal =
      delShifting.find(m => codigo(m) === this.CODIGO_FINAL) ?? ordenadas[ordenadas.length - 1];

    if (codigo(mesaInicial) !== this.CODIGO_INICIAL || codigo(mesaFinal) !== this.CODIGO_FINAL) {
      console.warn(
        `No están las mesas ${this.CODIGO_INICIAL} y ${this.CODIGO_FINAL} en el shifting ${shiftingActual}. ` +
        `Se usan ${codigo(mesaInicial)} y ${codigo(mesaFinal)}.`
      );
    }

    // Anillo exterior sin el punto de cierre repetido: 4 vértices [lng, lat]
    const vertices = (f: FeaturePosicionMesas) => f.geometry.coordinates.slice(0, 4);

    this.poligonoInicial = vertices(mesaInicial);
    this.poligonoFinal = vertices(mesaFinal);
    this.mesasActuales = delShifting;
    return true;
  }

  /** Dibuja las mesas reales del shifting actual */
  private dibujarMesas(): void {
    this.capaSecciones.clearLayers();

    const features = this.mesasActuales.map(m => ({
      ...m,
      geometry: {
        ...m.geometry,
        coordinates: [m.geometry.coordinates],
      },
    }));

    const opciones = {
      renderer: this.rendererMesas,
      style: {
        color: '#FBE3D6',
        weight: 1.5,
        fillColor: '#FBE3D6',
        fillOpacity: 0.3,
      },
      onEachFeature: (f: any, layer: L.Layer) =>
        layer.bindPopup(
          `<strong>Mesa ${f.properties.codigo}</strong><br>Shifting: ${f.properties.shifting}`
        ),
    } as L.GeoJSONOptions;

    L.geoJSON({
      type: 'FeatureCollection',
      features,
    } as any, opciones).addTo(this.capaSecciones);

    if (this.poligonosVisibles) {
      this.capaSecciones.addTo(this.map);
    }
  }

  /** Rectángulo delgado que recorre el centro del lado largo, de la mesa inicial a la final */
  private agregarDivisor(): void {
    if (this.divisor) this.map.removeLayer(this.divisor);
    if (this.poligonoInicial.length < 4 || this.poligonoFinal.length < 4) return;

    const [i0, i1] = this.poligonoInicial;
    const [, , f2, f3] = this.poligonoFinal;

    const inicioLng = (i0[0] + i1[0]) / 2;
    const inicioLat = (i0[1] + i1[1]) / 2;
    const finLng = (f3[0] + f2[0]) / 2;
    const finLat = (f3[1] + f2[1]) / 2;

    const offLng = ((i1[0] - i0[0]) * this.GROSOR_DIVISOR) / 2;
    const offLat = ((i1[1] - i0[1]) * this.GROSOR_DIVISOR) / 2;

    const esquinas: L.LatLngTuple[] = [
      [inicioLat - offLat, inicioLng - offLng],
      [inicioLat + offLat, inicioLng + offLng],
      [finLat + offLat, finLng + offLng],
      [finLat - offLat, finLng - offLng],
    ];

    this.divisor = L.polygon(esquinas, {
      renderer: this.rendererMesas,
      color: '#111111',
      weight: 1,
      fillColor: '#B7B7B7',
      fillOpacity: 1,
      interactive: false,
    });

    if (this.poligonosVisibles) this.divisor.addTo(this.map).bringToFront();
  }

  /**
   * Ajusta centro y zoom para que las mesas inicial y final (más MARGEN_M metros
   * por cada extremo) entren en el contenedor, respetando la rotación.
   */
  private ajustarAPoligonos(): void {
    if (!this.poligonoInicial.length || !this.poligonoFinal.length) return; // aún no hay datos

    const el = this.map.getContainer();
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return; // el contenedor aún no tiene tamaño: el ResizeObserver reintenta

    this.map.invalidateSize({ animate: false });
    this.map.setMinZoom(0);
    this.map.setMaxZoom(25);

    // 1) Medir los polígonos en píxeles de pantalla (rotación incluida) a un zoom de referencia
    const Z_REF = 16;
    const puntos = this.puntosAjuste;
    const centro0 = L.latLngBounds(puntos).getCenter();
    this.map.setView(centro0, Z_REF, { animate: false });

    const px = puntos.map(p => this.map.latLngToContainerPoint(p));
    const xs = px.map(p => p.x);
    const ys = px.map(p => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    // 2) Margen en metros → píxeles al zoom de referencia
    const metrosPorPx =
      (156543.03392 * Math.cos((centro0.lat * Math.PI) / 180)) / Math.pow(2, Z_REF);
    const margenPx = this.MARGEN_M / metrosPorPx;

    // 3) Zoom según el modo
    const anchoNecesario = maxX - minX + 2 * margenPx;
    let escala = w / anchoNecesario;

    if (this.MODO_VISTA === 'contain') {
      const altoNecesario = maxY - minY + 2 * margenPx;
      escala = Math.min(escala, h / altoNecesario);
    }

    const zoom = Z_REF + Math.log2(escala);

    // 4) Centrar en la caja de los polígonos
    const centro = this.map.containerPointToLatLng(
      L.point((minX + maxX) / 2, (minY + maxY) / 2)
    );
    this.map.setView(centro, zoom, { animate: false });
    this.vistaLista = true;

    if (!this.MODO_AJUSTE) {
      this.map.setMinZoom(zoom);
      this.map.setMaxZoom(zoom);
    } else {
      // Sin forzar el zoom hacia arriba si el ajustado es menor que 14
      this.map.setMinZoom(Math.min(14, zoom));
      this.map.setMaxZoom(22);
    }
  }

  /** Botón para mostrar/ocultar los polígonos (mesas y divisor) */
  private agregarBotonPoligonos(): void {
    const Boton = L.Control.extend({
      onAdd: () => {
        const btn = L.DomUtil.create('button');
        btn.type = 'button';
        btn.style.cssText =
          'background:#fff;border:1px solid #333;border-radius:4px;padding:6px 10px;' +
          'font:12px sans-serif;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.3)';
        const pintar = () => {
          btn.textContent = this.poligonosVisibles ? '-' : '+';
        };
        pintar();

        L.DomEvent.disableClickPropagation(btn);
        L.DomEvent.on(btn, 'click', () => {
          this.alternarPoligonos();
          pintar();
        });
        return btn;
      },
    });
    new Boton({ position: 'topleft' }).addTo(this.map);
  }

  private alternarPoligonos(): void {
    this.poligonosVisibles = !this.poligonosVisibles;

    if (this.poligonosVisibles) {
      this.capaSecciones.addTo(this.map);
      this.divisor?.addTo(this.map).bringToFront();
    } else {
      this.map.removeLayer(this.capaSecciones);
      if (this.divisor) this.map.removeLayer(this.divisor);
    }
  }

  /** Zoom de rueda con paso fijo (solo modo ajuste) */
  private activarZoomFino(): void {
    const PASO = 0.05;
    this.map.getContainer().addEventListener(
      'wheel',
      (e: WheelEvent) => {
        e.preventDefault();
        const nuevo = this.map.getZoom() + (e.deltaY < 0 ? PASO : -PASO);
        this.map.setZoom(nuevo, { animate: false });
      },
      { passive: false }
    );
  }

  /** Panel temporal con centro, zoom, bearing y tamaño del contenedor */
  private agregarPanelDebug(): void {
    const Debug = L.Control.extend({
      onAdd: () => {
        const div = L.DomUtil.create('div');
        div.style.cssText =
          'background:#fff;padding:6px 10px;font:12px monospace;border:1px solid #333;user-select:all';
        const actualizar = () => {
          const c = this.map.getCenter();
          const el = this.map.getContainer();
          div.innerHTML =
            `lat: ${c.lat.toFixed(6)}<br>` +
            `lng: ${c.lng.toFixed(6)}<br>` +
            `zoom: ${this.map.getZoom().toFixed(2)}<br>` +
            `bearing: ${(this.map as any).getBearing().toFixed(1)}<br>` +
            `tamaño: ${el.clientWidth} x ${el.clientHeight}`;
        };
        this.map.on('move zoom rotate resize', actualizar);
        actualizar();
        return div;
      },
    });
    new Debug({ position: 'topright' }).addTo(this.map);
  }

  private agregarMarcadorEsparcidor(feature: FeaturePosicionEsparcidor): void {
    const [longitud, latitud, cota] = feature.geometry.coordinates;
    const { mesa_codigo, fecha, shifting } = feature.properties;

    const icono = L.icon({
      iconUrl: 'esparcidor.svg',
      iconSize: [60, 60],
      iconAnchor: [20, 50],
      popupAnchor: [0, -20],
    });

    // Si ya existe, lo quitamos para no duplicar marcadores
    this.marcadorEsparcidor?.remove();

    this.marcadorEsparcidor = L.marker([latitud, longitud], { icon: icono })
      .addTo(this.map)
      .bindPopup(`
        <strong>Mesa ${mesa_codigo}</strong><br>
        Cota: ${cota} m<br>
        Shifting: ${shifting}<br>
        Fecha: ${new Date(fecha).toLocaleString('es-CL')}
      `);
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.map?.remove();
  }
}