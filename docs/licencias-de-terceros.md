# Licencias de terceros

Material de terceros incluido en el repositorio y en el sitio compilado. El logotipo, los favicons y el nombre «Sercom Active» son de la propia empresa (decisión del propietario, ver `docs/ESTADO.md`) y no se listan aquí.

| Material | Dónde está | Licencia |
| --- | --- | --- |
| Tipografía Archivo (variable, ejes de peso y ancho), archivos `archivo-latin-wdth-normal.woff2` y `archivo-latin-ext-wdth-normal.woff2` del paquete npm `@fontsource-variable/archivo` 5.3.0, sin modificar | `src/assets/fonts/` | SIL Open Font License 1.1 |
| Iconos de Lucide (68, 23 de ellos heredados de Feather) | `src/assets/icons/icons.json` | ISC (Feather: MIT) |
| Iconos de Tabler Icons (7) | `src/assets/icons/icons.json` | MIT |
| Icono de WhatsApp de Simple Icons (1) | `src/assets/icons/icons.json` | CC0 1.0 |
| Fotografías de producto (51 de las fichas escritas a mano: 43 de las 46 y 8 de PIP; con las importaciones de noviembre de 2026 y la de Safe-Fit, 1,656 en total) | `src/assets/productos/` o una dirección `https`, según la ficha | La de cada foto, con su uso confirmado y su origen en la ficha (sección «Fotografías de producto») |
| Logotipos de las dieciocho marcas que manejamos | `src/assets/marcas/` | Marcas registradas de sus titulares, usadas para identificar sus productos (sección «Logotipos de las marcas») |

Solo los iconos que una página usa llegan a su HTML (se imprimen en línea al compilar). Las licencias de la tipografía y de los iconos no exigen un crédito visible en el sitio; las fotografías de producto llevan uno (sección «Fotografías de producto»).

Nada más de terceros llega al sitio compilado, salvo las fotografías de producto cuando las haya y los logotipos de las marcas: los scripts y las hojas de estilo de `dist/_astro/` salen del código del proyecto (`src/`), y Astro y las demás dependencias de `package.json` se usan para compilar y revisar, sin copiarse a la salida.

Las dependencias de `package.json` son Astro (MIT), sharp, `@astrojs/check` (MIT) y TypeScript (Apache-2.0). sharp 0.35.5 (Apache-2.0) es la biblioteca con la que Astro optimiza las imágenes; sus paquetes binarios (`@img/sharp-*`) traen libvips (LGPL-3.0-or-later) sin cambios. Está declarada con la versión exacta del lockfile porque el validador la usa para revisar que la compilación pueda leer cada foto (`scripts/product-photos.mjs`). Ninguna de ellas se copia a la salida: lo que llega son las imágenes que sharp produce.

## Tipografía Archivo · SIL Open Font License 1.1

