import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class expandirMenuService {
  menuExpandido = signal<boolean>(
    localStorage.getItem('menuExpandido') !== 'false'
  );

  toggleMenu() {
    this.menuExpandido.update(v => !v);
    localStorage.setItem('menuExpandido', String(this.menuExpandido()));
  }
}