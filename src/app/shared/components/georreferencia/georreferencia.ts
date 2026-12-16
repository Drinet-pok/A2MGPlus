import { AfterViewInit, Component, inject, OnDestroy, signal } from '@angular/core';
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
  private temporizadorResize?: ReturnType<typeof setTimeout>;
  private poligonosVisibles = false;
  private rendererMesas = L.canvas({ padding: 0.5 });

  /** Última posición del esparcidor (se guarda para volver a dibujarla al reconstruir el mapa) */
  private posicionEsparcidor: FeaturePosicionEsparcidor | null = null;

  /** Tamaño del contenedor con el que se ajustó el mapa por última vez */
  private tamanoAjuste = { w: 0, h: 0 };

  /** true cuando la vista ya se ajustó a las mesas: recién ahí se muestra el mapa */
  vistaLista = signal(false);

  /** Clave de localStorage con los vértices de la mesa inicial y final del último ajuste */
  private readonly CLAVE_CACHE = 'georreferencia:limites-mesas';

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
    // Si hay límites guardados de una visita anterior, el mapa se construye y ajusta de
    // inmediato, sin esperar la API.
    if (this.leerLimitesGuardados()) this.construirMapa();

    // Marcador del esparcidor
    this.serviceEsparcidor.obtenerUltimaPosicion().subscribe(pos => {
      if (!pos) return;
      this.posicionEsparcidor = pos;
      if (this.map) this.agregarMarcadorEsparcidor(pos);
    });

    // Mesas: todo lo que depende de ellas va aquí dentro, cuando los datos ya llegaron
    this.servicePosicionMesas.obtenerFeaturesMesas().subscribe({
      next: mesas => {
        if (!mesas?.length) return;

        const limitesAntes = JSON.stringify([this.poligonoInicial, this.poligonoFinal]);

        // Mantener las coordenadas originales como un solo anillo.
        if (!this.obtenerLimitesMesas(mesas)) return;

        const limitesCambiaron =
          limitesAntes !== JSON.stringify([this.poligonoInicial, this.poligonoFinal]);

        if (!this.map || limitesCambiaron) {
          // Primer ajuste, o el shifting cambió respecto del guardado: mapa nuevo con la vista correcta
          this.construirMapa();
        } else {
          // La vista ya es la correcta: solo se agregan las mesas
          this.dibujarMesas();
          this.agregarDivisor();
        }
      },
      error: err => {
        console.error('Error cargando mesas', err);
        // Sin datos ni caché: se muestra el mapa en la vista por defecto para no dejarlo vacío
        if (!this.map) this.construirMapa();
      },
    });

    // Si el contenedor cambia de tamaño (ventana, sidebar, tabla expandida), se reconstruye el
    // mapa con el ajuste nuevo. Con espera, para no rehacerlo en cada paso de un redimensionado.
    const contenedor = document.getElementById('map');
    if (!contenedor) return;
    this.resizeObserver = new ResizeObserver(() => {
      clearTimeout(this.temporizadorResize);
      this.temporizadorResize = setTimeout(() => this.alCambiarTamano(contenedor), 150);
    });
    this.resizeObserver.observe(contenedor);
  }

  /**
   * Crea el mapa (o lo vuelve a crear) y lo ajusta a las mesas con un único setView.
   *
   * Nota: con leaflet-rotate, un setView posterior a un cambio de tamaño del contenedor deja
   * los tiles dibujados fuera de la vista. Por eso, en vez de reajustar un mapa existente,
   * se construye uno nuevo: los datos ya están en memoria y los tiles en la caché del navegador.
   */
  private construirMapa(): void {
    const libre = this.MODO_AJUSTE;

    if (this.map) {
      this.map.remove();
      this.marcadorEsparcidor = undefined;
      this.divisor = undefined;
    }
    this.rendererMesas = L.canvas({ padding: 0.5 });

    // Sin center/zoom: Leaflet no carga tiles hasta el primer setView (el del ajuste a las mesas)
    this.map = L.map('map', {
      rotate: true,
      bearing: this.BEARING,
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

    const bounds = L.latLngBounds([-22.594, -69.886], [-22.549, -69.838]);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxNativeZoom: 19,
      maxZoom: 25,
    }).addTo(this.map);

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

    const ajustado = this.ajustarAPoligonos();
    if (!ajustado) {
      // Sin límites (error de la API y sin caché) o contenedor aún sin tamaño: vista por defecto.
      // Si es por el tamaño, el ResizeObserver reconstruye el mapa en cuanto lo tenga.
      this.map.setView(this.CENTRO_DEFECTO, 16, { animate: false });
    }

    if (this.mesasActuales.length) {
      this.dibujarMesas();
      this.agregarDivisor();
    }

    if (this.posicionEsparcidor) this.agregarMarcadorEsparcidor(this.posicionEsparcidor);

    // Se muestra si quedó ajustado, o si no hay límites con qué ajustar (vista por defecto)
    const sinLimites = !this.poligonoInicial.length || !this.poligonoFinal.length;
    this.vistaLista.set(ajustado || sinLimites);
    (window as any).map = this.map;
  }

  /** Reconstruye el mapa si el tamaño del contenedor cambió respecto del último ajuste */
  private alCambiarTamano(contenedor: HTMLElement): void {
    if (!this.map) return;
    const w = contenedor.clientWidth;
    const h = contenedor.clientHeight;
    if (!w || !h) return;
    if (w === this.tamanoAjuste.w && h === this.tamanoAjuste.h) return;

    // En modo libre no se reajusta, para no deshacer el zoom/arrastre del usuario
    if (this.MODO_AJUSTE) {
      this.map.invalidateSize({ animate: false });
      return;
    }
    this.construirMapa();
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
    this.guardarLimites();
    return true;
  }

  /** Guarda los vértices de la mesa inicial y final para ajustar al instante en la próxima carga */
  private guardarLimites(): void {
    try {
      localStorage.setItem(
        this.CLAVE_CACHE,
        JSON.stringify({ inicial: this.poligonoInicial, final: this.poligonoFinal })
      );
    } catch {
      // localStorage no disponible (modo privado, cuota): se ignora
    }
  }

  /** Carga los vértices guardados; devuelve true si hay datos válidos */
  private leerLimitesGuardados(): boolean {
    try {
      const datos = JSON.parse(localStorage.getItem(this.CLAVE_CACHE) ?? 'null');
      const valido = (p: unknown): p is [number, number][] =>
        Array.isArray(p) && p.length >= 4 && p.every(v => Array.isArray(v) && v.length >= 2);

      if (!valido(datos?.inicial) || !valido(datos?.final)) return false;

      this.poligonoInicial = datos.inicial;
      this.poligonoFinal = datos.final;
      return true;
    } catch {
      return false;
    }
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
   * Se llama una sola vez por mapa, recién creado (ver construirMapa).
   * Devuelve false si aún no hay límites o el contenedor no tiene tamaño.
   */
  private ajustarAPoligonos(): boolean {
    if (!this.poligonoInicial.length || !this.poligonoFinal.length) return false; // aún no hay datos

    const el = this.map.getContainer();
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return false; // sin tamaño: el ResizeObserver reconstruye cuando lo tenga

    // 1) Medir los polígonos en píxeles (rotación incluida) a un zoom de referencia.
    //    Se calcula sin mover el mapa, para hacer un único setView.
    const Z_REF = 16;
    const puntos = this.puntosAjuste;
    const centro0 = L.latLngBounds(puntos).getCenter();

    const angulo = (this.BEARING * Math.PI) / 180;
    const cos = Math.cos(angulo);
    const sin = Math.sin(angulo);

    // Proyección a píxeles del mundo y rotación igual a la del panel rotado (CSS rotate, y hacia abajo)
    const px = puntos.map(p => {
      const { x, y } = this.map.project(p, Z_REF);
      return L.point(x * cos - y * sin, x * sin + y * cos);
    });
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

    // 4) Centro de la caja rotada → deshacer la rotación → coordenadas geográficas
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const centro = this.map.unproject(L.point(cx * cos + cy * sin, -cx * sin + cy * cos), Z_REF);

    this.map.setView(centro, zoom, { animate: false });
    this.tamanoAjuste = { w, h };

    if (!this.MODO_AJUSTE) {
      this.map.setMinZoom(zoom);
      this.map.setMaxZoom(zoom);
    } else {
      // Sin forzar el zoom hacia arriba si el ajustado es menor que 14
      this.map.setMinZoom(Math.min(14, zoom));
      this.map.setMaxZoom(22);
    }
    return true;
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
    clearTimeout(this.temporizadorResize);
    this.resizeObserver?.disconnect();
    this.map?.remove();
  }
}