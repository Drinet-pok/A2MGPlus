import { AfterViewInit, Component, ElementRef, OnDestroy, signal, ViewChild } from '@angular/core';
import { InfoDiaria } from '../../../shared/components/info-diaria/info-diaria'
import L from 'leaflet';

interface Ortofoto {id: number;nombre: string;}

@Component({
  selector: 'app-composicion-mesas',
  imports: [InfoDiaria],
  templateUrl: './composicion-mesas.html',
  styleUrl: './composicion-mesas.scss',
})
export class ComposicionMesas implements AfterViewInit, OnDestroy {
  @ViewChild('mapa', { static: true }) private mapaEl!: ElementRef<HTMLDivElement>;

  expandido = signal(true);

  expandirHerramientas(){
    this.expandido.update(valor => !valor);
  }

  private map!: L.Map;
  private capaOrtofoto?: L.TileLayer;
  private resizeObserver?: ResizeObserver;

  /** La URL final es {base}/{id}/tiles/{z}/{x}/{y}.png */
  private readonly URL_ORTOFOTOS = 'http://10.10.10.238:9955/consultas/rasters';

  private readonly BOUNDS = L.latLngBounds([-22.594, -69.886], [-22.549, -69.838]);

  readonly ortofotos: Ortofoto[] = Array.from({ length: 30 }, (_, i) => ({
    id: i + 1,
    nombre: `Ortofoto ${i + 1}`,
  }));

  ortofotoSeleccionada = 2;

  // Datos para mostrar en pantalla
  readonly urlPlantilla = signal('');
  readonly ultimaTesela = signal('(aún no se pide ninguna)');
  readonly teselasOk = signal(0);
  readonly teselasError = signal(0);

  private urlOrtofoto(id: number): string {
    return `${this.URL_ORTOFOTOS}/${id}/tiles/{z}/{x}/{y}.png`;
  }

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

    this.cargarOrtofoto(this.ortofotoSeleccionada);

    //this.resizeObserver = new ResizeObserver(() => this.map.invalidateSize({ animate: false }));
    //this.resizeObserver.observe(this.mapaEl.nativeElement);
    //setTimeout(() => this.map.invalidateSize({ animate: false }), 0);

    (window as any).map = this.map;
  }

  private cargarOrtofoto(id: number): void {
    if (this.capaOrtofoto) {
      this.map.removeLayer(this.capaOrtofoto);
    }

    const url = this.urlOrtofoto(id);
    this.urlPlantilla.set(url);
    this.ultimaTesela.set('(esperando teselas...)');
    this.teselasOk.set(0);
    this.teselasError.set(0);

    this.capaOrtofoto = L.tileLayer(url, {
      minZoom: 14,
      maxZoom: 22,
      maxNativeZoom: 20,
      bounds: this.BOUNDS,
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

  cambiarOrtofoto(event: Event): void {
    const id = Number((event.target as HTMLSelectElement).value);
    this.ortofotoSeleccionada = id;
    this.cargarOrtofoto(id);
  }

  ngOnDestroy() {
    this.resizeObserver?.disconnect();
    this.map?.remove();
  }
}
