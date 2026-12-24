# Sercom Active · catálogo web

Sitio de presentación y catálogo de Sercom Active, con atención comercial en Puebla por Yosmara del Rocío Torres Pérez. Muestra categorías, marcas y productos de equipo de protección y seguridad industrial, sin precios: la única acción comercial es pedir una cotización con un mensaje de WhatsApp o de correo que el cliente revisa y envía.

## Estado

**El sitio está publicado en <https://sercom-catalogo.vercel.app> desde diciembre de 2026,** y desde el 24 de diciembre en su versión pública: sin el aviso de sitio en preparación y abierto a los buscadores. Cada cambio que entra en `main` se publica solo, si pasa todas las revisiones. Los pasos 1 (diseño y navegación completa) y 2 (buscador, filtros y «Mi cotización») están aprobados; del paso 3 (el catálogo con productos reales) están en `main` la primera entrega (15 de diciembre de 2026) y la segunda, el catálogo completo (17 de diciembre de 2026, solicitud de cambios n.º 4). Faltan las confirmaciones del negocio y las pruebas en teléfonos reales.

| Paso | Contenido | Estado |
| --- | --- | --- |
| 1 | Diseño y navegación completa | Aprobado el 22 de noviembre de 2026 (solicitud de cambios n.º 1) |
| 2 | Buscador, filtros y «Mi cotización» | Aprobado el 23 de noviembre de 2026 (solicitud de cambios n.º 2) |
| **3** | **Catálogo con los productos de los proveedores** | **En curso. Primera entrega integrada el 15 de diciembre de 2026 (solicitud de cambios n.º 3): 46 productos reales aprobados, el catálogo de cada fabricante a la vista y quince marcas. Segunda entrega (solicitud de cambios n.º 4): el catálogo en páginas, la búsqueda sobre un índice y el importador de los catálogos de los fabricantes** |
| 4 | Publicación y QR | Publicado; falta probar los contactos en teléfonos reales y decidir si habrá dominio propio |

- Todas las páginas existen con el diseño «Lámina técnica» que eligió el propietario: portada, catálogo, categorías, marcas, ficha de producto, «Cotizar mi lista», solicitud especial, contacto, privacidad y la página de error.
- Con el paso 2, el catálogo se filtra por categoría y por marca, combinadas entre sí y con la búsqueda, que encuentra también plurales y algunos sinónimos; desde la ficha se regresa a los mismos resultados. Cada ficha tiene «Agregar a mi cotización», con talla o color, cantidad y unidad. La lista se guarda solo en el navegador del visitante (no hay servidor, cuenta ni cookies) y en «Cotizar mi lista» se cambia, se completa y se convierte en un mensaje que el visitante envía por WhatsApp o por correo, o copia con «Copiar solicitud»; si el mensaje es demasiado largo para un enlace, la página pide copiarlo y pegarlo. La solicitud especial arma su mensaje con cinco campos. Sin JavaScript, cada página sigue funcionando como en el paso 1.
- Con la primera entrega del paso 3, el catálogo empezó con las diez categorías y 46 productos reales de 14 marcas: 24 con la foto que publica su fabricante, con su crédito, y 22 con el pictograma de su categoría. Cada marca enlaza el catálogo que publica su fabricante, en PDF o en línea, y «Marcas que manejamos» lista quince nombres. La búsqueda lee también las tallas y los colores de cada producto. Una versión de revisión aparte muestra además productos de ejemplo marcados como «Ejemplo», que no son artículos reales.
- El 23 de noviembre de 2026 quien dirige el proyecto cambió la meta del paso 3: ya no es un piloto de 30 a 50 productos, sino todos los que los proveedores publican en Internet, por categorías. Los carga el importador, marca por marca: con lo que se bajó en noviembre de 2026 de los sitios de ocho fabricantes (1,891 páginas de producto), escribe 1,397 fichas; con Safe-Fit, la marca dieciséis, que entró el 17 de diciembre de 2026 con 220 fichas, son 1,617. PIP, la marca diecisiete, entró el 21 de diciembre de 2026 con los 11 guantes y mangas de su folleto G-Tek KEV, que entregó el negocio: sus fichas se escriben a mano desde el folleto, con su texto tal como lo imprime (en inglés), y cada una lo nombra como su fuente, sin enlace, porque los sitios de PIP no se pueden abrir desde aquí. El sitio compilado tiene 1,674 productos, 1,655 con foto. Cómo se importa una marca y cómo llega al sitio publicado: [`docs/importar-un-catalogo.md`](docs/importar-un-catalogo.md); las fichas importadas van en `src/data/importado/`, una por marca.
- Lo que el negocio debe confirmar, lo verificado y lo pendiente: [`docs/ESTADO.md`](docs/ESTADO.md). El plan de los cuatro pasos: [`docs/plan-de-trabajo.md`](docs/plan-de-trabajo.md).

