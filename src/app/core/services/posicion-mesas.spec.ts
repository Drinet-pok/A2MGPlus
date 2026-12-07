import { TestBed } from '@angular/core/testing';

import { PosicionMesas } from './posicion-mesas';

describe('PosicionMesas', () => {
  let service: PosicionMesas;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PosicionMesas);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
