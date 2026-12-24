// Tipos de los filtros combinables del catálogo (`src/lib/catalog-filters.mjs`).

/** Parámetro de la dirección de un grupo de filtros: `?categoria=…` o `?marca=…`. */
export type FacetParam = 'categoria' | 'marca';

/** Lo que necesita `productFacets` de un producto (la forma pública lo tiene). */
export interface FacetProduct {
  readonly categoryIds: readonly string[];
  /** `null` cuando la marca no tiene página (los ejemplos): la opción toma el id de `brandName`. */
  readonly brandId: string | null;
  readonly brandName: string;
}

/** Una opción de un grupo. */
export interface FacetOption {
  /** Id de la dirección: el de la categoría o de la marca, o `facetId(brandName)` para una marca sin página. */
  readonly id: string;
  /** Nombre visible: el de la categoría o de la marca. */
  readonly label: string;
  /** Productos de la lista con esta opción, al compilar. */
  readonly count: number;
}

/** Un grupo de filtros: un parámetro con sus opciones. */
export interface FacetGroup {
  readonly param: FacetParam;
  /** «Categorías» o «Marcas». */
  readonly label: string;
  readonly options: readonly FacetOption[];
}

/** Opciones marcadas, por grupo, en el orden de la dirección. */
export interface CatalogFilters {
  categoria: string[];
  marca: string[];
}

/**
 * Estado del catálogo: la búsqueda (`displayQuery`), las opciones marcadas y la página de resultados (1 si la dirección
 * no la dice).
 */
export interface CatalogState {
  query: string;
  filters: CatalogFilters;
  page: number;
}

/** Un producto del catálogo, como lo lee `applyCatalogState`: sus textos de búsqueda y de filtros. */
export interface CatalogItem {
  /** Su texto de búsqueda (`searchText`). */
  readonly search: string;
  /** Sus fichas de filtro (`facetText`). */
  readonly facets: string;
}

/**
 * La foto de una tarjeta, ya resuelta: de src/assets/productos/, con los archivos que nombra la tarjeta (uno por ancho
 * de `photoWidths('card', width)`, de menor a mayor), o por dirección. Ancho y alto son los del original.
 */
export type CardPhoto =
  | { readonly width: number; readonly height: number; readonly alt: string; readonly files: readonly string[] }
  | { readonly width: number; readonly height: number; readonly alt: string; readonly url: string };

/**
 * Lo que necesita una tarjeta del catálogo de un producto: lo que la compilación toma de la forma pública y lo que el
 * navegador lee del índice (`parseCatalogIndex`). Con esto y nada más se arma la tarjeta (`cardFields`).
 */
export interface CardProduct {
  readonly id: string;
  /** `/productos/{id}/` */
  readonly url: string;
  readonly name: string;
  /** `''` sin código propio. */
  readonly code: string;
  /** `null` para una marca sin página (los ejemplos). */
  readonly brandId: string | null;
  readonly brandName: string;
  readonly categoryIds: readonly string[];
  readonly categoryNames: readonly string[];
  readonly variants: readonly { readonly code: string; readonly label: string }[];
  /** Las palabras de su ficha, para la búsqueda (`productKeywords`): solo en el índice, y solo si las tiene. */
  readonly keywords?: readonly string[];
  readonly photo: CardPhoto | null;
  readonly isExample: boolean;
}

/**
 * Qué dice el estado sin resultados del catálogo (`emptySituation`): hay búsqueda y filtros (`'both'`), solo filtros
 * (`'filters'`) o solo búsqueda (`'query'`, también cuando no hay ninguna de las dos).
 */
export type CatalogEmptySituation = 'both' | 'filters' | 'query';

/** Resultado de `applyCatalogState`. */
export interface CatalogResult {
  /** Por tarjeta, en el orden de `items`: ¿se muestra? */
  visible: boolean[];
  /** Tarjetas visibles. */
  count: number;
  /** Por grupo y opción: tarjetas que se verían marcando solo esa opción en su grupo, con lo demás como está. */
  optionCounts: Record<FacetParam, Record<string, number>>;
}
