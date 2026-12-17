import { API_KEY } from './api-key';

export const environment = {
  production: true,
  /** Prefijo de la API del esparcidor: el authInterceptor agrega la API key solo a estas URL */
  apiBase: 'https://a2mgdemo.emt.cl/api/',
  apiKey: API_KEY,
  mesasPosicion: 'https://a2mgdemo.emt.cl/api/esparcidor/mesas',
  posicionEsparcidor: 'https://a2mgdemo.emt.cl/api/esparcidor/lastposicion/mesa',
  registroDepositacionMesa: 'https://a2mgdemo.emt.cl/api/esparcidor/depositaciones/mesas',
  registroDepositaciones: 'https://a2mgdemo.emt.cl/api/esparcidor/depositaciones',
  grietasCriticas: 'https://a2mgdemo.emt.cl/api/esparcidor/verdaderas/grietas/mesa',
  sismos: 'https://earthquake.usgs.gov/fdsnws/event/1/query',
  ultimoShifting: 'https://a2mgdemo.emt.cl/api/esparcidor/lastshifting',
  shiftings: 'https://a2mgdemo.emt.cl/api/esparcidor/allshifting',
  /** Listado de ortofotos (sin autenticación) */
  infoOrtofotos: 'http://10.10.10.238:9955/consultas/rasters',
  /** Base de los tiles de ortofotos: {base}/{id}/tiles/{z}/{x}/{y}.png */
  ortofotos: 'http://10.10.10.238:9955/consultas/rasters',
};
