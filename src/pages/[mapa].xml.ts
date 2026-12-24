// /sitemap.xml: la dirección de cada página del sitio, para los buscadores. Solo en producción: la vista previa no genera
// ninguno (la ruta lleva un parámetro para poder no dar ninguna página). No van la 404 ni las páginas de productos
// retirados. Que estén todas las demás y ninguna que no exista lo revisa scripts/scan-dist.mjs con --launch (R-PUB-06):
// una página nueva que no se agregue aquí detiene la compilación publicada.
import type { APIRoute, GetStaticPaths } from 'astro';
import { absoluteUrl } from '../lib/contact.mjs';
import { pageCount } from '../lib/pagination.mjs';
import { isPreview, paths, products, productsByBrand, productsByCategory, routes } from '../lib/site-data.mjs';

export const getStaticPaths = (() => (isPreview ? [] : [{ params: { mapa: 'sitemap' } }])) satisfies GetStaticPaths;

/** Las páginas de un listado, de la 1 a la última. */
const listing = (total: number, page: (number: number) => string) => Array.from({ length: pageCount(total) }, (_, index) => page(index + 1));

export const GET: APIRoute = ({ site }) => {
  const pages = [
    routes.home,
    ...listing(products.length, routes.catalogPage),
    ...paths.categoryIds.flatMap(id => listing(productsByCategory(id).length, page => routes.categoryPage(id, page))),
    routes.brands,
    ...paths.brandIds.flatMap(id => listing(productsByBrand(id).length, page => routes.brandPage(id, page))),
    ...paths.productIds.map(routes.product),
    routes.quoteList,
    routes.specialRequest,
    routes.contact,
    routes.privacy,
  ];
  const urls = pages.map(page => absoluteUrl(page, site)).filter(url => url !== undefined);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(url => `<url><loc>${url}</loc></url>`).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
