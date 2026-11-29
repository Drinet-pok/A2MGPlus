import { TestBed } from '@angular/core/testing';

import { Sismos } from './sismos';

describe('Sismos', () => {
  let service: Sismos;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(Sismos);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
