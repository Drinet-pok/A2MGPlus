/** Esquina [latitud, longitud] en grados (WGS84). */
export type LatLngTupla = [number, number];

/**
 * Metadatos de una ortofoto, tal como los entrega GET {environment.infoOrtofotos}.
 * La API devuelve el listado completo (sin paginar), ordenado de la más reciente a la más antigua.
 * Los tiles se piden con el `gid`: {environment.ortofotos}/{gid}/tiles/{z}/{x}/{y}.png
 */
export interface InfoOrtofoto {
  /** Identificador del raster: es el id que se usa en la URL de los tiles. */
  gid: number;
  /** Nombre del archivo original, p. ej. "GS_ORTOMOSAICO_RIPIOS_11-12-2026 PM". No tiene un formato fijo. */
  nombre: string;
  descripcion: string;
  /** Fecha y hora de captura en ISO 8601 con zona, p. ej. "2026-12-11T19:00:00+00:00". */
  fecha: string;
  srid: number;
  width: number;
  height: number;
  resolucion_x: number;
  resolucion_y: number;
  bandas: number;
  data_type: string;
  compresion: string;
  tiled: boolean;
  /** Factores de reducción de los overviews, p. ej. [2, 4, 8, 16, 32, 64]. */
  overviews: number[];
  /** Tamaño del archivo en bytes. */
  file_size: number;
  min_zoom: number;
  max_zoom: number;
  fecha_creacion: string;
  fecha_actualizacion: string;
  /** Extensión: [[lat_sur, lng_oeste], [lat_norte, lng_este]]. */
  bounds: [LatLngTupla, LatLngTupla];
  crs: string;
  /** Rutas relativas al servidor de rasters, p. ej. "/rasters/27/tiles/{z}/{x}/{y}.png". */
  tile_url: string;
  preview_url: string;
  download_url: string;
}
