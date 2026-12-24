// @ts-check
// Para el navegador: completa un enlace de cotización que la compilación armó sin la línea «Enlace» (en la vista previa): le
// escribe en el mensaje la dirección de la ficha en el sitio donde se está viendo (`withPageLink`) y le quita
// `data-page-link`, así cada enlace se completa una vez. Lo usan PageLinkScript.astro (los enlaces de la página al
// cargarla y, al hacer clic, los que aparecen después) y la búsqueda del catálogo (CatalogSearch.astro), que completa la
// tarjeta de cada resultado antes de ponerla en la página: así «Copiar enlace» o una pulsación larga ya llevan la línea.
// Apto para el navegador y para node:test: solo importa `contact-core.mjs`.
import { withPageLink } from './contact-core.mjs';

/**
 * @param {{ href: string, dataset: DOMStringMap }} link El enlace (`HTMLAnchorElement`).
 * @param {string} base La dirección de la página (`window.location.href`), contra la que se lee la ruta de la ficha.
 */
export function completePageLink(link, base) {
  const path = link.dataset.pageLink;
  if (!path) return;
  link.href = withPageLink(link.href, new URL(path, base).href);
  delete link.dataset.pageLink;
}
