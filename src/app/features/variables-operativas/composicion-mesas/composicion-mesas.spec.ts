import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ComposicionMesas } from './composicion-mesas';

describe('ComposicionMesas', () => {
  let component: ComposicionMesas;
  let fixture: ComponentFixture<ComposicionMesas>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ComposicionMesas],
    }).compileComponents();

    fixture = TestBed.createComponent(ComposicionMesas);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
