import { TestBed } from '@angular/core/testing';

import { ShiftingsService } from './shiftings';

describe('Shiftings', () => {
  let service: ShiftingsService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ShiftingsService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
