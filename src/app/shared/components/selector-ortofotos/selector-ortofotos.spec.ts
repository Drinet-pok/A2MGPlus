import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { SelectorOrtofotos } from './selector-ortofotos';
import { InfoOrtofotosService } from '../../../core/services/info-ortofotos';
import { InfoOrtofoto } from '../models/info-ortofotos.model';

const orto = (gid: number, fecha: string) =>
  ({ gid, fecha, nombre: `raster ${gid}` }) as InfoOrtofoto;

// Desordenadas a propósito: el selector las ordena por fecha.
const LISTA: InfoOrtofoto[] = [
  orto(3, '2026-12-08T19:00:00+00:00'), // 08-12 16:00, semana 2
  orto(1, '2026-11-30T12:00:00+00:00'), // 30-11 09:00, semana 4 de noviembre
  orto(4, '2026-12-08T11:00:00+00:00'), // 08-12 08:00, semana 2
  orto(2, '2026-12-02T11:00:00+00:00'), // 02-12 08:00, semana 1
];

describe('SelectorOrtofotos', () => {
  let component: SelectorOrtofotos;
  let fixture: ComponentFixture<SelectorOrtofotos>;
  let emitidas: number[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SelectorOrtofotos],
      providers: [
        { provide: InfoOrtofotosService, useValue: { obtenerInfoOrtofotos: () => of(LISTA) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SelectorOrtofotos);
    component = fixture.componentInstance;
    emitidas = [];
    component.ortofotoCambiada.subscribe((o) => emitidas.push(o.gid));
    fixture.detectChanges();
  });

  it('selecciona y emite la más reciente al cargar', () => {
    expect(emitidas).toEqual([3]);
    expect(component.anio()).toBe(2026);
    expect(component.mes()).toBe(12);
    expect(component.semana()).toBe(2);
  });

  it('lista solo las ortofotos de la semana, en orden cronológico y con su hora', () => {
    expect(component.ortofotosSemana().map((o) => o.nombre)).toEqual([
      '08-12-26 08:00',
      '08-12-26 16:00',
    ]);
  });

  it('al cambiar de mes elige la más reciente de ese mes', () => {
    component.cambiarMes({ target: { value: '11' } } as unknown as Event);
    expect(emitidas.at(-1)).toBe(1);
    expect(component.semana()).toBe(4);
  });
});
