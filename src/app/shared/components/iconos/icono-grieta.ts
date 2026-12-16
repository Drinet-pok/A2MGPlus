import { Component } from '@angular/core';

/**
 * Ícono de grieta reciente. Lleva un fondo blanco circular para que el rojo
 * se distinga sobre cualquier color de casilla.
 */
@Component({
  selector: 'app-icono-grieta',
  template: `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 18h.01" />
      <path d="m13.41 10.59 5.66-5.66" />
      <path d="M16.24 7.76A6 6 0 1 0 8.23 16.67" />
      <path d="M17.99 11.66A6 6 0 0 1 15.77 16.67" />
      <path d="M19.07 4.93A10 10 0 0 0 6.99 3.34" />
      <path d="M2.29 9.62A10 10 0 1 0 21.31 8.35" />
      <path d="M4 6h.01" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      width: 18px;
      height: 18px;
      padding: 1px;
      border-radius: 50%;
      background-color: #fff;
      box-shadow: 0 0 0 1px rgb(0 0 0 / 12%);
      color: var(--c-grieta);
      pointer-events: none;
    }
    svg { width: 100%; height: 100%; }
  `,
  host: { role: 'img', 'aria-label': 'Grieta reciente' },
})
export class IconoGrieta {}
