// @ts-check
// Datos públicos del sitio: el único módulo de datos que usan las páginas y los componentes.
//
// Exporta `mode`, `isPreview`, `categories`, `brands`, `products`, `retiredProducts`, `paths`, `getCategory`,
// `getBrand`, `getProduct`, `getRetiredProduct`, `productsByCategory`, `productsByBrand`, `featuredProducts`,
// `moreProducts`, `routes`, `PREVIEW_NOTICE`, `DEVELOPMENT_NOTICE` y `EXAMPLE_TAG`.
//
// SOLO PARA COMPILACIÓN (frontmatter de archivos .astro). Un <script> de navegador no debe alcanzarlo, ni
// directamente ni a través de otro módulo: arrastraría los archivos de datos completos al JavaScript público. Los
// scripts del navegador solo alcanzan los módulos sin datos de `BROWSER_MODULES` (tests/build-mode.test.mjs, que es la
// lista: la prueba falla si un script alcanza otro módulo o si sobra uno). Lo que una página necesita en el navegador
// viaja en el HTML (`data-*` o un bloque `<script type="application/json">`, como el índice de «Cotizar mi lista») o en
// un archivo que la compilación escribe y el script pide: el índice del catálogo, `/catalogo/indice.json`, que la
// búsqueda pide con la primera señal de que el visitante va a buscar o filtrar.
//
// Modos (ver docs/datos-y-modos.md):
//   - producción: categorías aprobadas y fichas aprobadas, nada más;
//   - vista previa (CATALOG_PREVIEW=1): además las categorías en borrador y los productos de ejemplo.
//
// Las fichas son las de catalog.json, escritas a mano, y las de los archivos que escribe el importador en
// src/data/importado/, uno por marca, unidas con `mergeCatalog` (catalog-merge.mjs). El validador, el escáner y las
// pruebas leen la misma carpeta del disco con scripts/catalog-files.mjs.
import catalogFile from '../data/catalog.json' with { type: 'json' };
import brandRecords from '../data/brands.json' with { type: 'json' };
import { mergeCatalog } from './catalog-merge.mjs';
import { createSiteData } from './site-data-core.mjs';

export { DEVELOPMENT_NOTICE, EXAMPLE_TAG, PREVIEW_NOTICE } from './site-data-core.mjs';
export { routes } from './routes.mjs';

if (typeof document !== 'undefined') {
  throw new Error('site-data.mjs es solo para compilación: un script de navegador no debe importarlo.');
}

/** @type {unknown} */
let exampleProducts = [];
// La constante va escrita tal cual dentro del `if` y la carga es dinámica: así, con la bandera apagada,
// el empaquetador elimina la rama completa y el archivo de ejemplos no entra en la compilación.
if (__CATALOG_PREVIEW__) {
  exampleProducts = (await import('../data/preview/example-products.json', { with: { type: 'json' } })).default;
}

// Los archivos del importador, cargados por el empaquetador con un patrón de la carpeta (ruta del archivo → contenido).
// `import.meta.env` lo define el empaquetador; en Node, donde tests/site-data.test.mjs importa este módulo sin
// empaquetador, no existe, la carga no se pide y no hay fichas importadas. No va dentro de un try: si el empaquetador
// dejara la llamada sin reemplazar, la compilación tiene que romperse, no publicar el sitio sin esas fichas.
/** @type {Record<string, unknown>} */
// Los manifiestos del importador (`<brandId>.manifiesto.json`) no son archivos de fichas y no se cargan.
const importedModules = import.meta.env ? import.meta.glob(['../data/importado/*.json', '!../data/importado/*.manifiesto.json'], { eager: true, import: 'default' }) : {};
const merged = mergeCatalog(catalogFile, Object.entries(importedModules).map(([path, data]) => ({ file: path.replace(/^\.\.\/data\//, 'src/data/'), data })));
if (merged.errors.length) throw new Error(merged.errors.join('\n'));

const site = createSiteData({
  mode: __CATALOG_PREVIEW__ ? 'preview' : 'production',
  catalog: merged.catalog,
  brands: brandRecords,
  exampleProducts,
});

export const {
  /** `'production'` o `'preview'`. */
  mode,
  /** `true` en la vista previa: la plantilla muestra `PREVIEW_NOTICE` en todas las páginas. */
  isPreview,
  /** Categorías públicas en el orden del catálogo. Producción: solo aprobadas. */
  categories,
  /** Las «Marcas que manejamos», en el orden de la empresa (las de brands.json). */
  brands,
  /** Productos públicos en el orden del catálogo: fichas aprobadas y, solo en la vista previa, los ejemplos al final. */
  products,
  /** Identificadores para `getStaticPaths()`: `categoryIds`, `brandIds`, `productIds`. */
  paths,
  getCategory,
  getBrand,
  getProduct,
  /** Productos retirados que fueron públicos: su página informativa, en la misma dirección. No están en `products`. */
  retiredProducts,
  getRetiredProduct,
  productsByCategory,
  productsByBrand,
  featuredProducts,
  /** «Más productos…» de la ficha de un producto o de un retirado: `{ fromCategory, items }`. */
  moreProducts,
  /** El idioma de un documento impreso (`en`), por su nombre; `undefined` si está en español. */
  documentLanguage,
} = site;
