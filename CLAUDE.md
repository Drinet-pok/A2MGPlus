# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Comandos

- `npm start` (`ng serve`): servidor de desarrollo en http://localhost:4200, con la configuración `development`
- `npm run build` (`ng build`): build de producción en `dist/` (presupuesto del bundle inicial: aviso a los 500kB)
- `npm test` (`ng test`): pruebas unitarias con **Vitest** mediante `@angular/build:unit-test`, sobre jsdom (no Karma/Jasmine)
- Ejecutar un solo archivo de prueba: `ng test --include src/app/features/vista-aerea/vista-aerea.spec.ts`
- Formato: Prettier (`npx prettier --write <archivo>`), con comillas simples, `printWidth` 100 y el parser de Angular para `.html`. No hay comando de lint.

## Arquitectura

SPA en Angular 21 (solo componentes standalone, sin NgModules) para monitorear un esparcidor minero y sus mesas de depositación: grietas, variables operativas, trazabilidad y vistas aéreas/de mapa. El código, los identificadores y los textos de la interfaz están en español.

- **Estructura principal**: `App` ([src/app/app.html](src/app/app.html)) muestra `Navbar` + `Sidebar` + `<router-outlet>`. Todas las rutas se cargan de forma diferida con `loadComponent` en [src/app/app.routes.ts](src/app/app.routes.ts), bajo una ruta padre protegida por `authGuard`. Grupos: `resumen-general` (por defecto), `monitoreo-grietas`, `vista-aerea`, `trazabilidad/*` y `herramientas/*`. Las carpetas de `src/app/features/` siguen la misma estructura que las rutas.
- **La autenticación es un esqueleto**: `authGuard` siempre devuelve `true`, `authInterceptor`/`errorInterceptor` dejan pasar las peticiones sin cambios y `provideHttpClient(withInterceptors([]))` no registra ninguno. Los servicios anteriores de login y token fueron eliminados.
- **Capa de datos**: hay dos tipos de servicios:
  - Servicios HTTP reales en `src/app/core/services/` (`posicion-mesas`, `ultima-posicion-esparcidor`, `grietas`, `sismos`) y `ultima-depositacion`, que llaman a `https://a2mgdemo.emt.cl/api/esparcidor/...`. Todas las URL de datos se leen de `environment`.
  - Servicios simulados que devuelven `of(MOCK).pipe(delay(300))`, por ejemplo `info-diaria`, `humedad` y `ultima-depositacion`. Los datos simulados están en `src/app/core/services/mocks/` o en `models/*.mock.ts` de cada feature. Para pasar uno a la API real, reemplaza el `of(...)` por una llamada con `HttpClient` que mantenga el mismo tipo de retorno.
- **Entornos**: `src/environments/environment.ts` (producción) y `environment.development.ts` (lo usa `ng serve` mediante `fileReplacements`) deben tener **las mismas claves**: URL de la API, `sismos` (USGS) y `ortofotos` (base de los tiles: `{base}/{id}/tiles/{z}/{x}/{y}.png`). Si agregas una URL nueva, ponla en ambos archivos e impórtala desde `environments/environment`. Las capas base de OpenStreetMap y ArcGIS siguen escritas directamente en los componentes de mapa.
- **Modelos compartidos**: las interfaces (estructuras GeoJSON `FeatureCollection` de mesas y de la posición del esparcidor, modelos de grietas, etc.) están en `src/app/shared/components/models/`. Las funciones de utilidad están en `shared/components/utils/`.
- **Mapas (Leaflet)**: [georreferencia.ts](src/app/shared/components/georreferencia/georreferencia.ts) es el componente de mapa principal. Usa `leaflet-rotate` (mapa rotado según `BEARING`), un renderer canvas para los polígonos de las mesas, el GeoJSON de `PosicionMesasService` y el marcador del esparcidor de `UltimaPosicionEsparcidorService`. Ajusta la vista a la primera y la última mesa del shifting actual. Su comportamiento se configura con constantes `private readonly` al inicio de la clase (por ejemplo, `MODO_AJUSTE` activa el arrastre y zoom libres y un panel de depuración). Las ortofotos se cargan como tiles desde `environment.ortofotos`, y también hay tiles locales en `public/tiles4/{z}/...`. Para las ortofotos se usan `georaster`/`georaster-layer-for-leaflet`. Estas librerías sin tipos se declaran en [src/typings.d.ts](src/typings.d.ts).
- **Estilos**: MDB Angular UI Kit (`mdb.free.scss`) y FontAwesome se cargan de forma global en [src/styles.scss](src/styles.scss), y `leaflet.css` se agrega en `angular.json`. Los tokens de diseño globales son variables CSS en `:root` (espaciado, colores, `--BLOQUES_POR_FILA: 33`, `--MESAS_POR_BLOQUE: 10`, que usan las grillas de mesas).
