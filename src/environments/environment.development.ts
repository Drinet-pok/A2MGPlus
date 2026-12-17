import { API_KEY } from './api-key';

export const environment = {
  production: false,
  /** Prefijo de la API del esparcidor: el authInterceptor agrega la API key solo a estas URL.
   *  En desarrollo es relativo: ng serve lo reenvía a a2mgdemo mediante proxy.conf.json (evita el preflight CORS). */
  apiBase: '/api/',
  apiKey: API_KEY,
  mesasPosicion: '/api/esparcidor/mesas',
  posicionEsparcidor: '/api/esparcidor/lastposicion/mesa',
  registroDepositacionMesa: '/api/esparcidor/depositaciones/mesas',
  registroDepositaciones: '/api/esparcidor/depositaciones',
  grietasCriticas: '/api/esparcidor/verdaderas/grietas/mesa',
  sismos: 'https://earthquake.usgs.gov/fdsnws/event/1/query',
  ultimoShifting: '/api/esparcidor/lastshifting',
  shiftings: '/api/esparcidor/allshifting',
  /** Listado de ortofotos (sin autenticación). Relativo: el proxy lo reenvía a 10.10.10.238:9955 (requiere VPN). */
  infoOrtofotos: '/consultas/rasters',
  /** Base de los tiles de ortofotos: {base}/{id}/tiles/{z}/{x}/{y}.png. También pasa por el proxy. */
  ortofotos: '/consultas/rasters',
};
