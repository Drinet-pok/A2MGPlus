export interface GrietasCriticas{
    shifting: number;
    grieta_id: number;
    image_id: number;
    equipo_fecha: string;
    fecha: string;
    lat: number;
    lon: number;
    criticidad: string;
    area: number;
    length: number;
    openning: number;
    dispersion: number;
    aspect_ratio: number;
}

export type GrietasPorMesa = Record<string, GrietasCriticas[]>;