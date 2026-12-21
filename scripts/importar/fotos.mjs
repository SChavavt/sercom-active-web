// La foto de una ficha importada: solo la foto principal bajada, convertida una vez a WebP en
// src/assets/productos/{id}.webp. Elegir la foto, armar `image` y revisar el servidor de la página de la foto son
// puros; convertir el archivo usa sharp, la biblioteca con la que compila el sitio, y lo llama la orden
// (scripts/importar-catalogo.mjs).
//
// La conversión: el primer cuadro (una animación se escribe quieta), girado como dice su EXIF, a 1000 px como máximo
// por su lado más largo y nunca agrandado, en sRGB (los fabricantes publican JPEG en CMYK) y WebP de calidad 80. La
// transparencia se conserva: el marco de la foto en la ficha ya es blanco (ProductPhoto.astro dibuja la foto sobre
// la superficie de la lámina) y las fotos escritas a mano en WebP la conservan. La misma foto bajada da los mismos
// bytes en cada corrida.
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { MAX_IMAGE_ALT, photoSourceErrors } from '../../src/lib/catalog-policy.mjs';
import { PHOTO_MIN_SIDE } from '../product-photos.mjs';
import { listOf, mainImage, pageAddress, textOf } from './entrada.mjs';
import { modelKey } from './texto.mjs';

/** El lado más largo de una foto escrita, en píxeles: nunca se agranda. */
export const PHOTO_LONG_SIDE = 1000;
/** La calidad del WebP escrito. */
export const PHOTO_QUALITY = 80;

/** El archivo de la foto de una ficha. */
export const photoFile = id => `${id}.webp`;

/** El texto alternativo de la foto: el nombre del producto, cortado en el límite del contrato donde termina una palabra. */
export function altOf(name) {
  const characters = [...name];
  if (characters.length <= MAX_IMAGE_ALT) return name;
  const cut = characters.slice(0, MAX_IMAGE_ALT + 1).join('');
  const space = cut.lastIndexOf(' ');
  return (space > 0 ? cut.slice(0, space) : characters.slice(0, MAX_IMAGE_ALT).join('')).trimEnd();
}

/** `image` de una ficha con foto: el archivo, el nombre como texto alternativo y la página del producto. */
export const imageFor = record => ({ file: photoFile(record.id), alt: altOf(record.name), sourceUrl: record.source.url, usageConfirmed: true });

/** Por qué una ficha va sin foto cuando la configuración lo dice (`withoutPhoto`): así lo cuenta el informe. */
export const WITHOUT_PHOTO_REASON = 'la configuración la deja sin foto (withoutPhoto)';
/** Por qué una ficha va sin foto cuando la foto principal de su página es una de relleno (`placeholderPhotos`). */
export const PLACEHOLDER_REASON = 'foto de relleno (configuración)';

/**
 * ¿La configuración deja sin foto este producto (`withoutPhoto`)? Por su página (la misma dirección sin fragmento ni
 * diagonal final) o por su código, comparado como el catálogo compara modelos.
 */
export function withoutPhoto(record, settings = {}) {
  return listOf(settings.withoutPhoto).some(entry => (entry?.url !== undefined
    ? pageAddress(entry.url) === pageAddress(record?.source?.url)
    : record?.model !== undefined && modelKey(entry?.model) === modelKey(record.model)));
}

/**
 * La foto que la configuración da como principal de un producto (`mainPhotos`), por su página (la misma dirección sin
 * fragmento ni diagonal final) o por su código, como `withoutPhoto`; `undefined` si no hay. Es otra foto del mismo
 * producto que publica su fabricante, bajada aparte a la carpeta de la descarga (`file`, relativo a ella) desde
 * `photoUrl`, para cuando la foto principal de su página no sirve: no se bajó, mide menos de `PHOTO_MIN_SIDE` px o su
 * servidor no se pudo leer.
 */
