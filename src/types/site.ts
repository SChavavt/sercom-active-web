// Formas públicas de los datos del sitio (lo que las páginas pueden imprimir).
// Las produce `src/lib/site-data-core.mjs`; las páginas las reciben desde `src/lib/site-data.mjs`.
// Ninguna incluye aprobación, fuente, estado editorial ni datos del registro de investigación.

/** `production`: solo lo aprobado. `preview`: además categorías en borrador y productos de ejemplo. */
export type SiteMode = 'production' | 'preview';

/** Clase de un enlace de marca: el catálogo en PDF, el catálogo en línea o el sitio del fabricante. */
export type ManufacturerLinkKind = 'pdf' | 'online' | 'site';

/** Enlace de una marca al sitio de su fabricante: su catálogo en PDF, su catálogo en línea o su sitio. */
export interface ManufacturerLink {
  /** Una de `MANUFACTURER_LINK_LABELS` (`site-data-core.mjs`), la que corresponde a `kind`. */
  readonly label: string;
  readonly url: string;
  readonly kind: ManufacturerLinkKind;
  /** Solo en el PDF: la edición y el tamaño que se conocen («Edición 2026 v2 · 49 MB»); `null` sin ellos y en los demás. */
  readonly detail: string | null;
}

export interface PublicCategory {
  readonly id: string;
  /** Nombre completo, por ejemplo «Protección de manos». */
  readonly name: string;
  /** Nombre corto para menús y mosaicos, por ejemplo «Manos». */
  readonly shortName: string;
  /** Línea orientativa de subcategorías; cadena vacía si no hay. */
  readonly summary: string;
  /** `true` cuando la categoría sigue en borrador (solo se ve en la vista previa). */
  readonly isDraft: boolean;
  /** Productos públicos de la categoría en el modo actual. */
  readonly productCount: number;
  /** `/categorias/{id}/` */
  readonly url: string;
}

export interface PublicBrand {
  readonly id: string;
  readonly name: string;
  /** `supplier`: proveedor (hoy Espomega); no tiene productos propios. */
  readonly kind: 'brand' | 'supplier';
  /** De cero a tres enlaces, en este orden: catálogo en PDF, catálogo en línea y sitio del fabricante. */
  readonly manufacturerLinks: readonly ManufacturerLink[];
  /**
   * Los nombres de los documentos impresos del fabricante que la marca declara (`printedDocuments` de brands.json), de
   * donde salen fichas suyas que no citan una página; la página de la marca los nombra como texto. Lista vacía sin
   * ninguno.
   */
  readonly printedDocuments: readonly string[];
  /** `true` si la marca tiene un catálogo del fabricante (en PDF o en línea): sale en «Catálogos de los fabricantes». */
  readonly hasCatalog: boolean;
  /** Productos públicos de la marca en el modo actual (los ejemplos no cuentan: no tienen marca real). */
  readonly productCount: number;
  /** `/marcas/{id}/` */
  readonly url: string;
}

export interface PublicVariant {
  readonly id: string;
  readonly label: string;
  /** Código del fabricante para la variante; cadena vacía si la variante no tiene código propio. */
  readonly code: string;
}

/**
 * Fotografía de un producto, en una de dos formas: un archivo de `src/assets/productos/` que la compilación optimiza
 * (`file`; el ancho y el alto se leen del archivo) o una dirección que la página usa tal cual, con su ancho y alto
 * (`url`). La dibuja `ProductPhoto.astro`.
 */
export type PublicImage = PublicFileImage | PublicUrlImage;

/**
 * De dónde viene la foto: la página `https` del fabricante (`sourceUrl`), que la ficha enlaza en el crédito bajo la foto,
 * o el documento impreso de su marca (`document`), que el crédito nombra como texto. Nunca los dos. Con una página, `via`
 * es el nombre de la tienda que publica esa foto del fabricante, cuando su sitio no la da: el crédito lo dice.
 */
export type PublicPhotoSource = { readonly sourceUrl: string; readonly via?: string; readonly document?: never } | { readonly document: string; readonly sourceUrl?: never; readonly via?: never };

export type PublicFileImage = {
  /** Nombre del archivo en `src/assets/productos/`, sin carpeta. */
  readonly file: string;
  readonly alt: string;
} & PublicPhotoSource;

export type PublicUrlImage = {
  /** Dirección absoluta `https`. */
  readonly url: string;
  /** Ancho y alto de la foto en píxeles. */
  readonly width: number;
  readonly height: number;
  readonly alt: string;
} & PublicPhotoSource;

export interface PublicDocument {
  readonly label: string;
  readonly url: string;
}

/** Una fila de «Especificaciones»: el nombre y el valor como los publica el fabricante. */
export interface PublicSpecification {
  readonly name: string;
  readonly value: string;
}

