# Sercom Active · catálogo web

Sitio de presentación y catálogo de Sercom Active, con atención comercial en Puebla por Yosmara del Rocío Torres Pérez. Muestra categorías, marcas y productos de equipo de protección y seguridad industrial, sin precios: la única acción comercial es pedir una cotización con un mensaje de WhatsApp o de correo que el cliente revisa y envía.

## Estado

**Los pasos 1 (diseño y navegación completa) y 2 (buscador, filtros y «Mi cotización») están aprobados e integrados en `main`. El paso 3 (el catálogo con productos reales) está en curso: su primera entrega se integró en `main` el 15 de diciembre de 2026 (solicitud de cambios n.º 3), y la segunda, el catálogo completo, se propone en la solicitud de cambios n.º 4. Nada está publicado:** no hay alojamiento, dominio, cuenta ni pago.

| Paso | Contenido | Estado |
| --- | --- | --- |
| 1 | Diseño y navegación completa | Aprobado el 22 de noviembre de 2026 (solicitud de cambios n.º 1) |
| 2 | Buscador, filtros y «Mi cotización» | Aprobado el 23 de noviembre de 2026 (solicitud de cambios n.º 2) |
| **3** | **Catálogo con los productos de los proveedores** | **En curso. Primera entrega integrada el 15 de diciembre de 2026 (solicitud de cambios n.º 3): 46 productos reales aprobados, el catálogo de cada fabricante a la vista y quince marcas. Segunda entrega (solicitud de cambios n.º 4): el catálogo en páginas, la búsqueda sobre un índice y el importador de los catálogos de los fabricantes** |
| 4 | Publicación y QR | Pendiente |

- Todas las páginas existen con el diseño «Lámina técnica» que eligió el propietario: portada, catálogo, categorías, marcas, ficha de producto, «Cotizar mi lista», solicitud especial, contacto, privacidad y la página de error.
- Con el paso 2, el catálogo se filtra por categoría y por marca, combinadas entre sí y con la búsqueda, que encuentra también plurales y algunos sinónimos; desde la ficha se regresa a los mismos resultados. Cada ficha tiene «Agregar a mi cotización», con talla o color, cantidad y unidad. La lista se guarda solo en el navegador del visitante (no hay servidor, cuenta ni cookies) y en «Cotizar mi lista» se cambia, se completa y se convierte en un mensaje que el visitante envía por WhatsApp o por correo, o copia con «Copiar solicitud»; si el mensaje es demasiado largo para un enlace, la página pide copiarlo y pegarlo. La solicitud especial arma su mensaje con cinco campos. Sin JavaScript, cada página sigue funcionando como en el paso 1.
- Con la primera entrega del paso 3, la versión que se publicaría muestra las diez categorías y 46 productos reales de 14 marcas: 24 con la foto que publica su fabricante, con su crédito, y 22 con el pictograma de su categoría. Cada marca enlaza el catálogo que publica su fabricante, en PDF o en línea, y «Marcas que manejamos» lista quince nombres. La búsqueda lee también las tallas y los colores de cada producto. Una versión de revisión aparte muestra además productos de ejemplo marcados como «Ejemplo», que no son artículos reales.
- El 23 de noviembre de 2026 quien dirige el proyecto cambió la meta del paso 3: ya no es un piloto de 30 a 50 productos, sino todos los que los proveedores publican en Internet, por categorías. Los carga el importador, marca por marca: con lo que se bajó en noviembre de 2026 de los sitios de ocho fabricantes (1,891 páginas de producto), escribe 1,397 fichas; con Safe-Fit, la marca dieciséis, que entró el 17 de diciembre de 2026 con 220 fichas, son 1,617. PIP, la marca diecisiete, entró el 21 de diciembre de 2026 con los 11 guantes y mangas de su folleto G-Tek KEV, que entregó el negocio: sus fichas se escriben a mano desde el folleto, con su texto tal como lo imprime (en inglés), y cada una lo nombra como su fuente, sin enlace, porque los sitios de PIP no se pueden abrir desde aquí. El sitio compilado tiene 1,674 productos, 1,629 con foto. Cómo se importa una marca y cómo llega al sitio publicado: [`docs/importar-un-catalogo.md`](docs/importar-un-catalogo.md); las fichas importadas van en `src/data/importado/`, una por marca.
- Lo que el negocio debe confirmar, lo verificado y lo pendiente: [`docs/ESTADO.md`](docs/ESTADO.md). El plan de los cuatro pasos: [`docs/plan-de-trabajo.md`](docs/plan-de-trabajo.md).

El sitio es de Sercom Active en su identidad. Técnicamente es un proyecto aparte: nunca modifica `sercomactive.com` ni supone acceso a ese dominio.

El repositorio ([SChavavt/sercom-active-web](https://github.com/SChavavt/sercom-active-web)) es público por decisión del propietario. No se agregan secretos, documentos de clientes ni información comercial confidencial.

## Alojamiento propuesto

Propuesto el 18 de noviembre de 2026; el propietario no ha respondido. Mientras se construye el sitio no se publica ni se paga nada. Al lanzar (paso 4), Cloudflare Pages en su plan gratuito, en una cuenta abierta por el propietario o por Sercom. El plan gratuito de Vercel (Hobby) no se usa, porque sus términos lo limitan a uso personal o no comercial; Vercel Pro (precio base publicado de 20 dólares al mes por equipo) queda posible más adelante, y `vercel.json` se mantiene listo. El QR de las tarjetas apuntará a un subdominio de un dominio que controle Sercom. Detalle en [`docs/arquitectura.md`](docs/arquitectura.md) y [`docs/publicacion.md`](docs/publicacion.md).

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

Cada vez que se genera el sitio (una *compilación*) sale una de dos versiones. **Producción** (`npm run build`) es la que se publicará: solo muestra categorías y productos aprobados (hoy, las diez categorías, los 57 productos escritos a mano, 46 para este sitio y 11 desde el folleto de PIP, y los importados que estén en `src/data/importado/`), y hasta el lanzamiento lleva en cada página el aviso «Sitio en preparación · Versión inicial para revisión». **Vista previa** (`npm run build:preview` o `npm run dev`) sirve para revisar el diseño: muestra las diez categorías y productos de ejemplo, con su propio aviso y la etiqueta «Ejemplo»; nunca se publica ni es la dirección del QR. Hoy ninguna de las dos se deja indexar por buscadores como Google; producción lo hará a partir del lanzamiento. Que la vista previa siga sin indexarse después del lanzamiento requiere un ajuste técnico que todavía está pendiente ([`docs/publicacion.md`](docs/publicacion.md#4-lista-de-lanzamiento)). Guía completa: [`docs/datos-y-modos.md`](docs/datos-y-modos.md).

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
| `docs/publicacion.md` | Comprobaciones, alojamiento y lista de lanzamiento |
| `docs/licencias-de-terceros.md` | Licencias de la fuente, de los iconos y de las dependencias, y de dónde vienen las fotos de producto |
| `docs/Sercom_Active_Plan_Maestro_Web_y_Catalogo.pdf` | Plan maestro v1.2 |
| `research/Sercom_Active_Fuentes_Catalogos.json` | Registro de investigación: 21 entidades (4 retiradas del portal) y 43 referencias; no es un catálogo de productos |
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
