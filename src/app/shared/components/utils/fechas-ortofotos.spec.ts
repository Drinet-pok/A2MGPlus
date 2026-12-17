import { etiquetaSemana, nombreOrtofoto, partesFecha, rangoSemana } from './fechas-ortofotos';

describe('fechas-ortofotos', () => {
  it('convierte la fecha UTC a la hora de Chile (verano, UTC-3)', () => {
    const p = partesFecha('2026-12-11T19:00:00+00:00')!;
    expect(nombreOrtofoto(p)).toBe('11-12-26 16:00');
  });

  it('convierte la fecha UTC a la hora de Chile (invierno, UTC-4): no cambia de día', () => {
    const p = partesFecha('2026-08-24T04:00:00+00:00')!;
    expect(nombreOrtofoto(p)).toBe('24-08-26 00:00');
    expect(p.dia).toBe(24);
  });

  it('devuelve null con una fecha inválida', () => {
    expect(partesFecha('no-es-fecha')).toBeNull();
  });

  it('divide el mes en 4 tramos fijos: 1–7, 8–14, 15–21 y 22–fin', () => {
    expect(partesFecha('2026-08-01T15:00:00Z')!.semana).toBe(1);
    expect(partesFecha('2026-08-07T15:00:00Z')!.semana).toBe(1);
    expect(partesFecha('2026-08-08T15:00:00Z')!.semana).toBe(2);
    expect(partesFecha('2026-08-21T15:00:00Z')!.semana).toBe(3);
    expect(partesFecha('2026-08-22T15:00:00Z')!.semana).toBe(4);
    expect(partesFecha('2026-08-31T15:00:00Z')!.semana).toBe(4);
  });

  it('calcula el rango de días de cada semana; la última llega a fin de mes', () => {
    expect(rangoSemana(2026, 8, 1)).toEqual({ desde: 1, hasta: 7 });
    expect(rangoSemana(2026, 8, 2)).toEqual({ desde: 8, hasta: 14 });
    expect(rangoSemana(2026, 8, 4)).toEqual({ desde: 22, hasta: 31 });
    expect(rangoSemana(2026, 2, 4)).toEqual({ desde: 22, hasta: 28 });
    expect(etiquetaSemana(2026, 12, 2)).toBe('Semana 2 · 08–14 dic');
  });
});
