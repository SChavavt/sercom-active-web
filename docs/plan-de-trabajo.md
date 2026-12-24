# Plan de trabajo

El propietario aprobó cuatro pasos el 18 de noviembre de 2026, con la indicación de empezar por el primero y hacerlo bien desde el principio. Este documento dice qué entrega cada paso y cómo se acepta. El estado medido está en [`ESTADO.md`](ESTADO.md).

## Paso 1. Diseño y navegación completa — aprobado

**Entrega.** El sitio completo con el diseño «Lámina técnica», en computadora (prioridad), tableta y celular: portada, catálogo, categorías, marcas, ficha de producto, página de producto retirado, «Cotizar mi lista» y «Solicitud especial» como páginas sencillas con borrador de WhatsApp o correo, contacto, privacidad y 404. La búsqueda del catálogo y la navegación por categoría y marca funcionan. Hay dos compilaciones: producción, sin productos mientras no haya aprobados y con el aviso «Sitio en preparación»; y vista previa, con productos de ejemplo marcados.

**Se acepta cuando** el propietario revisa el sitio (localmente o en capturas) y aprueba el diseño y la navegación, o pide cambios. Los criterios técnicos de terminado (rutas, encabezado, textos del plan, estados, contraste, teclado, anchos, ejemplos solo en la vista previa, reglas duras, contacto, nada publicado) están cumplidos y su evidencia está en [`ESTADO.md`](ESTADO.md#44-criterios-de-terminado-del-paso-1).

**Estado.** Aprobado el 22 de noviembre de 2026, al integrar en `main` la solicitud de cambios n.º 1.

## Paso 2. Buscador, filtros y «Mi cotización» — aprobado

**Entrega.** Filtros combinables en el catálogo y regreso a los resultados conservando su estado; «Agregar a mi cotización» en la ficha; la lista que se arma en el sitio, guardada solo en el navegador del cliente, con cantidades, unidades y variantes; resumen para copiar, envío por WhatsApp o correo y manejo de mensajes largos; la solicitud especial guiada. Los adjuntos siguen enviándose por WhatsApp o correo.

**Se acepta cuando** la búsqueda encuentra por código, marca y sin acentos; los filtros se combinan; la lista funciona con teclado, vacía y con muchos productos, con cantidades y unidades; ninguna página dice «recibimos tu solicitud» al abrir otra aplicación. Registrar la recepción en un sistema exigiría un servidor y un canal real, que no forman parte de este paso.

**Estado.** Aprobado el 23 de noviembre de 2026, al integrar en `main` la solicitud de cambios n.º 2. Nada está publicado. Cada criterio, con su evidencia, está en [`ESTADO.md`](ESTADO.md#45-criterios-de-aceptación-del-paso-2); lo que solo se puede probar en un teléfono real o en otro navegador queda para antes del lanzamiento ([`ESTADO.md`](ESTADO.md#46-lo-que-nadie-ha-verificado-todavía)). Los filtros por talla, material, recubrimiento o tipo esperan los datos reales del paso 3.

## Paso 3. Catálogo con los productos de los proveedores — en curso

**Meta.** El 18 de noviembre de 2026 este paso se aprobó como un catálogo piloto de 30 a 50 productos reales, aprobados uno por uno con el contacto comercial. El 23 de noviembre de 2026 quien dirige el proyecto cambió la meta: el catálogo muestra todos los productos que los proveedores de Sercom Active publican en Internet, ordenados por categorías, y deja a la vista el catálogo de cada fabricante. Ese día cambió también la forma de aprobar: un producto que está en el catálogo de un proveedor se puede conseguir, así que se aprueba; su foto es la que publica su fabricante, y sin foto se muestra con el pictograma de su categoría. Cuatro marcas (ALTO, INFRA, Dry Pro y HAWK) salieron del portal, que entonces quedó en quince nombres; con Safe-Fit, que entró el 17 de diciembre de 2026, son dieciséis.

**Primera entrega (solicitud de cambios n.º 3, integrada en `main` el 15 de diciembre de 2026).** 46 fichas reales escritas a mano, de 14 marcas y repartidas en las diez categorías, con fuente, código exacto, unidad, variantes, normas con la dirección donde constan, resumen y características; 24 con la foto de su fabricante y su crédito, y 22 con pictograma. El catálogo que publica cada fabricante, en PDF o en línea, enlazado en la página de cada marca y reunido en «Marcas que manejamos». Antes de cargarlas se amplió el esquema de la foto (archivo o dirección, con ancho y alto) y se decidió cómo se revisa el texto de una ficha frente a las reglas del sitio. Los productos de ejemplo siguen en la vista previa; si se retiran se decide al cerrar el paso.

**Segunda entrega (solicitud de cambios n.º 4).** Lo que el sitio necesita para mostrar miles de productos (listados por páginas, la búsqueda y los filtros sobre un índice, las fotos a esa escala) y el importador, que carga marca por marca los productos que publican en sus sitios ocho fabricantes (Derma Care, DuPont, Golden Eagle, JYRSA, MCR Safety, MR Seguridad, MSA y UVEX), cada marca con la revisión de lo bajado antes de entrar y la prueba de que cada texto está en la página de su producto. Con lo que se bajó en noviembre de 2026 (1,891 páginas de producto), el importador escribe 1,397 fichas y el sitio tiene 1,443 productos. Las ocho marcas importadas van en esta solicitud de cambios, cada una en su commit, después de revisar su informe ([`importar-un-catalogo.md`](importar-un-catalogo.md)). Safe-Fit, que se bajó aparte, ya no falta: entró el 17 de diciembre de 2026 como la marca dieciséis, con su catálogo 2026 en PDF y su sitio enlazados; de las 235 páginas de su sitio el importador escribe 220 fichas, todas con foto, omite 9 copias de una página y retiene 6, y va en su propio commit. Con las nueve marcas, el importador escribe 1,617 fichas y el sitio tiene 1,663 productos. PIP ya no falta: sus sitios no dejan bajar sus productos con un programa, y por decisión de quien dirige el proyecto del 17 de diciembre de 2026 entró el 21 de diciembre de 2026 como la marca diecisiete, con los 11 guantes y mangas de su folleto G-Tek KEV, con su texto tal como lo imprime (en inglés); por la del 20 de diciembre de 2026, cada ficha nombra el folleto como su fuente, sin enlace, y la marca no enlaza ningún sitio. Sus fichas se escriben a mano en `src/data/catalog.json` y van en su propio commit. Con PIP, el sitio tiene 1,674 productos. Las otras seis marcas (Ansell, 3M, Lakeland, Moldex, Herhild y Duramil) no dejan bajar sus productos con un programa: por decisión de quien dirige el proyecto del 23 de noviembre de 2026 muestran su catálogo y las fichas que ya tienen.

**Se acepta cuando** cada ficha pasa el validador y las comprobaciones, la compilación de producción muestra las categorías y los productos aprobados, y quien dirige el proyecto revisa cada entrega y la integra o pide cambios. El procedimiento de una ficha está en [`catalogo-y-actualizaciones.md`](catalogo-y-actualizaciones.md); la evidencia, en [`ESTADO.md`](ESTADO.md#47-criterios-de-aceptación-del-paso-3).

## Paso 4. Publicación y QR — publicado; faltan las pruebas en teléfonos

**Hecho.** El sitio está en Vercel desde diciembre de 2026, en <https://sercom-catalogo.vercel.app>. El 24 de diciembre de 2026, a pedido de quien dirige el proyecto, producción dejó de llevar el aviso de sitio en preparación y los bloqueos a los buscadores, y ganó dirección canónica, mapa del sitio, metadatos para compartir y encabezados seguros; la vista previa conserva su aviso y sus bloqueos. Ese día se entregó un QR hacia esa dirección. **Falta** lo que pide el negocio, probar los contactos y el sitio en teléfonos reales y decidir si habrá dominio propio.

**Entrega, como se aprobó.** Alojamiento creado en una cuenta del propietario o de Sercom (propuesta: Cloudflare Pages en su plan gratuito); dirección estable de producción; retiro en producción de `noindex`, del `robots.txt` bloqueante y del aviso de sitio en preparación, después de decidir qué pasa con la vista previa, que comparte los dos primeros; `SITE_URL`, sitemap y metadatos para compartir; el QR en SVG y PNG, una guía breve y la hoja de seguimiento comercial que pide el plan. La lista completa está en [`publicacion.md`](publicacion.md#4-lista-de-lanzamiento).

**Se acepta cuando** las confirmaciones del negocio que bloquean la publicación están resueltas, el escáner pasa con `--launch`, los contactos se probaron en un teléfono real, el sitio se revisó en computadora, tableta y celular, está documentado cómo volver a una versión anterior y el QR impreso en tamaño real abre el sitio en varios teléfonos.

## Después del paso 4: operación

Al principio, revisión manual de las fichas y de los cambios de proveedores. Después, si conviene: detector de cambios por fuente, informe de diferencias y aprobación. La periodicidad semanal del plan maestro es una propuesta, no una tarea activada. Medir consultas, búsquedas sin resultado y uso de la cotización para decidir si hace falta un panel o una base de datos.

## Equivalencia con numeraciones anteriores

Notas anteriores usan las «entregas» 0 a 5 de la versión anterior de este documento o las etapas del plan maestro. Equivalen así:

| Paso aprobado | Entrega anterior | Etapa del plan maestro |
| --- | --- | --- |
| — | 0. Repositorio e infraestructura (hecho) | — |
| 1. Diseño y navegación completa | 1. Navegación y propuesta visual (sin la búsqueda y los filtros) | 2, salvo el dibujo de la página de cotización, que pasa al paso 2 |
| 2. Buscador, filtros y «Mi cotización» | 3. Cotización y solicitudes especiales, más la búsqueda y los filtros de la entrega 1 | 4 |
| 3. Catálogo con los productos de los proveedores (hasta el 23 de noviembre de 2026, catálogo piloto) | 2. Catálogo piloto | 3 |
| 4. Publicación y QR | 4. Revisión y primera publicación | 5 y 6 |
| Operación, después del paso 4 | 5. Operación | — |

## Lo que el negocio todavía debe aportar

La lista al día, con quién responde y lo que bloquea cada punto, está en [`ESTADO.md`](ESTADO.md#7-pendiente-del-negocio). En resumen:

- La aprobación de todos los textos del sitio por el contacto comercial, incluidos los del paso 2, los de las 46 fichas escritas a mano del paso 3 y el aviso de privacidad, que la empresa revisa. El texto de una ficha importada es el de su fabricante, tal como lo publica.
- La prueba del número de WhatsApp en un teléfono real.
- El material de las seis marcas que no dejan bajar sus productos con un programa (Ansell, 3M, Lakeland, Moldex, Herhild y Duramil): una lista de modelos o sus catálogos en archivo, y qué hacer con las fotos de sus 22 fichas escritas a mano.
- De Safety Guardian, que entró el 24 de diciembre de 2026 sin productos: su logotipo original y su catálogo.
- La dirección y los teléfonos de Puebla, y si se recibe a clientes en persona.
- El logotipo vectorial original.
- Las condiciones comerciales (facturación, mínimos, cobertura, pagos, entregas, devoluciones) y si se pueden usar afirmaciones como «más de 25 años», los servicios o la tienda en línea.
- La respuesta a la propuesta de alojamiento, quién tendrá las cuentas y el nombre de la dirección.
- Si se permite una vista previa en una dirección web para revisarla.
- Quién revisará los cambios del catálogo.

El contacto, el horario y la prioridad de computadora ya están definidos y no se vuelven a preguntar.
