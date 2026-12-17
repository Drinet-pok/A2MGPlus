import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { InfoOrtofotosService } from './info-ortofotos';
import { environment } from '../../../environments/environment';

describe('InfoOrtofotos', () => {
  let service: InfoOrtofotosService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(InfoOrtofotosService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('pide el listado una sola vez aunque haya varios suscriptores', () => {
    const respuestas: number[] = [];
    service.obtenerInfoOrtofotos().subscribe((l) => respuestas.push(l.length));
    service.obtenerInfoOrtofotos().subscribe((l) => respuestas.push(l.length));

    http.expectOne(environment.infoOrtofotos).flush([]);

    expect(respuestas).toEqual([0, 0]);
  });

  it('arma la URL de tiles con el gid', () => {
    expect(service.urlTiles(27)).toBe(`${environment.ortofotos}/27/tiles/{z}/{x}/{y}.png`);
  });
});
