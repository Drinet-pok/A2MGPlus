import { TestBed } from '@angular/core/testing';

import { UltimaPosicionEsparcidor } from './ultima-posicion-esparcidor';

describe('UltimaPosicionEsparcidor', () => {
  let service: UltimaPosicionEsparcidor;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(UltimaPosicionEsparcidor);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
