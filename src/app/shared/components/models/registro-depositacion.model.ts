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

/** Respuesta de /depositaciones/mesas: arreglo plano de registros, sin geometría. */
export type RegistroDepositacionesMesa = RegistroDepositacionMesa[];

/** Un registro de depositación por mesa, tal como llega de la API. */
export interface RegistroDepositacionMesa {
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
  fecha_modificacion: string | null;
  mesa_id: number;
  mesa_codigo: string;
  lugar: string;
  comportamiento: string;
  ciclo: number;
  shifting: number;
  depo_fecha: string;
  fecha: string;
  depositacion_id: number;
}


export type RegistroConDias = RegistroDepositacion & { dias: number };