/** Forma única para dibujar un producto, sea una ficha aprobada o un ejemplo de la vista previa. */
export interface PublicProduct {
  readonly id: string;
  /** `/productos/{id}/` */
  readonly url: string;
  readonly name: string;
  /** `null` en los ejemplos: no pertenecen a una marca real y no tienen página de marca. */
  readonly brandId: string | null;
  /** Nombre visible de la marca; en los ejemplos, «Marca de ejemplo», «Marca de ejemplo Beta» o «Marca de ejemplo Gamma». */
  readonly brandName: string;
  /** Modelo o código exacto del fabricante; `''` en un producto importado sin código propio (la página no lo imprime). */
  readonly code: string;
  readonly categoryIds: readonly string[];
  /** Nombres de las categorías, en el mismo orden que `categoryIds`. */
  readonly categoryNames: readonly string[];
  /** `''` cuando un producto importado no lleva descripción. */
  readonly summary: string;
  /** Lista vacía cuando un producto importado no las lleva. */
  readonly characteristics: readonly string[];
  /** `''` cuando un producto importado no la lleva. */
  readonly saleUnit: string;
  readonly variants: readonly PublicVariant[];
  /** Normas del fabricante, solo su texto, en el orden de los datos; lista vacía sin normas y en todos los ejemplos. */
  readonly standards: readonly string[];
  /** Especificaciones del fabricante, cada fila con su nombre y su valor; lista vacía sin ellas y en todos los ejemplos. */
  readonly specifications: readonly PublicSpecification[];
  /** `null` cuando no hay fotografía (una ficha aprobada sin foto y todos los ejemplos): la página muestra el icono de la categoría. */
  readonly image: PublicImage | null;
  /**
   * El documento impreso de su fabricante de donde sale la ficha, que la página nombra como texto al final de los datos;
   * `''` cuando su fuente es una página del fabricante y en todos los ejemplos.
   */
  readonly sourceDocument: string;
  readonly documents: readonly PublicDocument[];
  /** `true` solo en los ejemplos de la vista previa: la página debe mostrar la etiqueta «Ejemplo». */
  readonly isExample: boolean;
}

/**
 * Producto retirado que fue público (R-STATE-04): conserva una página informativa en su dirección, con solo lo que
 * lo identifica. No está en `products`: ningún listado, conteo, búsqueda ni selección lo incluye.
 */
export interface PublicRetiredProduct {
  readonly id: string;
  /** `/productos/{id}/`, la misma dirección que tuvo. */
  readonly url: string;
  readonly name: string;
  /** `null` en el ejemplo retirado de la vista previa. */
  readonly brandId: string | null;
  readonly brandName: string;
  /** `''` en un producto importado sin código propio. */
  readonly code: string;
  /** Solo sus categorías públicas en el modo actual; puede quedar vacía. */
  readonly categoryIds: readonly string[];
  readonly categoryNames: readonly string[];
  /** `true` en el ejemplo retirado de la vista previa: la página muestra la etiqueta «Ejemplo». */
  readonly isExample: boolean;
}

/** Identificadores para `getStaticPaths()` en el modo actual. */
export interface SitePaths {
  readonly categoryIds: readonly string[];
  readonly brandIds: readonly string[];
  readonly productIds: readonly string[];
}

export interface SiteData {
  readonly mode: SiteMode;
  readonly isPreview: boolean;
  readonly categories: readonly PublicCategory[];
  readonly brands: readonly PublicBrand[];
  /** Productos públicos en el orden del catálogo (product-order.mjs: una marca por turnos); los ejemplos al final. */
  readonly products: readonly PublicProduct[];
  readonly paths: SitePaths;
  getCategory(id: string): PublicCategory | undefined;
  getBrand(id: string): PublicBrand | undefined;
  getProduct(id: string): PublicProduct | undefined;
  /** Retirados públicos en el modo actual, en el orden del catálogo (los ejemplos al final, solo en la vista previa). */
  readonly retiredProducts: readonly PublicRetiredProduct[];
  getRetiredProduct(id: string): PublicRetiredProduct | undefined;
  /**
   * Productos de una categoría, en el orden de su listado (product-order.mjs: una marca por turnos), calculado una vez
   * por compilación; cada llamada entrega una lista nueva. Vacía si la categoría no existe o no es pública.
   */
  productsByCategory(id: string): PublicProduct[];
  /**
   * Productos de una marca, en el orden de su listado (product-order.mjs: por categoría), calculado una vez por
   * compilación; cada llamada entrega una lista nueva. Vacía si la marca no existe.
   */
  productsByBrand(id: string): PublicProduct[];
  /** Selección variada para la portada: recorre las categorías por turnos. Por defecto, hasta ocho. */
  featuredProducts(limit?: number): PublicProduct[];
  /**
   * «Más productos…» de la ficha de un producto o de un retirado (product-order.mjs, createMoreProducts): hasta `limit`
   * (cuatro por omisión) de la primera categoría del producto, los que le siguen en su anillo; `fromCategory` es
   * `false` cuando ningún otro producto tiene esa categoría, y entonces la lista es una selección del catálogo.
   */
  moreProducts(id: string, limit?: number): { fromCategory: boolean, items: PublicProduct[] };
  /** El idioma de un documento impreso de un fabricante (`en`), por su nombre; `undefined` si está en español. */
  documentLanguage(name: string): 'en' | undefined;
}

