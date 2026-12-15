import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class expandirMenuService {
  // Sin preferencia guardada, el menú parte abierto solo en pantallas anchas
  menuExpandido = signal<boolean>(
    (localStorage.getItem('menuExpandido') ?? String(window.innerWidth >= 768)) !== 'false'
  );

  toggleMenu() {
    this.menuExpandido.update(v => !v);
    localStorage.setItem('menuExpandido', String(this.menuExpandido()));
  }
}