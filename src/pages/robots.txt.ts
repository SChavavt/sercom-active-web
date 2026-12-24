// /robots.txt. Producción: todo el sitio abierto, con la dirección del mapa del sitio. Vista previa: todo bloqueado, porque
// nunca se indexa (lleva además `noindex` en cada página, BaseLayout). Lo revisa scripts/scan-dist.mjs (R-RULE-12 y R-PUB-03).
import type { APIRoute } from 'astro';
import { absoluteUrl } from '../lib/contact.mjs';
import { isPreview } from '../lib/site-data.mjs';

export const GET: APIRoute = ({ site }) => {
  const map = absoluteUrl('/sitemap.xml', site);
  const lines = isPreview ? ['User-agent: *', 'Disallow: /'] : ['User-agent: *', 'Allow: /', ...(map ? ['', `Sitemap: ${map}`] : [])];
  return new Response(`${lines.join('\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
