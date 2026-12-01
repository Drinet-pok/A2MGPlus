import { AfterViewInit, Component, inject, OnDestroy } from '@angular/core';
import * as L from 'leaflet';
import 'leaflet-rotate';
import { PosicionEsparcidor } from '../../../features/variables-operativas/ultima-depositacion/models/posicion-esparcidor.model';
import { UltimaDepositacionService } from '../../../features/variables-operativas/ultima-depositacion/services/ultima-depositacion';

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
  private poligonosVisibles = true;

  private service = inject(UltimaDepositacionService);

  /**
   * true  → mapa libre (drag y zoom fino) + panel de debug.
   * false → mapa bloqueado y ajustado a los polígonos.
   */
  private readonly MODO_AJUSTE = true;

  /** Rotación del mapa (grados) */
  private readonly BEARING = 43;

  /** Separación (metros) entre los polígonos inicial/final y el borde del contenedor */
  private readonly MARGEN_M = 20;

  private readonly TOTAL_FRANJAS = 330;
  private readonly FRANJAS_POR_SECCION = 10;

  // Grosor del divisor como fracción del largo de la franja
  private readonly GROSOR_DIVISOR = 0.05;

  // Franja inicial en formato GeoJSON [lng, lat]
  private readonly poligonoInicial: [number, number][] = [
    [-69.876895, -22.5769123],
    [-69.8755236, -22.5782799],
    [-69.8754702, -22.5782337],
    [-69.8768416, -22.5768662],
    [-69.876895, -22.5769123],
  ];

  // Franja final en formato GeoJSON [lng, lat]
  private readonly poligonoFinal: [number, number][] = [
    [-69.8593301, -22.5617239],
    [-69.8579586, -22.5630913],
    [-69.8579052, -22.5630451],
    [-69.8592767, -22.5616777],
    [-69.8593301, -22.5617239],
  ];

  private readonly colores = ['#FBE3D6', '#FBE3D6'];

  /** Vértices (lat, lng) de los polígonos inicial y final, sin el punto de cierre repetido */
  private get puntosAjuste(): L.LatLng[] {
    return [...this.poligonoInicial.slice(0, 4), ...this.poligonoFinal.slice(0, 4)].map(
      ([lng, lat]) => L.latLng(lat, lng)
    );
  }

  ngAfterViewInit() {
    const libre = this.MODO_AJUSTE;
    const centroInicial = L.latLngBounds(this.puntosAjuste).getCenter();

    this.map = L.map('map', {
      rotate: true,
      bearing: this.BEARING,
      center: centroInicial,
      zoom: 16,
      zoomSnap: 0,
      zoomDelta: 0.1,
      minZoom: libre ? 14 : 0,
      maxZoom: libre ? 22 : 25,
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

    L.tileLayer('http://10.10.10.238:9955/consultas/raster/tiles/{z}/{x}/{y}.png', {
      minZoom: 14,
      maxNativeZoom: 19, // las teselas existen de 14 a 19; por encima se escalan
      maxZoom: 25,
      bounds: bounds,
    }).addTo(this.map);

    this.agregarSecciones();
    this.agregarDivisor();
    this.agregarBotonPoligonos();

    this.service.obtenerPosiciones().subscribe(lista => {
      const ultima = lista.reduce((a, b) =>
        new Date(b.fecha).getTime() > new Date(a.fecha).getTime() ? b : a
      );
      this.agregarMarcadorEsparcidor(ultima);
    });

    if (this.MODO_AJUSTE) {
      this.agregarPanelDebug();
      this.activarZoomFino();
    }

    const el = this.map.getContainer();
    this.resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(this.rafId);
      this.rafId = requestAnimationFrame(() => {
        if (this.MODO_AJUSTE) {
          this.map.invalidateSize({ animate: false }); // actualiza el panel
        } else {
          this.ajustarAPoligonos();
        }
      });
    });
    this.resizeObserver.observe(el);
    if (el.parentElement) this.resizeObserver.observe(el.parentElement);

    this.ajustarAPoligonos();

    (window as any).map = this.map;
  }

  /**
   * Ajusta centro y zoom para que los polígonos inicial y final (más MARGEN_M metros
   * por cada lado) entren exactos en el contenedor, respetando la rotación.
   * En modo bloqueado además fija el zoom.
   */
  private ajustarAPoligonos(): void {
    const el = this.map.getContainer();
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;

    this.map.invalidateSize({ animate: false });
    this.map.setMinZoom(0);
    this.map.setMaxZoom(25);

    // 1) Zoom de referencia para medir en píxeles de pantalla (ya rotados)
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

    // 2) Margen de metros → píxeles al zoom de referencia
    const metrosPorPx =
      (156543.03392 * Math.cos((centro0.lat * Math.PI) / 180)) / Math.pow(2, Z_REF);
    const margenPx = this.MARGEN_M / metrosPorPx;

    const anchoNecesario = maxX - minX + 2 * margenPx;
    const altoNecesario = maxY - minY + 2 * margenPx;

    // 3) Escala para que todo entre en el contenedor, y zoom resultante
    const escala = Math.min(w / anchoNecesario, h / altoNecesario);
    const zoom = Z_REF + Math.log2(escala);

    // 4) Centro de la caja (en pantalla) convertido a coordenadas
    const centro = this.map.containerPointToLatLng(
      L.point((minX + maxX) / 2, (minY + maxY) / 2)
    );

    this.map.setView(centro, zoom, { animate: false });

    if (!this.MODO_AJUSTE) {
      this.map.setMinZoom(zoom);
      this.map.setMaxZoom(zoom);
    } else {
      this.map.setMinZoom(14);
      this.map.setMaxZoom(22);
    }
  }

  /** Botón para mostrar/ocultar los polígonos (secciones y divisor) */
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

  /** Paso de desplazamiento entre una franja y la siguiente */
  private get paso(): { lng: number; lat: number } {
    const n = this.TOTAL_FRANJAS;
    return {
      lng: (this.poligonoFinal[0][0] - this.poligonoInicial[0][0]) / (n - 1),
      lat: (this.poligonoFinal[0][1] - this.poligonoInicial[0][1]) / (n - 1),
    };
  }

  /** Genera 33 secciones de 10 franjas cada una. */
  private agregarSecciones(): void {
    const n = this.TOTAL_FRANJAS;
    const k = this.FRANJAS_POR_SECCION;
    const totalSecciones = n / k; // 33

    const { lng: pasoLng, lat: pasoLat } = this.paso;
    const [p0, p1, p2, p3] = this.poligonoInicial;

    const renderer = L.canvas({ padding: 0.5 });

    const desplazar = ([lng, lat]: [number, number], franja: number): L.LatLngTuple => [
      lat + pasoLat * franja,
      lng + pasoLng * franja,
    ];

    for (let s = 0; s < totalSecciones; s++) {
      const primera = s * k;
      const ultima = primera + k - 1;

      const latLngs: L.LatLngTuple[] = [
        desplazar(p0, primera),
        desplazar(p1, primera),
        desplazar(p2, ultima),
        desplazar(p3, ultima),
      ];

      const color = this.colores[s % this.colores.length];

      L.polygon(latLngs, {
        renderer,
        color,
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.3,
      })
        .bindPopup(
          `<strong>Sección ${s + 1}</strong><br>Franjas ${primera + 1} a ${ultima + 1}`
        )
        .addTo(this.capaSecciones);
    }

    this.capaSecciones.addTo(this.map);
  }

  /**
   * Rectángulo delgado que recorre el centro del lado largo de las franjas,
   * desde la franja 1 hasta la 330, separando cada sección en parte superior e inferior.
   */
  private agregarDivisor(): void {
    const { lng: pasoLng, lat: pasoLat } = this.paso;
    const [p0, p1, p2, p3] = this.poligonoInicial;
    const ultimaFranja = this.TOTAL_FRANJAS - 1;

    const inicioLng = (p0[0] + p1[0]) / 2;
    const inicioLat = (p0[1] + p1[1]) / 2;

    const finLng = (p3[0] + p2[0]) / 2 + pasoLng * ultimaFranja;
    const finLat = (p3[1] + p2[1]) / 2 + pasoLat * ultimaFranja;

    const offLng = ((p1[0] - p0[0]) * this.GROSOR_DIVISOR) / 2;
    const offLat = ((p1[1] - p0[1]) * this.GROSOR_DIVISOR) / 2;

    const esquinas: L.LatLngTuple[] = [
      [inicioLat - offLat, inicioLng - offLng],
      [inicioLat + offLat, inicioLng + offLng],
      [finLat + offLat, finLng + offLng],
      [finLat - offLat, finLng - offLng],
    ];

    this.divisor = L.polygon(esquinas, {
      renderer: L.canvas({ padding: 0.5 }),
      color: '#111111',
      weight: 1,
      fillColor: '#B7B7B7',
      fillOpacity: 1,
      interactive: false,
    }).addTo(this.map);

    this.divisor.bringToFront();
  }

  private agregarMarcadorEsparcidor(pos: PosicionEsparcidor): void {
    const icono = L.icon({
      iconUrl: 'esparcidor.svg',
      iconSize: [60, 60],
      iconAnchor: [20, 50],
      popupAnchor: [0, -20],
    });

    this.marcadorEsparcidor = L.marker([pos.latitud, pos.longitud], { icon: icono })
      .addTo(this.map)
      .bindPopup(`
        <strong>Mesa ${pos.mesa}</strong><br>
        Lugar: ${pos.lugar}<br>
        Cota: ${pos.cota} m<br>
        Fecha: ${new Date(pos.fecha).toLocaleString('es-CL')}
      `);
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.map?.remove();
  }
}