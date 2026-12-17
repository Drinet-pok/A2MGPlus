/**
 * Utilidades para agrupar ortofotos por año / mes / semana y nombrarlas por su fecha.
 * La API entrega la fecha en UTC; todo se calcula en la hora de la faena (Chile),
 * así una ortofoto de la tarde no cambia de día según el navegador.
 */

export const ZONA_HORARIA_FAENA = 'America/Santiago';

export const NOMBRES_MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

const MESES_CORTOS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

export interface PartesFecha {
  anio: number;
  /** 1–12 */
  mes: number;
  dia: number;
  hora: number;
  minuto: number;
  /** Semana dentro del mes (1–4): tramos fijos 1–7, 8–14, 15–21 y 22–fin de mes. */
  semana: number;
}

const formateador = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA_HORARIA_FAENA,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});

/** Cantidad de semanas por mes: la última absorbe los días sobre 28 (dura de 7 a 10 días). */
export const SEMANAS_POR_MES = 4;

function diasDelMes(anio: number, mes: number): number {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

/** Descompone una fecha ISO en la hora de la faena. null si la fecha no es válida. */
export function partesFecha(iso: string): PartesFecha | null {
  const fecha = new Date(iso);
  if (isNaN(fecha.getTime())) return null;

  const p: Record<string, number> = {};
  for (const { type, value } of formateador.formatToParts(fecha)) {
    if (type !== 'literal') p[type] = Number(value);
  }

  const anio = p['year'];
  const mes = p['month'];
  const dia = p['day'];
  return {
    anio,
    mes,
    dia,
    hora: p['hour'],
    minuto: p['minute'],
    semana: Math.min(Math.floor((dia - 1) / 7) + 1, SEMANAS_POR_MES),
  };
}

/** Primer y último día del mes que caen en esa semana. */
export function rangoSemana(
  anio: number,
  mes: number,
  semana: number,
): { desde: number; hasta: number } {
  return {
    desde: (semana - 1) * 7 + 1,
    hasta: semana === SEMANAS_POR_MES ? diasDelMes(anio, mes) : semana * 7,
  };
}

/** "Semana 2 · 08–14 dic" */
export function etiquetaSemana(anio: number, mes: number, semana: number): string {
  const { desde, hasta } = rangoSemana(anio, mes, semana);
  const dd = (n: number) => String(n).padStart(2, '0');
  return `Semana ${semana} · ${dd(desde)}–${dd(hasta)} ${MESES_CORTOS[mes - 1]}`;
}

/** Nombre visible de una ortofoto: "dd-mm-yy hh:mm" (24 h, hora de la faena). */
export function nombreOrtofoto(p: PartesFecha): string {
  const dd = (n: number) => String(n).padStart(2, '0');
  return `${dd(p.dia)}-${dd(p.mes)}-${dd(p.anio % 100)} ${dd(p.hora)}:${dd(p.minuto)}`;
}
