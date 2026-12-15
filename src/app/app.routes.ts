import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth-guard';

export const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'resumen-general', pathMatch: 'full' },
      {
        path: 'resumen-general',
        loadComponent: () =>
          import('./features/resumen-general/resumen-general').then(m => m.ResumenGeneral)
      },
      {
        path: 'monitoreo-grietas',
        loadComponent: () =>
          import('./features/monitoreo-grietas/monitoreo-grietas').then(m => m.MonitoreoGrietas)
      },
      {
        path: 'vista-aerea',
        loadComponent: () =>
          import('./features/vista-aerea/vista-aerea').then(m => m.VistaAerea)
      },
      {
        path: 'trazabilidad',
        children: [
          { path: '', redirectTo: 'variables-operativas', pathMatch: 'full' },
          {
            path: 'variables-operativas',
            loadComponent: () =>
              import('./features/trazabilidad/variables-operativas/variables-operativas').then(m => m.VariablesOperativas)
          },
          {
            path: 'composicion',
            loadComponent: () =>
              import('./features/trazabilidad/composicion-mesas/composicion-mesas').then(m => m.ComposicionMesas)
          },
          {
            path: 'ultima-depositacion',
            loadComponent: () =>
              import('./features/trazabilidad/variables-operativas/ultima-depositacion/ultima-depositacion').then(m => m.UltimaDepositacion)
          }
        ]
      },
      {
        path: 'herramientas',
        children: [
          { path: '', redirectTo: 'secciones', pathMatch: 'full' },
          {
            path: 'secciones',
            loadComponent: () =>
              import('./features/herramientas/secciones/secciones').then(m => m.Secciones)
          },
          {
            path: 'equilibrio-limite',
            loadComponent: () =>
              import('./features/herramientas/equilibrio-limite/equilibrio-limite').then(m => m.EquilibrioLimite)
          }
        ]
      }
    ]
  },
  { path: '**', redirectTo: 'resumen-general' }
];