El sitio es de Sercom Active en su identidad. Técnicamente es un proyecto aparte: nunca modifica `sercomactive.com` ni supone acceso a ese dominio.

El repositorio ([SChavavt/sercom-active-web](https://github.com/SChavavt/sercom-active-web)) es público por decisión del propietario. No se agregan secretos, documentos de clientes ni información comercial confidencial.

## Alojamiento

El sitio está en Vercel, que compila `main` con la orden de `vercel.json` y publica el resultado. Un sitio comercial necesita un plan que lo permita (el gratuito, Hobby, es solo para uso personal o no comercial). Cloudflare Pages, la propuesta inicial, sigue siendo la alternativa. La dirección está escrita en un solo lugar (`PUBLIC_SITE_URL`, `src/lib/build-mode.mjs`), así que pasar a un dominio propio es cambiar una línea. Detalle en [`docs/publicacion.md`](docs/publicacion.md) y [`docs/arquitectura.md`](docs/arquitectura.md).

## Cómo ejecutarlo

Se necesita Node.js 24 y npm. Las versiones están fijadas en `package-lock.json`. El proyecto funciona sin archivo `.env`.

| Comando | Qué hace |
| --- | --- |
| `npm ci` | Instala las dependencias exactas del archivo de bloqueo. |
| `npm run dev` | Abre un servidor local de desarrollo con la vista previa (con ejemplos). |
| `npm run validate:catalog` | Valida los datos del catálogo, las marcas y los ejemplos. |
| `npm run check` | Valida los datos y revisa los tipos del código. |
| `npm test` | Ejecuta las pruebas automáticas. |
| `npm run build` | Genera la versión de producción en `dist/`. |
| `npm run build:preview` | Genera la vista previa con ejemplos en `dist-preview/`. |
| `npm run preview` | Sirve localmente `dist/` ya generada. Solo corre uno a la vez; se detiene con Ctrl+C o, si quedó en segundo plano (con `--background`, o porque Astro detectó que lo ejecuta un agente automatizado), con `npx astro preview stop`. |
| `npm run verify` | Genera las dos versiones y revisa en ambas las reglas del sitio, los enlaces y el marcado. |
| `npm run scan:dist`, `npm run check:links`, `npm run check:markup` | Cada revisión por separado sobre `dist/`. |

Antes de proponer cualquier cambio: `npm run check`, `npm test` y `npm run verify`. Desde el 23 de noviembre de 2026 la batería completa y la verificación completa corren en GitHub, en el flujo «Verificar catálogo y sitio» (comprobación «verify») de cada solicitud de cambios; en la computadora se corren `npm run check` y los archivos de prueba de lo que cambió ([`AGENTS.md`](AGENTS.md)).

## Las dos versiones del sitio

Cada vez que se genera el sitio (una *compilación*) sale una de dos versiones. **Producción** (`npm run build`) es la que se publica: solo muestra categorías y productos aprobados (hoy, las diez categorías, los 57 productos escritos a mano, 46 para este sitio y 11 desde el folleto de PIP, y los importados que estén en `src/data/importado/`), y los buscadores como Google pueden indexarla. **Vista previa** (`npm run build:preview` o `npm run dev`) sirve para revisar el diseño: muestra las diez categorías y productos de ejemplo, con su propio aviso y la etiqueta «Ejemplo»; nunca se publica ni es la dirección del QR. Lleva `noindex` y un `robots.txt` que bloquea todo, para que un buscador no la muestre. Guía completa: [`docs/datos-y-modos.md`](docs/datos-y-modos.md).

## Archivos principales

| Ruta | Uso |
| --- | --- |
| `AGENTS.md` | Instrucciones de trabajo para quien modifica el repositorio, persona o agente automatizado |
| `docs/ESTADO.md` | Decisiones, lo implementado, lo verificado, lo pendiente y los límites conocidos |
| `docs/plan-de-trabajo.md` | Los cuatro pasos, qué entrega cada uno y cómo se acepta |
| `docs/diseno.md` | Guía del diseño «Lámina técnica»: variables, retícula, componentes, páginas, accesibilidad |
| `docs/datos-y-modos.md` | Archivos de datos, las dos versiones, los borradores de contacto, las protecciones y cómo cambiar el contacto, una marca o una categoría |
| `docs/catalogo-y-actualizaciones.md` | Cómo agregar, aprobar y retirar productos |
| `docs/importar-un-catalogo.md` | Cómo se importa el catálogo de un fabricante y cómo llega al sitio publicado |
| `docs/arquitectura.md` | Plataforma, costos, estructura del código y evolución de datos |
| `docs/publicacion.md` | Comprobaciones, alojamiento, lista de lanzamiento y cómo cambiar de dominio |
| `docs/licencias-de-terceros.md` | Licencias de la fuente, de los iconos y de las dependencias, y de dónde vienen las fotos de producto |
| `docs/Sercom_Active_Plan_Maestro_Web_y_Catalogo.pdf` | Plan maestro v1.2 |
| `research/Sercom_Active_Fuentes_Catalogos.json` | Registro de investigación: 22 entidades (4 retiradas del portal) y 43 referencias; no es un catálogo de productos |
| `src/data/business.json` | Contacto, horario y datos del negocio |
| `src/data/catalog.json` | Categorías y productos escritos a mano; solo los aprobados se muestran |
| `src/data/importado/` | Las fichas que escribe el importador, un archivo por marca con su manifiesto ([`docs/importar-un-catalogo.md`](docs/importar-un-catalogo.md)) |
| `src/assets/productos/` | Las fotos de los productos aprobados, tomadas del sitio de cada fabricante |
| `src/assets/marcas/` | El logotipo de cada marca que manejamos |
| `src/data/brands.json` | «Marcas que manejamos» y los enlaces al catálogo de cada fabricante |
| `src/data/preview/example-products.json` | Productos de ejemplo, solo para la vista previa |
| `src/pages/`, `src/components/`, `src/styles/` | Páginas, componentes y estilos |
| `src/lib/` | Validación, datos públicos, contacto, búsqueda, filtros, la lista de cotización y su almacén en el navegador |
| `scripts/` | Validador, modo de vista previa, revisiones del sitio generado y el importador (`importar-catalogo.mjs` y `importar/`) |
| `tests/` | Pruebas automáticas |
| `.github/workflows/quality.yml` | Comprobaciones en GitHub al proponer cambios, sin publicar nada ni tareas programadas |

La documentación y la investigación están fuera de `public/`, así que no se copian al sitio. No se suben al repositorio costos de proveedor, datos de clientes, claves ni archivos privados.

## Alcance comercial

Sin precios públicos, pagos en línea ni cuentas de clientes. La disponibilidad y los plazos se confirman al cotizar. Se excluye Guantes Internacionales/GISA. No se anuncia distribución autorizada, existencias, certificaciones ni compatibilidad sin evidencia. Una marca de la lista no acredita que todos sus productos estén disponibles. No se muestra dirección física ni mapa mientras no se confirme la atención presencial.
