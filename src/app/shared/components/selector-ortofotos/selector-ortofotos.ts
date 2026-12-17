import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { InfoOrtofotosService } from '../../../core/services/info-ortofotos';
import { InfoOrtofoto } from '../models/info-ortofotos.model';
import {
  etiquetaSemana,
  NOMBRES_MESES,
  nombreOrtofoto,
  PartesFecha,
  partesFecha,
} from '../utils/fechas-ortofotos';

/** Ortofoto con su fecha ya descompuesta (hora de la faena) y su nombre visible. */
interface OrtofotoFechada {
  info: InfoOrtofoto;
  partes: PartesFecha;
  nombre: string;
  tiempo: number;
}

/**
 * Selector de ortofotos en cascada: año → mes → semana → ortofoto.
 * Así solo se listan las ~10–14 ortofotos de una semana (2 diarias), no el histórico completo.
 *
 * El año, el mes y la semana se deducen siempre de la ortofoto seleccionada: al cambiar un filtro
 * se elige la ortofoto más reciente que cumpla con él, de modo que el mapa siempre muestra
 * una ortofoto de la lista. Al cargar se elige la más reciente de todas.
 */
@Component({
  selector: 'app-selector-ortofotos',
  imports: [],
  templateUrl: './selector-ortofotos.html',
  styleUrl: './selector-ortofotos.scss',
})
export class SelectorOrtofotos implements OnInit {
  private service = inject(InfoOrtofotosService);
  private destroyRef = inject(DestroyRef);

  /** Deshabilita los controles (p. ej. cuando la capa de ortofoto está oculta). */
  readonly deshabilitado = input(false);

  /** Se emite al cargar (la más reciente) y cada vez que cambia la ortofoto elegida. */
  readonly ortofotoCambiada = output<InfoOrtofoto>();

  readonly cargando = signal(true);
  readonly error = signal(false);

  /** Todas las ortofotos con fecha válida, de la más antigua a la más reciente. */
  private readonly ortofotos = signal<OrtofotoFechada[]>([]);
  private readonly seleccionada = signal<OrtofotoFechada | null>(null);

  readonly gidSeleccionado = computed(() => this.seleccionada()?.info.gid ?? null);
  readonly anio = computed(() => this.seleccionada()?.partes.anio ?? null);
  readonly mes = computed(() => this.seleccionada()?.partes.mes ?? null);
  readonly semana = computed(() => this.seleccionada()?.partes.semana ?? null);

  /** Años con ortofotos, el más reciente primero. */
  readonly anios = computed(() =>
    [...new Set(this.ortofotos().map((o) => o.partes.anio))].sort((a, b) => b - a),
  );

  /** Meses con ortofotos en el año elegido, en orden de calendario. */
  readonly meses = computed(() => {
    const anio = this.anio();
    const numeros = new Set(
      this.ortofotos()
        .filter((o) => o.partes.anio === anio)
        .map((o) => o.partes.mes),
    );
    return [...numeros]
      .sort((a, b) => a - b)
      .map((mes) => ({ mes, nombre: NOMBRES_MESES[mes - 1] }));
  });

  /** Semanas con ortofotos en el mes elegido. */
  readonly semanas = computed(() => {
    const anio = this.anio();
    const mes = this.mes();
    if (anio === null || mes === null) return [];
    const numeros = new Set(
      this.ortofotos()
        .filter((o) => o.partes.anio === anio && o.partes.mes === mes)
        .map((o) => o.partes.semana),
    );
    return [...numeros]
      .sort((a, b) => a - b)
      .map((semana) => ({ semana, etiqueta: etiquetaSemana(anio, mes, semana) }));
  });

  /** Ortofotos de la semana elegida, en orden cronológico. */
  readonly ortofotosSemana = computed(() => {
    const sel = this.seleccionada();
    if (!sel) return [];
    const { anio, mes, semana } = sel.partes;
    return this.ortofotos().filter(
      (o) => o.partes.anio === anio && o.partes.mes === mes && o.partes.semana === semana,
    );
  });

  ngOnInit(): void {
    this.service
      .obtenerInfoOrtofotos()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          const fechadas = lista
            .map((info) => {
              const partes = partesFecha(info.fecha);
              return partes
                ? { info, partes, nombre: nombreOrtofoto(partes), tiempo: Date.parse(info.fecha) }
                : null;
            })
            .filter((o): o is OrtofotoFechada => o !== null)
            .sort((a, b) => a.tiempo - b.tiempo);

          this.ortofotos.set(fechadas);
          this.cargando.set(false);

          const ultima = fechadas.at(-1);
          if (ultima) this.seleccionar(ultima);
        },
        error: (err) => {
          console.error('Error al cargar el listado de ortofotos', err);
          this.cargando.set(false);
          this.error.set(true);
        },
      });
  }

  // ─────────────────────────────────────────────
  // Eventos del template
  // ─────────────────────────────────────────────

  cambiarAnio(event: Event): void {
    const anio = this.valor(event);
    this.seleccionarUltima((o) => o.partes.anio === anio);
  }

  cambiarMes(event: Event): void {
    const anio = this.anio();
    const mes = this.valor(event);
    this.seleccionarUltima((o) => o.partes.anio === anio && o.partes.mes === mes);
  }

  cambiarSemana(event: Event): void {
    const anio = this.anio();
    const mes = this.mes();
    const semana = this.valor(event);
    this.seleccionarUltima(
      (o) => o.partes.anio === anio && o.partes.mes === mes && o.partes.semana === semana,
    );
  }

  cambiarOrtofoto(event: Event): void {
    const gid = this.valor(event);
    const o = this.ortofotos().find((x) => x.info.gid === gid);
    if (o) this.seleccionar(o);
  }

  // ─────────────────────────────────────────────

  private valor(event: Event): number {
    return Number((event.target as HTMLSelectElement).value);
  }

  private seleccionarUltima(criterio: (o: OrtofotoFechada) => boolean): void {
    const o = this.ortofotos().filter(criterio).at(-1);
    if (o) this.seleccionar(o);
  }

  private seleccionar(o: OrtofotoFechada): void {
    if (o === this.seleccionada()) return;
    this.seleccionada.set(o);
    this.ortofotoCambiada.emit(o.info);
  }
}
