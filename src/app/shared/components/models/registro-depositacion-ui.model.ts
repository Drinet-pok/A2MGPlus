export interface RegistroMesa {
  id: number;                 // depositacion_id → sirve como `track` en la tabla
  fecha: string;              // 'yyyy-MM-dd'
  modulo: number;
  ugm: {
    valor10: number;
    valor20: number;
    valor21: number;
    valor24: number;
    valor30: number;
    valor40: number;
  };
  ugmDesconocido: number;     // fuera de `ugm` a propósito, para que ugmMaximo no lo elija
  composicion: {
    ovn: number;
    sulf: number;
  };
  granulometria200: number;
  estrategiaRiego: string;
  tiempoDrenajeDias: number;
  mesa: number;
  lugar: string;
  comportamiento: string | null;   // valor de la API sin normalizar (EA, EM-EB, EM/EB…)
  ciclo: number;
  shifting: number;           // código del shifting, p. ej. 17
}

export type RegistroConDias = RegistroMesa & { dias: number };