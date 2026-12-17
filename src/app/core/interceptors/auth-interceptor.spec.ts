import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { API_KEY_HEADER, authInterceptor } from './auth-interceptor';
import { environment } from '../../../environments/environment';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('agrega la API key a las peticiones de la API del esparcidor', () => {
    http.get(environment.mesasPosicion).subscribe();
    const req = httpMock.expectOne(environment.mesasPosicion);
    expect(req.request.headers.get(API_KEY_HEADER)).toBe(environment.apiKey);
    req.flush({});
  });

  it('no envía la API key a otros dominios', () => {
    http.get(environment.sismos).subscribe();
    const req = httpMock.expectOne(environment.sismos);
    expect(req.request.headers.has(API_KEY_HEADER)).toBe(false);
    req.flush({});
  });
});