export function mainPhotoFor(record, settings = {}) {
  return listOf(settings.mainPhotos).find(entry => (entry?.url !== undefined
    ? pageAddress(entry.url) === pageAddress(record?.source?.url)
    : record?.model !== undefined && modelKey(entry?.model) === modelKey(record.model)));
}

/**
 * La foto principal que hay que convertir para una ficha, o por qué no tiene: la configuración la deja sin foto
 * (`withoutPhoto`, que gana sobre `mainPhotos`), la configuración da otra foto como la principal (`mainPhotos`), no hay
 * foto principal bajada, o la configuración la lista como de relleno (`placeholderPhotos`) por
 * su dirección o por el sha256 que la descarga dice de ella (el campo `sha256` de la foto en productos.jsonl). Por el
 * sha256 de los bytes del archivo lo decide la conversión, que lee el archivo: los dos pueden ser distintos (la descarga
 * puede guardar la huella de lo que respondió el servidor antes de escribir el archivo), y cualquiera de los dos sirve.
 * @returns {{ job?: { id: string, file: string, url: string }, reason?: string }}
 */
export function photoJobFor(row, record, settings) {
  if (withoutPhoto(record, settings)) return { reason: WITHOUT_PHOTO_REASON };
  const chosen = mainPhotoFor(record, settings);
  if (chosen) return { job: { id: record.id, file: textOf(chosen.file), url: textOf(chosen.photoUrl) } };
  const image = mainImage(row);
  const file = textOf(image?.file);
  if (!image || !file) return { reason: 'sin foto principal bajada' };
  const url = textOf(image.url);
  const placeholders = settings.placeholderPhotos ?? [];
  if (url && placeholders.includes(url)) return { reason: PLACEHOLDER_REASON };
  const declared = textOf(image.sha256).toLowerCase();
  if (declared && placeholders.includes(declared)) return { reason: PLACEHOLDER_REASON };
  return { job: { id: record.id, file, url } };
}

/**
 * ¿La página del producto publica una foto que `withoutPhoto` quita? Lo que la página publica se mira antes de quitarla:
 * una ficha cuyo único dato es su foto, nombrada en `withoutPhoto`, se escribe sin foto y no se retiene por no tener
 * datos (la página del sitio muestra el pictograma de su categoría). Una foto de relleno no cuenta: no es del producto.
 */
export const photoTakenDown = (row, record, settings = {}) => withoutPhoto(record, settings)
  && Boolean(photoJobFor(row, record, { ...settings, withoutPhoto: [], mainPhotos: [] }).job);

/**
 * Las entradas de `withoutPhoto` que no nombran ningún producto: ni una página leída de lo bajado (por su dirección o su
 * código) ni una ficha del archivo de la marca de antes. Una entrada mal escrita no puede quitar una foto callada: el
 * informe y la consola la nombran.
 * @param {Record<string, any>} settings
 * @param {{ model?: string, url: string }[]} products las páginas leídas y las fichas de antes
 */
export function unusedWithoutPhoto(settings, products) {
  return listOf(settings.withoutPhoto).filter(entry => !products.some(product => withoutPhoto({ model: product.model, source: { url: product.url } }, { withoutPhoto: [entry] })));
}

/**
 * Las entradas de `mainPhotos` que no nombran ningún producto: ni una página leída de lo bajado (por su dirección o su
 * código) ni una ficha del archivo de la marca de antes. Como las de `withoutPhoto`, el informe y la consola las nombran.
 * @param {Record<string, any>} settings
 * @param {{ model?: string, url: string }[]} products las páginas leídas y las fichas de antes
 */
export function unusedMainPhotos(settings, products) {
  return listOf(settings.mainPhotos).filter(entry => !products.some(product => mainPhotoFor({ model: product.model, source: { url: product.url } }, { mainPhotos: [entry] })));
}

