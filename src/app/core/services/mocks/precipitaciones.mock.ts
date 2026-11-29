export interface PrecipitacionesModel {
  fecha: string;  
  precipitacion: number;              
}

export const PRECIPITACIONES_MOCK: PrecipitacionesModel[] = [
  {
    fecha: '2026-11-23T08:00:00Z',
    precipitacion: 19,
  },
];