/** Datos que recibe `createSiteData`. Se validan al construir; por eso llegan sin tipo estricto. */
export interface SiteSources {
  mode: SiteMode;
  /** Contenido de `src/data/catalog.json`. */
  catalog: unknown;
  /** Contenido de `src/data/brands.json`. */
  brands: unknown;
  /** Contenido de `src/data/preview/example-products.json`. Se ignora en modo producción. */
  exampleProducts?: unknown;
}

/** Registro de `src/data/brands.json`. */
export interface BrandRecord {
  id: string;
  name: string;
  kind: 'brand' | 'supplier';
  /** De cero a tres; solo el PDF lleva `edition` y `megabytes` (los valida `validateBrands`). */
  manufacturerLinks: { label: string; url: string; edition?: string; megabytes?: number }[];
  /**
   * Opcional: los documentos impresos del fabricante que pueden citar las fichas de la marca en lugar de una dirección,
   * cada uno con su nombre, su fecha (AAAA-MM o AAAA-MM-DD) y, si no está en español, su idioma. Los valida `validateBrands`; `crossCheckBrands` exige que
   * el registro de investigación declare los mismos.
   */
  printedDocuments?: { name: string; date: string; language?: 'en' }[];
}

/** Registro de `src/data/preview/example-products.json`. No es una ficha del catálogo. */
export interface ExampleProductRecord {
  id: string;
  name: string;
  /** Una de `EXAMPLE_BRAND_NAMES` (`site-data-core.mjs`). */
  brandName: string;
  code: string;
  categoryIds: string[];
  saleUnit: string;
  summary: string;
  characteristics: string[];
  /** Puede estar vacía: un producto sin variantes. */
  variants: { id: string; label: string; code: string }[];
  /** `true`: ejemplo de producto retirado (solo tiene su página informativa; no entra en ningún listado). */
  retired?: boolean;
}

/** Campos de un producto que usa la búsqueda. */
export type SearchableProduct = Pick<PublicProduct, 'name' | 'brandName' | 'code' | 'categoryNames'> & {
  readonly variants: readonly Pick<PublicVariant, 'code' | 'label'>[];
  /** Las palabras de su ficha que llegan en el índice del catálogo (`productKeywords`, search-keywords.mjs). */
  readonly keywords?: readonly string[];
};

/** Rutas del sitio. Todas terminan en diagonal. */
export interface SiteRoutes {
  readonly home: string;
  readonly catalog: string;
  readonly brands: string;
  readonly quoteList: string;
  readonly specialRequest: string;
  readonly contact: string;
  readonly privacy: string;
  category(id: string): string;
  brand(id: string): string;
  /** Página `page` del listado de una categoría: la 1 (o menos) es `/categorias/{id}/`; las demás, `/categorias/{id}/pagina/{n}/`. */
  categoryPage(id: string, page: number): string;
  /** Página `page` del listado de una marca: la 1 (o menos) es `/marcas/{id}/`; las demás, `/marcas/{id}/pagina/{n}/`. */
  brandPage(id: string, page: number): string;
  /** Página `page` del catálogo: la 1 (o menos) es `/catalogo/`; las demás, `/catalogo/pagina/{n}/`. */
  catalogPage(page: number): string;
  product(id: string): string;
  /** `/marcas/#catalogos`: la sección «Catálogos de los fabricantes» de la lista de marcas. */
  readonly brandCatalogs: string;
  /** `/catalogo/?q=...`; sin consulta devuelve `/catalogo/`. */
  search(query?: string | null): string;
}

/** La imagen con que se comparte una página (`og:image`), con una ruta de este sitio. */
export interface ShareImage {
  readonly src: string;
  readonly type: 'image/png' | 'image/jpeg';
  readonly width: number;
  readonly height: number;
  readonly alt: string;
}

/** Los enlaces de contacto del encabezado y de la barra fija del celular. */
export interface PageContact {
  readonly whatsapp: string;
  readonly mailto: string;
  /** Ruta de la ficha, cuando el mensaje todavía no lleva su dirección (`data-page-link`). */
  readonly pageLink?: string;
  /** El mensaje es el de un producto: «Agregar a mi cotización» lo completa (`data-quote-direct`). */
  readonly quote?: boolean;
}
