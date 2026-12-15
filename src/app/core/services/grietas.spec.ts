import { TestBed } from '@angular/core/testing';

import { GrietasService } from './grietas';

describe('GrietasService', () => {
  let service: GrietasService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(GrietasService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