Copyright 2020 The Archivo Project Authors (https://github.com/Omnibus-Type/Archivo). Sin nombre reservado.

El texto completo de la licencia está en `src/assets/fonts/OFL-Archivo.txt` y debe quedarse junto a los archivos de la fuente. La OFL permite usar, incrustar y redistribuir la fuente con un sitio web; no permite venderla por sí sola, y una versión modificada no puede llevar el nombre original sin permiso. Los archivos se usan sin cambios.

## Fotografías de producto

43 de las 46 fichas escritas a mano llevan una fotografía, guardada en `src/assets/productos/`; las otras 3 (de Ansell) se muestran con el pictograma de su categoría, porque ni el sitio de su fabricante deja bajar sus fotos con un programa ni se encontró una tienda que publique ese mismo modelo y lo deje bajar. De las 43, 24 vienen del sitio de su fabricante desde noviembre de 2026, y 19 se agregaron el 21 de diciembre de 2026: 8 del sitio de su fabricante (Moldex, Herhild y Duramil, que ya dejan bajarlas) y 11 de la página de una tienda (sección siguiente). Las fichas importadas traen la foto principal de su página, que el importador convierte a WebP en la misma carpeta: con las descargas de noviembre de 2026, 1,377 de las 1,397 importadas llevan foto, y el catálogo suma 1,401 fotos de 1,443 fichas; con Safe-Fit (220 fichas, todas con foto) y las 11 fichas de PIP escritas desde su folleto (ocho con foto), suma 1,629 fotos de 1,674 fichas; con las del 21 de diciembre de 2026 (19 escritas a mano y 8 importadas, estas con `mainPhotos`), 1,656. Una ficha aprobada lleva una foto de su producto o ninguna. La foto es la que el fabricante publica en su sitio, con la página de donde salió, o, para PIP, la que imprime en su folleto; no es de la empresa ni tiene una licencia común a todas:

- La ficha registra de dónde viene (`image.sourceUrl`, la página `https` de origen) y `image.usageConfirmed: true`; el validador rechaza la foto de una ficha aprobada sin las dos cosas ([`catalogo-y-actualizaciones.md`](catalogo-y-actualizaciones.md#3-flujo-para-agregar-un-producto-real), paso 4).
- Una foto guardada como archivo está en `src/assets/productos/`, que solo guarda las de fichas aprobadas porque el repositorio es público; la compilación la copia a `dist/_astro/` convertida a WebP y en varios anchos. Una foto por dirección (`image.url`) no se copia: la página la pide a ese servidor.
- Las fotografías son de sus fabricantes y vienen de sus propios sitios. La página de cada producto muestra bajo la foto el crédito «Foto: {marca}», que enlaza la página de donde viene (`image.sourceUrl`); el validador exige que esa página sea del sitio de la marca en el registro de investigación ([`catalogo-y-actualizaciones.md`](catalogo-y-actualizaciones.md#6-imágenes-documentos-y-variantes), «Crédito de la foto»).
- La foto de una tienda: desde el 21 de diciembre de 2026, por decisión de quien dirige el proyecto, cuando el sitio o el catálogo del fabricante no da la foto de un producto (su sitio bloquea la descarga con un programa, o no la publica), la ficha puede llevar la foto que publica la página de una tienda que vende ese mismo producto, del mismo modelo o código; una foto de un producto parecido nunca. La ficha lo dice en `image.via` (el nombre de la tienda), `image.sourceUrl` es la página de la tienda, y el crédito dice «Foto: {marca}, vía {tienda}» con el enlace a esa página. El validador no compara esa página con los sitios de la marca, porque el crédito ya dice de dónde viene. Son 11: nueve de Enviro Safety Products (envirosafetyproducts.com: 3M 8210, 6003, SF201AF y PELTOR X4A, Moldex 6800, Ansell 92-600 y 37-175, Lakeland TG428 y C1S428Y) y dos de WebstaurantStore (webstaurantstore.com: 3M 6200 y Ansell 11-840). La foto es del fabricante y la tienda solo la publica: se quita igual que las demás si su titular lo pide.
- PIP es la excepción: sus sitios no se pueden abrir desde aquí, y sus fotos vienen del folleto G-Tek KEV de PIP (pieza .83427, diciembre de 2016) que entregó el negocio. Son ocho: la del guante 09-K1640, el producto solo recortado de la foto de la portada sin cambiar sus píxeles, y las de cuatro guantes y tres mangas tal como las trae el folleto, cada una de un solo producto (`src/assets/productos/pip-*.jpg`). Cada ficha lo dice en `image.document` y el crédito lo nombra como texto, «Foto: PIP · Folleto G-Tek KEV de PIP (pieza .83427, diciembre de 2016)», sin enlace. Ni el folleto ni una imagen de sus páginas están en el repositorio. Las tres mangas Kut Gard de la tabla no llevan foto (ESTADO, sección 2.4).
- Una foto se quita si su fabricante lo pide, y el producto se muestra con el pictograma de su categoría. En una ficha escrita a mano (`src/data/catalog.json`) se borra `image` de la ficha y su archivo de `src/assets/productos/`. En una ficha importada (`src/data/importado/<marca>.json`) no se toca el archivo: se agrega el producto a `withoutPhoto` de la configuración de su marca (`scripts/importar/marcas/<marca>.mjs`), por su código o por su dirección, con el motivo, y se vuelve a correr la importación, que escribe la ficha sin `image` y quita la foto de la carpeta; el producto queda, también el que solo tenía su foto, y una entrada que no encuentra ningún producto se avisa ([`importar-un-catalogo.md`](importar-un-catalogo.md#volver-a-correr), «Quitar una foto que su fabricante pide quitar»).
- MCR Safety publica sus condiciones para usar las imágenes de sus productos (https://www.mcrsafety.com.mx/politicas/compartir-contenido/, leída el 23 de noviembre de 2026): nombrarla como fuente, enlazar a donde está la imagen original y quitarla si lo solicita. El sitio hace eso mismo con todas las marcas: el crédito y el retiro de arriba.
- Las condiciones de cada foto (crédito, plazo, dónde se puede usar) son las que dé su titular, y se cumplen ficha por ficha; este archivo no las lista una por una.

## Logotipos de las marcas

Desde el 22 de diciembre de 2026, por decisión de quien dirige el proyecto, «Marcas que manejamos» y la página de cada marca muestran su logotipo. Son marcas registradas de sus titulares: ninguna licencia de este repositorio las cubre. Se usan solo para identificar la marca de los productos que la empresa cotiza, sin sugerir que la empresa es su distribuidor oficial o autorizado, en sus colores y sin alterar su dibujo ([`diseno.md`](diseno.md#14-reglas)). Nadie ha pedido permiso por escrito a los titulares; si uno lo pide, su logotipo se quita borrando su archivo (la celda muestra el nombre) y su renglón de esta tabla.

Consultados el 22 de diciembre de 2026; el de Safety Guardian, el 24. «Trazo» quiere decir que el dibujo vectorial se sacó del documento tal como está; «mapa de bits», que la imagen solo se recortó a su dibujo y se redujo.

| Archivo | De dónde salió | Qué se hizo |
| --- | --- | --- |
| `3m.svg` | Simple Icons 16.41.0 (https://github.com/simple-icons/simple-icons, CC0 1.0 para el dibujo) | Trazo, en el rojo de la marca. El sitio de 3M no deja bajar archivos con un programa |
| `ansell.svg` | Catálogo general de Ansell en PDF, contraportada (el que enlaza su página en este sitio) | Trazo |
| `derma-care.webp` | https://dermacare.mx/, cabecera | Mapa de bits |
| `dupont.webp` | https://www.dupont.mx/, cabecera | Mapa de bits |
| `duramil.webp` | https://duramil.com.mx/, `Duramil_logo_360.png` | Mapa de bits |
| `espomega.svg` | https://espomega.mx/pdfs/catalogo_con_logo.pdf, margen de la página 3 | Trazo, girado a la horizontal |
| `golden-eagle.webp` | https://www.goldeneagle.com.mx/, cabecera | Mapa de bits |
| `herhild.webp` | https://herhild.com/, cabecera | Mapa de bits |
| `jyrsa.webp` | https://jyrsa.com/, cabecera | Mapa de bits |
| `lakeland.svg` | Guía de marca de Lakeland, página 2 (https://assets.lakeland.com/hi-res-images/Lakeland-Logos/Lakeland-brand-standards.pdf), la versión sin lema, que la guía admite para tamaños chicos | Trazo |
| `mcr-safety.svg` | https://www.mcrsafety.com.mx/marcas/ (imagen de la marca MCR Safety) y su catálogo de soldadura en PDF | El sitio solo lo publica en blanco sobre una foto: el perro es el trazo del catálogo y las letras se trazaron sobre esa imagen, con el rojo y el negro que el catálogo usa sobre fondo claro |
| `moldex.svg` | Catálogo de Moldex en PDF, portada (el que enlaza su página en este sitio) | Trazo. La portada lo imprime en blanco sobre azul; aquí va en ese mismo azul sobre blanco |
| `mr-seguridad.webp` | https://mrseguridad.com/, la versión sin lema | Mapa de bits |
| `msa.svg` | https://mx.msasafety.com/, versión para fondo claro | Sin cambios |
| `pip.webp` | Folleto G-Tek KEV de PIP (pieza .83427, diciembre de 2016) que entregó el negocio, portada | Mapa de bits hecho del dibujo vectorial, sin la foto del fondo |
| `safety-guardian.svg` | La imagen de marcas de la empresa (900 × 309 px, ahí mide unos 112 × 34 px), que entregó el negocio | Redibujado a mano sobre esa imagen, porque no se encontró un sitio, un catálogo ni un archivo de la marca. La imagen está estirada 1.42 veces a lo ancho y aquí se corrigió. Las letras de «SG» y «SAFETY GUARDIAN» no se distinguen bien en ella: son contornos de Archivo (OFL) inclinados, parecidos y no los originales. **Se cambia por el logotipo original en cuanto el negocio lo entregue** |
| `safe-fit.webp` | https://www.safe-fit.com/, cabecera | Mapa de bits |
| `uvex.svg` | Folleto «Honeywell Uvex SVP Series» que publica WebstaurantStore (https://www.webstaurantstore.com/documents/pdf/brochure/honeywell_uvex_svp_series_brochure.pdf), portada | Trazo, sin la palabra «Honeywell» de arriba |

## Iconos

### Resumen

| Origen | Iconos del kit | Licencia | Versión usada | Enlace a la licencia |
| --- | --- | --- | --- | --- |
| Lucide (https://github.com/lucide-icons/lucide) | 68 | ISC. 23 de ellos proceden del proyecto Feather y llevan además aviso MIT | colección Lucide de `@iconify/json` 2.2.558, actualizada el 2026-11-17; texto de licencia leído del paquete `lucide-static` 1.75.0 | https://github.com/lucide-icons/lucide/blob/main/LICENSE |
| Tabler Icons (https://github.com/tabler/tabler-icons) | 7 | MIT | 3.52.0 | https://github.com/tabler/tabler-icons/blob/master/LICENSE |
| Simple Icons (https://github.com/simple-icons/simple-icons) | 1 | CC0 1.0 Universal | 16.38.0 | https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md |
| Dibujos propios | 9 | Obra original hecha para este proyecto; no depende de ninguna licencia de terceros | — | — |
| Dibujos propios adaptados de Lucide | 2 | ISC (obra derivada de Lucide) | — | https://github.com/lucide-icons/lucide/blob/main/LICENSE |

### Qué exigen estas licencias

- Ninguna exige mostrar un crédito visible en las páginas del sitio.
- ISC y MIT piden que el aviso de copyright y el texto del permiso acompañen a las copias del material. La forma más simple y sin impacto visual de cumplirlo: conservar este archivo en el repositorio junto a los iconos (`src/assets/icons/icons.json`). No hace falta enlazarlo desde el diseño.
- CC0 1.0 no impone condiciones de uso sobre el dibujo.
- Las licencias cubren el dibujo SVG. No cubren los derechos de marca de los glifos de marcas comerciales (ver la última sección).

### Lucide · ISC

Proyecto: https://github.com/lucide-icons/lucide · sitio: https://lucide.dev · licencia: https://github.com/lucide-icons/lucide/blob/main/LICENSE

Iconos del kit tomados de Lucide sin cambios en el trazo (68). Donde el nombre del kit difiere, se indica el nombre original:

`cat-cabeza` ← `hard-hat`, `cat-vial-y-senalizacion` ← `traffic-cone`, `search`, `menu`, `close` ← `x`, `chevron-down`, `chevron-right`, `chevron-left`, `arrow-right`, `arrow-up-right`, `mail`, `phone`, `clock`, `map-pin`, `clipboard-list`, `plus`, `minus`, `check`, `check-circle` ← `circle-check`, `file-text`, `download`, `sliders` ← `sliders-horizontal`, `filter` ← `funnel`, `tag`, `package`, `box`, `help-circle` ← `circle-question-mark`, `message-circle`, `shield-check`, `truck`, `info`, `copy`, `home` ← `house`, `layout-grid`, `building` ← `building-complex`, `factory`, `user`, `headset`, `sparkles`, `external-link`, `trash`, `pencil`, `chevron-up`, `arrow-left`, `arrow-up`, `list`, `x-circle` ← `circle-x`, `alert-circle` ← `circle-exclamation-point`, `alert-triangle` ← `triangle-exclamation-point`, `clipboard-plus`, `clipboard-check`, `message-circle-question` ← `message-circle-question-mark`, `send`, `share` ← `share-2`, `link`, `qr-code`, `printer`, `image`, `image-off`, `eye`, `file-down`, `book-open`, `ruler`, `layers`, `rotate-ccw`, `loader` ← `loader-circle`, `handshake`, `users`

Adaptaciones propias construidas sobre trazos de Lucide (2): `cat-ojos-y-cara` (a partir de `lucide:rectangle-goggles` y `lucide:glasses`); `cat-ojos-y-cara-goggles` (a partir de `lucide:rectangle-goggles`).

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

#### Parte heredada de Feather · MIT

El archivo de licencia de Lucide indica que una lista de iconos deriva del proyecto Feather y queda bajo licencia MIT. De esa lista, el kit usa 23:

`search`, `close` (Feather `x`), `chevron-down`, `chevron-right`, `chevron-left`, `arrow-right`, `arrow-up-right`, `clock`, `plus`, `minus`, `check`, `download`, `help-circle`, `info`, `external-link`, `trash`, `chevron-up`, `arrow-left`, `arrow-up`, `x-circle`, `alert-circle`, `alert-triangle`, `link`

```text
The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Tabler Icons · MIT

Proyecto: https://github.com/tabler/tabler-icons · licencia: https://github.com/tabler/tabler-icons/blob/master/LICENSE

Iconos del kit tomados de Tabler Icons (7): `zoom-question`, `whatsapp-outline` ← `brand-whatsapp`, `facebook` ← `brand-facebook`, `instagram` ← `brand-instagram`, `youtube` ← `brand-youtube`, `tiktok` ← `brand-tiktok`, `linkedin` ← `brand-linkedin`.

Se usan porque Lucide no ofrece una lupa con interrogación ni glifos de marcas. Comparten rejilla de 24 px, trazo 2 y extremos redondos con Lucide.

```text
MIT License

Copyright (c) 2020-2026 Paweł Kuna

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Simple Icons · CC0 1.0 Universal

Proyecto: https://github.com/simple-icons/simple-icons · licencia: https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md · identificador SPDX: `CC0-1.0`

Icono del kit tomado de Simple Icons (1): `whatsapp`. Es el único icono relleno del kit (`strokeBased: false`).

CC0 es una dedicación al dominio público: no pide aviso ni atribución. El texto completo está en el enlace de la licencia. Simple Icons advierte en su archivo `DISCLAIMER.md` que el hecho de que el proyecto esté bajo CC0 no implica que cada logotipo lo esté, y pide a quien los use revisar las pautas de marca de cada titular y obtener los permisos que correspondan.

### Dibujos propios

Iconos dibujados para este proyecto sobre la misma rejilla y con el mismo trazo que Lucide (9): `cat-manos`, `cat-respiratoria`, `cat-auditiva`, `cat-alturas`, `cat-ropa`, `cat-calzado`, `cat-soldadura`, `cat-vial-y-senalizacion-flat`, `cat-respiratoria-n95`.

Son obra original. No requieren aviso de terceros. Los iconos de categoría que sí vienen de Lucide tal cual son `cat-cabeza` (`hard-hat`) y `cat-vial-y-senalizacion` (`traffic-cone`).

### Marcas registradas

Los glifos `whatsapp`, `whatsapp-outline`, `facebook`, `instagram`, `youtube`, `tiktok`, `linkedin` representan marcas de sus respectivos titulares. Las licencias CC0 y MIT cubren únicamente el dibujo, no el derecho de marca.

- Usarlos solo para identificar el canal de contacto o el perfil propio de la empresa en cada servicio, sin sugerir patrocinio ni asociación.
- WhatsApp: Simple Icons remite a la página oficial de recursos de marca, https://about.meta.com/brand/resources/whatsapp/whatsapp-brand (consultada el 2026-11-18). Esa página pide usar los logotipos oficiales descargados de allí, no modificar sus colores, no combinarlos con otros logotipos, no usar el nombre como verbo y escribir siempre "WhatsApp" con W y A mayúsculas. Un glifo de un solo color como el de este kit es la práctica habitual en botones del tipo "Cotizar por WhatsApp", pero no es el recurso oficial. Si se quiere cumplimiento estricto, descargar el glifo oficial desde esa página y sustituir el cuerpo de `whatsapp`.
- LinkedIn figura como retirado (`hidden`) en los datos de Simple Icons 16.38.0, por eso el kit solo trae el contorno de Tabler Icons, como opción.
- Los contornos de redes sociales están en el grupo `ui-extra` y son opcionales: solo hacen falta si el sitio enlaza perfiles de la empresa.
