// El índice del catálogo, /catalogo/indice.json: los productos públicos de la compilación, en el orden del catálogo,
// con lo que necesitan la búsqueda, los filtros y la tarjeta de un resultado, y nada más (la forma y sus reglas están en
// src/lib/catalog-index.mjs). Se publica en las dos compilaciones, también sin productos (una lista vacía).
// Se arma con la proyección pública (`products` de la capa de datos, lo mismo que reciben las páginas), nunca con los
// registros: ni la aprobación, ni la fuente, ni el uso de la foto pueden llegar aquí. La foto de cada producto se
// resuelve con la misma función que la tarjeta (`resolvePhoto`, en el lugar `card`), así que el índice nombra los
// mismos archivos que la tarjeta compilada. Las palabras de cada ficha (`productKeywords`) se eligen aquí, al compilar:
// el navegador las recibe ya elegidas.
// Lo lee el script de la búsqueda del catálogo (CatalogSearch.astro), que recibe esta dirección en un atributo de la
// página, y la revisión del marcado (R-TARJETA-01), que compara cada tarjeta compilada del catálogo con su entrada.
import type { APIRoute } from 'astro';
import { buildCatalogIndex } from '../../lib/catalog-index.mjs';
import { cardProduct } from '../../lib/product-card.mjs';
import { resolvePhoto } from '../../lib/product-photo-files.ts';
import { productKeywords } from '../../lib/search-keywords.mjs';
import { products } from '../../lib/site-data.mjs';

export const GET: APIRoute = async () => {
  const entries = await Promise.all(products.map(async product => ({
    ...cardProduct(product, await resolvePhoto(product.image, 'card', product.id)),
    keywords: productKeywords(product),
  })));
  return new Response(JSON.stringify(buildCatalogIndex(entries)), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
