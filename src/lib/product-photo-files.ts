// Los archivos de la fotografía de un producto, al compilar: busca su archivo en src/assets/productos/ y lo convierte con
// getImage de astro:assets en los anchos de su lugar (`photoFiles` de photo-sizes.mjs), o deja la foto por dirección
// como viene. Da la foto resuelta (`CardPhoto`): el ancho y el alto del original, el texto alternativo y los archivos o
// la dirección. La usan ProductPhoto.astro (la tarjeta y la ficha) y la ruta del índice del catálogo
// (src/pages/catalogo/indice.json.ts): los dos piden los mismos archivos con las mismas opciones, así que nombran los
// mismos.
// Solo de compilación (importa astro:assets): un script del navegador no la alcanza.
//
// Un nombre que no está en la carpeta detiene la compilación con un mensaje que nombra el producto y el archivo, en
// lugar de imprimir una imagen rota. El validador (scripts/product-photos.mjs) ya lo revisa antes de compilar; esto
// cubre `astro build` sin él.
// Solo se lee el ancho y el alto de la foto, nunca su `src`: así la compilación sabe que ninguna página usa el original
// y no lo deja en la salida.
//
// `photos` es la carpeta de fotos por nombre de archivo. Por omisión, src/assets/productos/ (el patrón va escrito tal
// cual: tests/build-mode.test.mjs revisa los patrones de src/). La sonda de las pruebas (tests/build-probe) pasa la
// suya, con una imagen sintética.
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import type { CardPhoto } from '../types/catalog-filters.ts';
import type { PublicImage, ShareImage } from '../types/site.ts';
import { photoFiles, type PhotoPlace } from './photo-sizes.mjs';

const folder = import.meta.glob('../assets/productos/*.{jpg,jpeg,png,webp}', { eager: true, import: 'default' }) as Record<string, ImageMetadata>;

/** Las fotos de src/assets/productos/, por nombre de archivo. */
export const productPhotos: Readonly<Record<string, ImageMetadata>> = Object.fromEntries(
  Object.entries(folder).map(([path, photo]) => [path.slice(path.lastIndexOf('/') + 1), photo]),
);

/**
 * La foto de un producto en `place`, resuelta: `null` sin foto; de un archivo, sus archivos convertidos (uno por ancho
 * de `photoFiles(place, …)`, de menor a mayor); de una dirección, la dirección.
 */
export async function resolvePhoto(
  image: PublicImage | null,
  place: PhotoPlace,
  productId: string,
  photos: Readonly<Record<string, ImageMetadata>> = productPhotos,
): Promise<CardPhoto | null> {
  if (!image) return null;
  if ('url' in image) return { width: image.width, height: image.height, alt: image.alt, url: image.url };
  const photo = Object.hasOwn(photos, image.file) ? photos[image.file] : undefined;
  if (!photo) throw new Error(`${productId}: la foto «${image.file}» no está en src/assets/productos/. Agrega el archivo con ese nombre exacto o corrige image.file en src/data/catalog.json.`);
  const converted = await Promise.all(photoFiles(place, photo.width, photo.height).map(options => getImage({ src: photo, ...options })));
  return { width: photo.width, height: photo.height, alt: image.alt, files: converted.map(file => file.src) };
}

/** Lo que cabe la foto con que se comparte una ficha: la medida que piden WhatsApp y las redes. */
const SHARE_BOX = { width: 1200, height: 630 };

/**
 * La foto de un producto para compartir su ficha (`og:image`): un JPG con fondo blanco, entero y sin agrandar. Las demás
 * fotos del sitio van en WebP, que WhatsApp no siempre muestra en la vista previa de un enlace. `undefined` sin foto o
 * con una foto por dirección: la ficha se comparte entonces con la imagen de la marca.
 */
export async function shareImage(image: PublicImage | null): Promise<ShareImage | undefined> {
  if (!image || 'url' in image) return undefined;
  const photo = productPhotos[image.file];
  if (!photo) return undefined;
  const scale = Math.min(1, SHARE_BOX.width / photo.width, SHARE_BOX.height / photo.height);
  const width = Math.round(photo.width * scale);
  const height = Math.round(photo.height * scale);
  const file = await getImage({ src: photo, width, height, fit: 'inside', background: '#ffffff', format: 'jpg', quality: 80 });
  return { src: file.src, type: 'image/jpeg', width, height, alt: image.alt };
}
