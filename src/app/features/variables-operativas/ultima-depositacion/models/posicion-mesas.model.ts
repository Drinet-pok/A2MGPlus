export interface PosicionMesas {
  type: 'FeatureCollection';
  features: FeaturePosicionMesas[];
}

export interface FeaturePosicionMesas {
  type: 'Feature';
  geometry: {
    type: 'Polygon';
    coordinates: [number, number][][];
  };
  properties: {
    mesa_id: number;
    codigo: string;
    shifting: number;
  };
}
