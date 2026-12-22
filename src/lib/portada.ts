// Lo que la portada elige de los datos (src/data/portada.json), siempre entre lo público de esta compilación: las piezas de
// su lámina de equipo, sus productos y la foto que representa a cada categoría. Un producto que deja de ser público sale
// solo de la portada; no hay que tocar el archivo para que la compilación pase. Solo de compilación (lee imágenes).
import type { ImageMetadata } from 'astro';
import type { PublicCategory, PublicProduct } from '../types/site.ts';
import portada from '../data/portada.json';
import { featuredProducts, getCategory, getProduct } from './site-data.mjs';

const files = import.meta.glob('../assets/portada/*.webp', { eager: true, import: 'default' }) as Record<string, ImageMetadata>;
const cutouts = new Map(Object.entries(files).map(([path, file]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), file]));

/** Con menos piezas la lámina se vería vacía: no se imprime y el titular queda solo. */
const MIN_PIECES = 4;
const pieces = portada.equipo.flatMap(({ categoria, producto }) => {
  const category = getCategory(categoria);
  const cutout = cutouts.get(producto);
  return category && cutout && getProduct(producto) ? [{ category, cutout }] : [];
});
/** Las piezas de la lámina de equipo, en el orden en que llegan; vacía si no alcanzan. */
export const kitPieces: readonly { category: PublicCategory; cutout: ImageMetadata }[] = pieces.length < MIN_PIECES ? [] : pieces;

const chosen: Readonly<Record<string, string>> = portada.categorias;
/** El producto cuya foto representa a una categoría, si es público. */
export const categoryPick = (categoryId: string): PublicProduct | undefined => getProduct(chosen[categoryId] ?? '');

/** Los `limit` productos de la portada: los elegidos, en su orden, y si faltan, los de la selección variada del catálogo. */
export function homeProducts(limit: number): PublicProduct[] {
  const picked = portada.productos.flatMap(id => getProduct(id) ?? []);
  return [...picked, ...featuredProducts(limit * 2).filter(product => !picked.some(item => item.id === product.id))].slice(0, limit);
}
