import { TestBed } from '@angular/core/testing';

import { UltimoShiftingService } from './ultimo-shifting';

describe('UltimoShifting', () => {
  let service: UltimoShiftingService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(UltimoShiftingService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
