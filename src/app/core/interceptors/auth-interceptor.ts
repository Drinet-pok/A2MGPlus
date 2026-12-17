import { HttpInterceptorFn } from '@angular/common/http';

import { environment } from '../../../environments/environment';

/** Nombre del header que exige la API del esparcidor. */
export const API_KEY_HEADER = 'API-KEY';

/**
 * Agrega la API key a las peticiones dirigidas a la API del esparcidor (`environment.apiBase`).
 * Las peticiones a otros dominios (por ejemplo, USGS) salen sin la clave.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiBase)) {
    return next(req);
  }
  return next(req.clone({ setHeaders: { [API_KEY_HEADER]: environment.apiKey } }));
};
