import { AfterViewInit, Component, ElementRef, inject, OnDestroy, ViewChild, signal } from '@angular/core';
import * as L from 'leaflet';
import { InfoOrtofotosService } from '../../core/services/info-ortofotos';
import { InfoOrtofoto } from '../../shared/components/models/info-ortofotos.model';
import { SelectorOrtofotos } from '../../shared/components/selector-ortofotos/selector-ortofotos';

@Component({
  selector: 'app-vista-aerea',
  imports: [SelectorOrtofotos],
  templateUrl: './vista-aerea.html',
  styleUrl: './vista-aerea.scss',
})
export class VistaAerea implements AfterViewInit, OnDestroy {
  @ViewChild('mapa', { static: true }) private mapaEl!: ElementRef<HTMLDivElement>;

  private map!: L.Map;
  private capaOrtofoto?: L.TileLayer;
  private resizeObserver?: ResizeObserver;
  private infoOrtofotosService = inject(InfoOrtofotosService);

  /** Ortofoto elegida en el selector antes de que exista el mapa; se carga en ngAfterViewInit. */
  private ortofotoPendiente?: InfoOrtofoto;

  // Datos para mostrar en pantalla
  readonly urlPlantilla = signal('');
  readonly ultimaTesela = signal('(aún no se pide ninguna)');
  readonly teselasOk = signal(0);
  readonly teselasError = signal(0);

  ngAfterViewInit() {
    this.map = L.map(this.mapaEl.nativeElement).setView(
      [-22.56224674938022, -69.85837921500206],
      19
    );

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxNativeZoom: 19,
      maxZoom: 22,
    }).addTo(this.map);

    if (this.ortofotoPendiente) {
      this.cargarOrtofoto(this.ortofotoPendiente);
      this.ortofotoPendiente = undefined;
    }

    this.resizeObserver = new ResizeObserver(() => this.map.invalidateSize({ animate: false }));
    this.resizeObserver.observe(this.mapaEl.nativeElement);
    setTimeout(() => this.map.invalidateSize({ animate: false }), 0);

    (window as any).map = this.map;
  }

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
    });

    // URL real de cada tesela que se pide
    this.capaOrtofoto.on('tileloadstart', (e: any) => this.ultimaTesela.set(e.tile?.src ?? ''));
    this.capaOrtofoto.on('tileload', () => this.teselasOk.update(n => n + 1));
    this.capaOrtofoto.on('tileerror', (e: any) => {
      this.teselasError.update(n => n + 1);
      this.ultimaTesela.set(`ERROR: ${e.tile?.src ?? ''}`);
    });

    this.capaOrtofoto.addTo(this.map);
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

  ngOnDestroy() {
    this.resizeObserver?.disconnect();
    this.map?.remove();
  }
}