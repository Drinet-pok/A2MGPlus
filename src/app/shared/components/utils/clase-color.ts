export type DatosColor = {
  dias: number;
  ugm: number;
  ugmClave: number;
  granulometria: number;
};

/** Capa de datos que colorea la grilla de mesas. */
export type TipoDato = 'Última depositación' | 'UGM' | 'Granulometría';

/** Devuelve la clase global de color (ver styles.scss) para un bloque o una mesa. */
export function claseColor(valor: DatosColor, tipoDato: TipoDato): string {
  if (tipoDato === 'UGM') {
    return [10, 20, 21, 24, 30, 40].includes(valor.ugmClave)
      ? `ugm-${valor.ugmClave}`
      : 'sin-datos';
  }

  if (tipoDato === 'Granulometría') {
    if (valor.granulometria > 15) return 'granulo-alta';
    if (valor.granulometria >= 10) return 'granulo-media';
    if (valor.granulometria >= 0) return 'granulo-baja';
    return 'sin-datos';
  }

  if (valor.dias === Infinity) return 'sin-datos';
  if (valor.dias <= 1) return 'antiguedad-hoy';
  if (valor.dias < 8) return 'antiguedad-semana';
  return 'antiguedad-antigua';
}

/** Texto corto del valor de un bloque o mesa, para tooltips. */
export function textoValor(valor: DatosColor, tipoDato: TipoDato): string {
  if (tipoDato === 'UGM') {
    return valor.ugmClave > 0 ? `UGM${valor.ugmClave}: ${valor.ugm}%` : 'Sin datos';
  }

  if (tipoDato === 'Granulometría') {
    return valor.granulometria >= 0 ? `Granulometría #200: ${valor.granulometria}%` : 'Sin datos';
  }

  if (valor.dias === Infinity) return 'Sin datos';
  if (valor.dias === 0) return 'Depositada hoy';
  return `Depositada hace ${valor.dias} ${valor.dias === 1 ? 'día' : 'días'}`;
}
