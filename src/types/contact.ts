// Tipos de los enlaces de contacto, de las plantillas de mensaje (`src/lib/contact.mjs`) y de los borradores que arma
// el navegador (`src/lib/contact-core.mjs`).

/** Campos de `src/data/business.json` que usan los enlaces y los mensajes. */
export interface ContactSettings {
  /** Nombre del negocio, por ejemplo «Sercom Active». */
  name: string;
  /** Nombre con el que se saluda en los mensajes, por ejemplo «Yosmara». */
  contactFirstName: string;
  email: string;
  /** Número de WhatsApp tal como se usa en `wa.me`: solo dígitos, sin normalizar. */
  whatsappDigits: string;
  /** Número tal como lo muestran las páginas («+52 1 221 400 2219»): sus cifras son exactamente `whatsappDigits`. */
  whatsappDisplay: string;
}

/** Datos de contacto que las páginas muestran. No incluye la dirección: no se publica hasta confirmar la atención presencial. */
export interface ContactDetails {
  /** «Sercom Active». */
  readonly businessName: string;
  /** «Atención comercial en Puebla»: franja de servicio, pie, contacto y descripciones de las páginas. */
  readonly locationLabel: string;
  /** Lo que se vende y dónde: solo el título de la portada, «Sercom Active · Equipo de protección personal en Puebla» (R-COPY-15). */
  readonly titleLabel: string;
  /** Nombre completo de la persona que atiende. */
  readonly contactName: string;
  /** Nombre de pila, para frases como «Yosmara revisa opciones…». */
  readonly contactFirstName: string;
  /** Iniciales para el monograma («YT»); no hay fotografía. */
  readonly contactInitials: string;
  readonly email: string;
  /** Número tal como se muestra: «+52 1 221 400 2219». */
  readonly whatsappDisplay: string;
  /** Horario completo: «Lunes a viernes de 9:00 a 18:00. Sábado y domingo cerrado.» */
  readonly hoursText: string;
  /** Horario corto para espacios estrechos: «Lunes a viernes de 9:00 a 18:00». */
  readonly hoursShortText: string;
}

/** Producto al que se refiere un mensaje. Las partes vacías se omiten del texto. */
export interface ProductReference {
  brandName?: string | null;
  code?: string | null;
  name?: string | null;
  /** Dirección absoluta de la página del producto; si falta, el mensaje no lleva la línea «Enlace». */
  url?: string | null;
  /**
   * Solo el mensaje de cotizar un producto (`product`): la variante ya escrita para la línea «Variante (talla o
   * color)», la de un producto con una sola variante (`onlyVariantText` de quote-list.mjs). Sin ella la línea va vacía.
   */
  variant?: string | null;
}

export interface EmailParts {
  subject?: string | null;
  body?: string | null;
}

/** Textos de los mensajes. Devuelven texto plano con saltos de línea `\n`. */
export interface ContactMessages {
  general(): string;
  product(product: ProductReference): string;
  list(): string;
  specialRequest(options?: { query?: string | null }): string;
  brand(brandName: string): string;
  category(categoryName: string): string;
  datasheet(product: ProductReference): string;
  /** Producto retirado: pide una alternativa. Lleva la línea «Enlace» solo si hay `url`. */
  retired(product: ProductReference): string;
}

/** Asuntos de correo, uno por cada mensaje. */
export interface ContactSubjects {
  general(): string;
  product(product: Pick<ProductReference, 'brandName' | 'code'>): string;
  list(): string;
  specialRequest(): string;
  brand(brandName: string): string;
  category(categoryName: string): string;
  datasheet(product: Pick<ProductReference, 'brandName' | 'code'>): string;
  /** «Consulta de alternativas: Marca CÓDIGO»; sin marca ni código, «Consulta de alternativas». */
  retired(product: Pick<ProductReference, 'brandName' | 'code'>): string;
}

/** Los dos canales para un mismo mensaje. */
export interface ContactLinkPair {
  /** `https://wa.me/<dígitos>?text=...` */
  whatsapp: string;
  /** `mailto:<correo>?subject=...&body=...` */
  mailto: string;
  subject: string;
  text: string;
}

/** Enlaces listos para `href`, uno por cada mensaje. */
export interface ContactLinks {
  general(): ContactLinkPair;
  product(product: ProductReference): ContactLinkPair;
  list(): ContactLinkPair;
  specialRequest(options?: { query?: string | null }): ContactLinkPair;
  brand(brandName: string): ContactLinkPair;
  category(categoryName: string): ContactLinkPair;
  datasheet(product: ProductReference): ContactLinkPair;
  retired(product: ProductReference): ContactLinkPair;
}

export interface Contact {
  /** Abre WhatsApp con el texto como borrador. Sin texto devuelve solo `https://wa.me/<dígitos>`. */
  whatsappUrl(text?: string | null): string;
  /** Abre el correo con asunto y cuerpo como borrador. */
  mailtoUrl(parts?: EmailParts): string;
  messages: ContactMessages;
  subjects: ContactSubjects;
  contactLinks: ContactLinks;
}

/** Canal de un enlace de contacto: `https://wa.me/…` o `mailto:…`. */
export type LinkChannel = 'whatsapp' | 'mailto';

/** Resultado de `draftLinks`: los enlaces en el mismo orden y si el texto cupo en todos. */
export interface DraftLinks {
  hrefs: string[];
  /** `false`: algún enlace pasaba de su límite y todos los de WhatsApp y correo vuelven sin texto. */
  fits: boolean;
}

/** Partes de un renglón del mensaje de lista (`listItem`). Las vacías se omiten. */
export interface ListItemParts {
  brandName?: string | null;
  code?: string | null;
  name?: string | null;
  /** Cantidad con su unidad, ya escrita: «12 pares». */
  quantity?: string | null;
  /** Variante, ya escrita: «Talla 8 (EJ-1001-8)» o «talla o color por definir». */
  variant?: string | null;
}

/** Partes del mensaje de lista (`composeListMessage`). */
export interface ListMessageParts {
  /** Primera línea del mensaje: la de la plantilla, leída del enlace con `messageOf(href).split('\n')[0]`. */
  opening: string;
  /** Renglones ya escritos (`listItem`); aquí se numeran. */
  items?: readonly string[];
  /** Lo que el visitante escribió aparte; puede tener varias líneas. */
  note?: string;
  /** Ciudad o código postal de entrega. */
  delivery?: string;
  /** Fecha requerida, como la escribió el visitante. */
  date?: string;
}
