export interface RegistroDepositacion {
  gid: number;
  configuracion_mesas_id: number;
  modulo: number;
  rango_depositacion: string;
  ugm_10: number;
  ugm_20: number;
  ugm_21: number;
  ugm_24: number;
  ugm_30: number;
  ugm_40: number;
  ugm_desconocido: number;
  ovn: number;
  sulf: number;
  granulometria_tipo: string;
  granulometria_valor: number;
  estrategia_riesgo: string;
  tiempo_drenaje: number;
  fecha_creacion: string;
  fecha_modificacion: string;
  fecha: string;
  lugar?: string;
}

export interface RegistroDepositacionesMesa {
  type: 'FeatureCollection';
  features: FeatureRegistroDepositacionesMesa[];
}

export interface FeatureRegistroDepositacionesMesa {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number][] };
  properties: PropiedadesDepositacionMesa;
}

export interface PropiedadesDepositacionMesa {
  configuracion_mesas_id: number;
  modulo: number;
  rango_depositacion: string;
  ugm_10: number; ugm_20: number; ugm_21: number;
  ugm_24: number; ugm_30: number; ugm_40: number;
  ugm_desconocido: number;
  ovn: number;
  sulf: number;
  granulometria_tipo: string;
  granulometria_valor: number;
  estrategia_riesgo: string;
  tiempo_drenaje: number;
  fecha_creacion: string;
  fecha_modificacion: string;
  mesa_id: number;
  mesa_codigo: string;
  lugar: string;
  comportamiento: string;
  ciclo: number;
  shifting_id: number;
  depo_fecha: string;
  fecha: string;
  depositacion_id: number;
}


export type RegistroConDias = RegistroDepositacion & { dias: number };