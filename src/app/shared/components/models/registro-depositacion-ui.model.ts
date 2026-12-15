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
  comportamiento: 'EA' | 'EM' | 'EB' | 'EM-EA' | null;
  ciclo: number;    
}

export type RegistroConDias = RegistroMesa & { dias: number };