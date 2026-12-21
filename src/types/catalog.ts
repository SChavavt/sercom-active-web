export type EditorialStatus = 'draft' | 'in_review' | 'approved' | 'retired';
export interface Category {
  id: string;
  name: string;
  /** Nombre corto para menús y mosaicos. Opcional; si falta se usa `name`. */
  shortName?: string;
  /** Línea orientativa de subcategorías. Opcional. */
  summary?: string;
  status: 'draft' | 'approved';
}
/**
 * De dónde viene algo de una ficha (la ficha, su foto o una norma): una dirección del fabricante o, en lugar de ella, un
 * documento impreso que declara su marca (`document`, su nombre: `PRINTED_DOCUMENT_TYPE` en `catalog-policy.mjs`).
 * Nunca los dos.
 */
type CitedSource = { sourceUrl: string; document?: never } | { document: string; sourceUrl?: never };
/**
 * Fotografía de una ficha: un archivo de `src/assets/productos/` (`file`; el ancho y el alto se leen del archivo) o una
 * dirección absoluta `https` con su ancho y alto en píxeles (`url`). Nunca las dos. `sourceUrl` dice de dónde viene la
 * foto (la página del sitio del fabricante, que la ficha enlaza en el crédito bajo la foto), o `document`, el documento
 * impreso de su marca de donde viene (el crédito lo nombra como texto), y `usageConfirmed`, si su uso está confirmado,
 * que no se publica.
 */
export type ProductImage =
  | ({ file: string; alt: string; usageConfirmed: boolean } & PhotoSource)
  | ({ url: string; width: number; height: number; alt: string; usageConfirmed: boolean } & PhotoSource);
/**
 * De dónde viene una foto: como `CitedSource`, y con una página puede llevar `via`, el nombre de la tienda cuya página
 * (`sourceUrl`) publica la foto del fabricante cuando su sitio no la da; el crédito lo dice.
 */
type PhotoSource = { sourceUrl: string; via?: string; document?: never } | { document: string; sourceUrl?: never; via?: never };
/** Lo público de una fotografía (`getPublishedProducts`): con la página o el documento de donde viene (el crédito), sin su marca de uso. */
export type PublishedImage = ({ file: string; alt: string } & PhotoSource) | ({ url: string; width: number; height: number; alt: string } & PhotoSource);
export interface Product {
  id: string;
  brandId: string;
  /** Obligatorio en una ficha escrita a mano; opcional en una importada (una familia sin código propio). */
  model?: string;
  name: string;
  categoryIds: string[];
  status: EditorialStatus;
  /** Los tres, obligatorios en una ficha aprobada escrita a mano; en una importada, opcionales. Presentes, nunca vacíos. */
  description?: string;
  characteristics?: string[];
  saleUnit?: string;
  /** `manufacturerCode` es opcional: muchas tallas no tienen un código propio. Si la clave está, no puede ir vacía. */
  variants?: { id: string; label: string; manufacturerCode?: string }[];
  /**
   * Normas, de 1 a 12: la designación tal como la imprime el fabricante (`text`, una línea de 80 caracteres como máximo,
   * sin repetirse) y la página o el documento del fabricante donde consta para este producto (`sourceUrl`, no se
   * publica). Sin normas, la clave no va. Una norma se escribe solo aquí.
   */
  standards?: ({ text: string } & CitedSource)[];
  /**
   * Especificaciones, de 1 a 24 filas: el nombre (`name`, 60 caracteres como máximo, sin repetirse) y el valor (`value`,
   * 200 caracteres como máximo) como los publica el fabricante. Sin especificaciones, la clave no va.
   */
  specifications?: { name: string; value: string }[];
  /**
   * Una de dos formas (ver `ProductImage`). Opcional en cualquier estado: una ficha aprobada sin foto se publica con el
   * pictograma de su categoría. Si una ficha aprobada la lleva, con `usageConfirmed: true`.
   */
  image?: ProductImage;
  /** La página del fabricante donde se revisaron los datos (`url`) o el documento impreso de su marca (`document`). */
  source?: { url: string; checkedOn: string } | { document: string; checkedOn: string };
  approval?: { by: string; on: string; supplyConfirmed: boolean };
  documents?: { label: string; url: string }[];
}
/** Campos públicos que entrega `getPublishedProducts`: sin aprobación, fuente ni controles internos. */
export interface PublishedProduct {
  id: string;
  brandId: string;
  /** `''` en una ficha importada sin modelo. */
  model: string;
  name: string;
  categoryIds: string[];
  /** `''` cuando una ficha importada no la lleva. */
  description: string;
  /** Lista vacía cuando una ficha importada no las lleva. */
  characteristics: string[];
  /** `''` cuando una ficha importada no la lleva. */
  saleUnit: string;
  /** Sin `manufacturerCode` cuando la variante no tiene código propio. */
  variants: { id: string; label: string; manufacturerCode?: string }[];
  /** Solo el texto de cada norma, en el orden de los datos; lista vacía sin normas. */
  standards: string[];
  /** Cada fila con su nombre y su valor, en el orden de los datos; lista vacía sin especificaciones. */
  specifications: { name: string; value: string }[];
  /** `null` cuando la ficha no tiene foto. */
  image: PublishedImage | null;
  /** El documento impreso de donde sale la ficha (`source.document`); `''` cuando su fuente es una página. */
  sourceDocument: string;
  documents: { label: string; url: string }[];
}
/**
 * Campos públicos de un producto retirado que fue público (`getRetiredProducts`): solo lo que lo identifica.
 * Descripción, características, unidad, variantes, imagen y documentos ya nadie los mantiene y no se publican.
 */
export interface PublishedRetiredProduct {
  id: string;
  brandId: string;
  /** `''` en una ficha importada sin modelo. */
  model: string;
  name: string;
  categoryIds: string[];
}
export interface Catalog {
  schemaVersion: 1;
  categories: Category[];
  products: Product[];
}
