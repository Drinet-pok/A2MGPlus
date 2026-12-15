import { Component, computed, inject, signal } from '@angular/core';
import { InfoDiaria } from '../../../shared/components/info-diaria/info-diaria';
import { UltimaDepositacionService } from './ultima-depositacion/services/ultima-depositacion';
import { UltimaDepositacion } from './ultima-depositacion/ultima-depositacion';
import { Humedad } from './humedad/humedad'
import { Georreferencia } from '../../../shared/components/georreferencia/georreferencia';
import { Grietas } from '../../../shared/components/models/grietas.models';
import { UltimaPosicionEsparcidorService } from '../../../core/services/ultima-posicion-esparcidor';
import { FeaturePosicionEsparcidor } from '../../../shared/components/models/ultima-posicion-esparcidor.model';

const MESAS_POR_BLOQUE = 10;
const BLOQUES_POR_LUGAR = 330 / MESAS_POR_BLOQUE;
const TOTAL_BLOQUES = BLOQUES_POR_LUGAR * 2 + 1; // 67: el último es el bloque especial
const MESA_GIRO = 331; //La mesa de giro es la 331, que se considera un bloque especial (último índice)

type vistaOpertiva = 'depositacion' | 'nivelFreatico' | 'humedad';


@Component({
  selector: 'app-variables-operativas',
  imports: [InfoDiaria, UltimaDepositacion, Georreferencia, Humedad],
  templateUrl: './variables-operativas.html',
  styleUrl: './variables-operativas.scss',
})
export class VariablesOperativas {

  private ultimaDepositacionService = inject(UltimaDepositacionService);
  private esparcidorService = inject(UltimaPosicionEsparcidorService);

  expandido = signal(true);

  vistaActual = signal<vistaOpertiva>('depositacion');

  cambiarVista(vista: vistaOpertiva) {
    this.vistaActual.set(vista);
  }

  ultimaPosicionEsparcidorUnico = signal<FeaturePosicionEsparcidor | null>(null);
  cargandoUltimaPosicionEsparcidorUnico = signal(true);

  // <-- Se calcula en que bloque/sección se esta actualmente -->>
  bloqueActual = computed<number | null>(() => {
    const esp = this.ultimaPosicionEsparcidorUnico();

    if (!esp) return null;

    const indice = Math.min(
      BLOQUES_POR_LUGAR - 1,
      Math.max(0, Math.ceil(esp.properties.mesa_gid / MESAS_POR_BLOQUE) - 1)
    );

    const offset = esp.properties.lugar === 'Barranco' ? 0 : BLOQUES_POR_LUGAR;

    return indice + 1 + offset;
  });
  // <-- Se calcula en que bloque/sección se esta actualmente -->>

  // <-- Se obtiene el bloque seleccionado, si no hay uno se toma el bloque actual que es donde esta el esparcidor -->>
  bloqueSeleccionado = signal<number | null>(null);
  bloqueActivo = computed<number | null>(
    () => this.bloqueSeleccionado() ?? this.bloqueActual()
  );
  // <-- Se obtiene el bloque seleccionado, si no hay uno se toma el bloque actual que es donde esta el esparcidor -->>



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

  grietas = signal<Grietas[]>([]);

  grietasSemana = computed(() =>
    this.grietas().filter(g => Math.abs(this.calcularDias(g.fecha)) <= 7)
  );

  grietasPorBloque = computed(() => {
    const bloques: number[] = new Array(TOTAL_BLOQUES).fill(0);

    for (const g of this.grietasSemana()) {
      // Bloque especial (último índice)
      if (g.mesa === MESA_GIRO) {
        bloques[TOTAL_BLOQUES - 1] = 1;
        continue;
      }

      if (!(g.mesa >= 1 && g.mesa < MESA_GIRO)) continue;
      const columna = Math.ceil(g.mesa / MESAS_POR_BLOQUE) - 1;

      // mismo orden que la grilla de CondicionMesas: barranco arriba (0), cordillera abajo (1)
      const lugar = (g.lugar ?? '').toLowerCase();
      let fila: number;
      if (lugar === 'barranco') fila = 0;
      else if (lugar === 'cordillera') fila = 1;
      else continue;

      bloques[fila * BLOQUES_POR_LUGAR + columna] = 1;
    }

    return bloques;
  });


  ngOnInit() {
    this.esparcidorService.obtenerUltimaPosicion().subscribe({
      next: (datos) => {
        this.ultimaPosicionEsparcidorUnico.set(datos);
        this.cargandoUltimaPosicionEsparcidorUnico.set(false);

      },
      error: () => this.cargandoUltimaPosicionEsparcidorUnico.set(false)
    });

    this.ultimaDepositacionService.obtenerGrietas().subscribe({
      next: (datos) => this.grietas.set(datos),
    });

    this.esparcidorService.obtenerUltimaPosicion().subscribe({
      next: (feature) => {
        console.log('Última posición del esparcidor:', feature);
        this.ultimaPosicionEsparcidorUnico.set(feature);
      },
      error: (err) => console.error('Error al obtener última posición', err),
    });
  }

}
