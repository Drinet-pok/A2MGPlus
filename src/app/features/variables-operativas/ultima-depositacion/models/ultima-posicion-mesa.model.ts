export interface UltimaPosicionMesa {
  type: 'FeatureCollection';
  features: FeatureUltimaPosicionMesa[];
}

export interface FeatureUltimaPosicionMesa {
  type: 'Feature';
  geometry: {
    type: 'Point';
    // [longitud, latitud, cota]
    coordinates: [number, number, number];
  };
  properties: {
    equipo_id: number;
    equipo_fecha: string;
    fecha: string;
    mesa_gid: number;
    mesa_codigo: string;
    shifting: number;
    lugar: string;
  };
}

