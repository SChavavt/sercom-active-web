// @ts-check
// Rutas del sitio. Apto para el navegador y para node:test: solo importa `search.mjs`; no lee datos.
/** @import { SiteRoutes } from '../types/site.ts' */
import { SEARCH_PARAM } from './search.mjs';

/** Carpeta de las páginas 2 en adelante de un listado: `/categorias/{id}/pagina/{n}/`, `/catalogo/pagina/{n}/`. */
const PAGE_FOLDER = 'pagina';

/**
 * Dirección de la página `page` de un listado cuya página 1 es `first`: la 1 (o menos, o algo que no es un número
 * entero) es la del listado; de la 2 en adelante, `{first}pagina/{n}/`. Nunca hay `pagina/1/`.
 * @param {string} first
 * @param {number} page
 */
const listingPage = (first, page) => {
  const number = Math.trunc(Number(page));
  return Number.isInteger(number) && number > 1 ? `${first}${PAGE_FOLDER}/${number}/` : first;
};

/**
 * Rutas del sitio; todas terminan en diagonal, como exige `trailingSlash: 'always'` en astro.config.mjs.
 * `routes.search('guante')` → `/catalogo/?q=guante`; sin texto → `/catalogo/`.
 * `routes.categoryPage('manos', 2)` → `/categorias/manos/pagina/2/`; con 1 → `/categorias/manos/`.
 * `routes.catalogPage(7)` → `/catalogo/pagina/7/`; con 1 → `/catalogo/`.
 */
export const routes = Object.freeze(/** @type {SiteRoutes} */ ({
  home: '/',
  catalog: '/catalogo/',
  brands: '/marcas/',
  quoteList: '/cotizar/',
  specialRequest: '/solicitud-especial/',
  contact: '/contacto/',
  privacy: '/privacidad/',
  category: id => `/categorias/${id}/`,
  brand: id => `/marcas/${id}/`,
  categoryPage: (id, page) => listingPage(`/categorias/${id}/`, page),
  brandPage: (id, page) => listingPage(`/marcas/${id}/`, page),
  catalogPage: page => listingPage('/catalogo/', page),
  product: id => `/productos/${id}/`,
  brandCatalogs: '/marcas/#catalogos',
  search: query => {
    const text = String(query ?? '').trim();
    return text ? `/catalogo/?${SEARCH_PARAM}=${encodeURIComponent(text)}` : '/catalogo/';
  },
}));