/**
 * Las entradas de `placeholderPhotos` que no son la foto principal de ninguna fila de lo bajado: ni su dirección, ni el
 * sha256 que la descarga dice de ella, ni el de los bytes de su archivo (`fileHashes`, que la orden calcula solo si
 * queda alguna entrada sin encontrar por lo demás).
 * @param {Record<string, any>} settings
 * @param {Record<string, any>[]} rows las filas bajadas
 * @param {Set<string>} [fileHashes] el sha256 de los bytes de la foto principal de cada fila
 */
export function unusedPlaceholders(settings, rows, fileHashes = new Set()) {
  const images = rows.map(mainImage).filter(Boolean);
  const known = new Set([...images.map(image => textOf(image.url)), ...images.map(image => textOf(image.sha256).toLowerCase()), ...fileHashes]);
  return listOf(settings.placeholderPhotos).filter(value => !known.has(value));
}

/**
 * Antes de convertir nada: el servidor de las páginas de las fotos tiene que ser un sitio de la marca en el registro
 * de investigación (el validador lo exige, `photoSourceErrors`). Se prueba una vez por servidor con una página que no
 * está en el registro; después, cada página por sí misma, por si el registro dice que esa página no se publica.
 * @param {{ id: string, brandId: string, url: string }[]} pages la página de cada ficha con foto
 * @returns {{ hosts: string[], hidden: Set<string> }} los servidores que el registro no tiene para la marca, y las
 *   fichas cuya página el registro no deja publicar
 */
export function checkPhotoPages(pages, registry) {
  const probe = (brandId, url) => photoSourceErrors({ products: [{ id: 'prueba', brandId, status: 'approved', image: { sourceUrl: url } }] }, registry);
  const hosts = [];
  const checked = new Map();
  for (const { brandId, url } of pages) {
    const origin = new URL(url).origin;
    if (checked.has(origin)) continue;
    const ok = probe(brandId, `${origin}/pagina-de-producto-que-no-esta-en-el-registro`).length === 0;
    checked.set(origin, ok);
    if (!ok) hosts.push(new URL(url).hostname);
  }
  const hidden = new Set(pages.filter(page => checked.get(new URL(page.url).origin) && probe(page.brandId, page.url).length).map(page => page.id));
  return { hosts, hidden };
}

/** El sha256 de un archivo, en hexadecimal. */
export const sha256Of = data => createHash('sha256').update(data).digest('hex');

/**
 * Convierte una foto bajada. Pasa solo si se decodifica entera, mide `PHOTO_MIN_SIDE` px o más por su lado más largo
 * y no es una foto de relleno de la configuración (por su sha256).
 * @param {Buffer} data el archivo bajado
 * @param {string[]} placeholders sha256 de las fotos de relleno
 * @returns {Promise<{ data: Buffer, width: number, height: number } | { problem: string }>}
 */
export async function convertPhoto(data, placeholders = []) {
  if (placeholders.includes(sha256Of(data))) return { problem: PLACEHOLDER_REASON };
  let metadata;
  try { metadata = await sharp(data).metadata(); } catch { return { problem: 'el archivo no es una imagen que se pueda leer' }; }
  const swap = (metadata.orientation ?? 1) >= 5;
  const width = swap ? metadata.height : metadata.width;
  const height = swap ? metadata.width : metadata.pageHeight ?? metadata.height;
  if (!width || !height) return { problem: 'el archivo no es una imagen que se pueda leer' };
  if (Math.max(width, height) < PHOTO_MIN_SIDE) return { problem: `menos de ${PHOTO_MIN_SIDE} px por su lado más largo` };
  try {
    const { data: out, info } = await sharp(data, { pages: 1 })
      .rotate()
      .resize({ width: PHOTO_LONG_SIDE, height: PHOTO_LONG_SIDE, fit: 'inside', withoutEnlargement: true })
      .toColourspace('srgb')
      .webp({ quality: PHOTO_QUALITY })
      .toBuffer({ resolveWithObject: true });
    return { data: out, width: info.width, height: info.height };
  } catch {
    return { problem: 'la imagen no se decodifica entera' };
  }
}
