import { TestBed } from '@angular/core/testing';

import { InfoDiaria } from './info-diaria';

describe('InfoDiaria', () => {
  let service: InfoDiaria;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(InfoDiaria);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
