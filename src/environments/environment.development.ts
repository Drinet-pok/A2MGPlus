export const environment = {
  production: false,
  mesasPosicion: 'https://a2mgdemo.emt.cl/api/esparcidor/mesas',
  posicionEsparcidor: 'https://a2mgdemo.emt.cl/api/esparcidor/lastposicion/mesa',
  registroDepositacionMesa: 'https://a2mgdemo.emt.cl/api/esparcidor/depositaciones/mesas',
  registroDepositaciones: 'https://a2mgdemo.emt.cl/api/esparcidor/depositaciones',
  grietasCriticas: 'https://a2mgdemo.emt.cl/api/esparcidor/verdaderas/grietas/mesa',
  sismos: 'https://earthquake.usgs.gov/fdsnws/event/1/query',
  ultimoShifting: 'https://a2mgdemo.emt.cl/api/esparcidor/lastshifting',
  /** Base de los tiles de ortofotos: {base}/{id}/tiles/{z}/{x}/{y}.png */
  ortofotos: 'http://10.10.10.238:9955/consultas/rasters',
};
