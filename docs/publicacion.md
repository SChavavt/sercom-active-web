# Comprobar, alojar y publicar

Qué se ejecuta antes de proponer un cambio, qué ejecuta el alojamiento, cómo quedó el lanzamiento, qué falta probar y cómo se piensa el QR. **El sitio está publicado** en Vercel desde diciembre de 2026, en <https://sercom-catalogo.vercel.app>, y desde el 24 de diciembre de 2026 en su versión pública: sin el aviso de sitio en preparación y abierto a los buscadores. No se ha comprado un dominio.

## 1. Repositorio y comprobaciones locales

Repositorio: [SChavavt/sercom-active-web](https://github.com/SChavavt/sercom-active-web), público por decisión del propietario. El paso 1 está en `main` desde el 22 de noviembre de 2026 (solicitud de cambios, o pull request, n.º 1). El paso 2 está en `main` desde el 23 de noviembre de 2026 (solicitud de cambios n.º 2).

```bash
git clone https://github.com/SChavavt/sercom-active-web.git
cd sercom-active-web
npm ci
npm run check     # valida los datos y revisa los tipos
npm test          # pruebas
npm run verify    # compila producción y vista previa y revisa reglas, enlaces y marcado en ambas
```

Se necesita Node.js 24 (`.nvmrc`). Para aportar cambios se crea una rama y se revisa el resultado de GitHub Actions (`.github/workflows/quality.yml`, flujo «Verificar catálogo y sitio»), que ejecuta `check`, `test`, `build` y `verify` en cada solicitud de cambios y en cada envío a `main`. Por decisión de quien dirige el proyecto del 23 de noviembre de 2026, la batería completa y la verificación completa corren ahí; en la computadora se ejecutan `npm run check`, los archivos de prueba de lo que cambió y las compilaciones que haga falta para revisar en el navegador. Actions no publica nada ni consulta proveedores. Qué revisa cada comprobación: [`datos-y-modos.md`](datos-y-modos.md#6-las-protecciones).

El PDF del plan y las fuentes públicas se incluyen por confirmación del propietario. No se agregan contraseñas, tokens, archivos de clientes ni condiciones comerciales privadas.

## 2. Lo que debe ejecutar un alojamiento

El sitio es estático: el alojamiento solo compila y sirve la carpeta `dist/`. No requiere servidor, Workers, base de datos, adaptador ni variables secretas.

| Ajuste | Valor |
| --- | --- |
| Instalación | `npm ci` |
| Compilación | `npm run check && npm test && npm run build && node scripts/scan-dist.mjs dist --strict --launch && node scripts/check-links.mjs dist && node scripts/check-markup.mjs dist` |
| Salida | `dist` |
| Node | 24 (como `.nvmrc`) |
| Rama de producción | `main` |
| Variables | Ninguna hace falta. La dirección pública está en el código (`PUBLIC_SITE_URL`, sección 4); `SITE_URL`, si se define en el entorno, la reemplaza. `CATALOG_PREVIEW` **nunca** se define: sin ella se compila producción. |

Los tres últimos pasos de la compilación revisan `dist/` (reglas, enlaces y marcado): si alguno falla, la compilación falla y no se publica nada. La misma orden está en `vercel.json` (`buildCommand`). Si el alojamiento no permite definir la instalación, se deja que la detecte por `package-lock.json`.

**Límite de archivos.** El número que se vigila es el del plan gratuito de Cloudflare Pages, 20,000 archivos por despliegue, páginas incluidas: así la salida cabe también ahí si el sitio se muda. El 24 de diciembre de 2026 la salida de producción tiene 7,865 archivos. El escáner (`scripts/scan-dist.mjs`, regla R-PUB-05) cuenta los archivos de la salida en cada compilación y dice cuántos son; avisa desde 18,000 (el aviso no detiene la compilación) y falla con más de 20,000, así que una salida que no cabe no se publica. Lo que más archivos agrega son las fotos de producto: hasta tres WebP por foto (320, 640 y 1000 px) y un JPG para compartir la ficha, más una página por producto. Si se elige otro alojamiento u otro plan, se cambian el número en `MAX_OUTPUT_FILES` y el nombre del alojamiento en su motivo, `MAX_OUTPUT_FILES_REASON`, al principio de `scripts/scan-dist.mjs`, y con ellos las cuatro pruebas de R-PUB-05 de `tests/scan-dist.test.mjs`, que escriben a mano el número y las salidas de 17,999, 18,000, 20,000 y 20,001 archivos que revisan ([`datos-y-modos.md`](datos-y-modos.md#62-pruebas)).

**Encabezados.** `vercel.json` agrega a todas las respuestas `Referrer-Policy: strict-origin-when-cross-origin` (ver «Política de referencia» en la sección 4), `X-Content-Type-Options: nosniff` y `X-Frame-Options: SAMEORIGIN` (ningún otro sitio puede mostrar este dentro de un marco). No hay una política de contenido (`Content-Security-Policy`): el sitio lleva scripts escritos en la página y una política que los permita uno por uno habría que mantenerla en cada compilación. Otro alojamiento necesita los tres en su propia configuración.

## 3. Alojamiento

El sitio está en **Vercel**, en el proyecto que publica `main` de este repositorio en <https://sercom-catalogo.vercel.app>: cada envío a `main` compila con la orden de `vercel.json` y, si una revisión falla, sigue en línea la versión anterior.

- **El plan.** Este sitio es comercial y necesita un plan que lo permita: Vercel Pro (precio base publicado de 20 dólares al mes por equipo). El gratuito (Hobby) está limitado por sus términos a uso personal o no comercial.
- La propuesta del 18 de noviembre de 2026, Cloudflare Pages en su plan gratuito, sigue siendo la alternativa: la salida estática funciona en los dos. Los fundamentos y la comparación están en [`arquitectura.md`](arquitectura.md).

**Vista previa en una dirección web.** Está pendiente de que el propietario diga si se permite. Si se hace, se compila con `npm run build:preview` (salida `dist-preview/`), conserva su aviso, sus etiquetas «Ejemplo», su `noindex` y su `robots.txt` bloqueante, necesita su propia `SITE_URL` si sus borradores deben llevar el enlace en el HTML, y nunca es la dirección del QR.

**Cloudflare Pages**, si se elige: conectar solo el repositorio de Sercom Active, elegir Astro, raíz del repositorio, los ajustes de la sección 2 y sus encabezados. La disponibilidad del nombre del proyecto y de su subdominio se confirma al crearlo; no se imprimen direcciones supuestas.

## 4. Lista de lanzamiento

Hecha en el código el 24 de diciembre de 2026, a pedido de quien dirige el proyecto. Lo que sigue dice cómo quedó, qué se cambia para pasar a un dominio propio y qué falta probar.

**Confirmaciones del negocio.** Las que siguen pendientes están en [`ESTADO.md`](ESTADO.md#7-pendiente-del-negocio): textos (también los de las fichas de producto), aviso de privacidad, prueba real de WhatsApp, los tres enlaces de catálogo por confirmar, dirección y atención presencial, marca en la posición 17, logotipo vectorial y condiciones comerciales.

**Qué lleva cada compilación.** De las dos salidas que había para la vista previa se eligió «Conservar el bloqueo en la vista previa»:

| | Producción | Vista previa |
| --- | --- | --- |
| Aviso arriba | Ninguno: se quitó del marcado, no se esconde | El de vista previa |
| `<meta name="robots" content="noindex, nofollow">` | No | Sí |
| `robots.txt` (`src/pages/robots.txt.ts`) | Permite todo y nombra el mapa del sitio | Bloquea todo |
| `sitemap.xml` (`src/pages/[mapa].xml.ts`) | Portada, catálogo con todas sus páginas, categorías, marcas, fichas, «Cotizar mi lista», solicitud especial, contacto y privacidad; sin la 404, los productos retirados ni el índice `.json` | No existe |
| Dirección canónica, `og:url` y `og:image` | En cada página (la 404 no declara canónica) | No |

**La dirección pública** está escrita en un solo lugar: `PUBLIC_SITE_URL` de `src/lib/build-mode.mjs`. De ahí salen la dirección canónica, las etiquetas para compartir, el mapa, `robots.txt` y la línea «Enlace» de los mensajes. `SITE_URL` en el entorno de la orden la reemplaza en una compilación (`SITE_URL=https://… npm run build`); un archivo `.env` no la aplica.

**Pasar a un dominio propio:** agregar el dominio al proyecto del alojamiento, cambiar esa línea, integrar el cambio en `main` y dejar que la dirección anterior redirija a la nueva o siga activa: el QR entregado y los enlaces ya compartidos la usan.

**Al compartir un enlace** (WhatsApp, correo, redes) se ve el título, la descripción y una imagen: `public/compartir.png` (1200 × 630, el logotipo y «Catálogo de equipo de protección personal») y, en una ficha con foto, su foto en un JPG aparte con fondo blanco, porque WhatsApp no siempre dibuja un WebP. WhatsApp guarda lo que vio la primera vez: un cambio de imagen puede tardar en verse en un enlace ya compartido.

**Lo que lo protege.** El escáner corre con `--launch` sobre producción en `npm run verify`, en `vercel.json` y en la orden de la sección 2: falla si vuelve el aviso (también oculto), un `noindex` o un bloqueo en `robots.txt` (R-PUB-03), y si a una página le falta su dirección canónica, `og:title` u `og:image`, o el mapa no tiene exactamente las páginas publicadas (R-PUB-06). El de la vista previa corre sin `--launch` y exige lo contrario (R-RULE-12). Las órdenes están fijadas en `tests/build-mode.test.mjs`.

**Por probar:** revisar el sitio publicado en computadora, tableta y celular, abrir un borrador de WhatsApp y uno de correo desde un teléfono real y confirmar que llegan a la persona de contacto. Compartir por WhatsApp la portada y una ficha con foto y ver que salgan el título y la imagen.

**Probar en teléfonos y navegadores reales lo del paso 2.** Nada de esto se ha probado todavía ([`ESTADO.md`](ESTADO.md#46-lo-que-nadie-ha-verificado-todavía)); el resultado se anota en `ESTADO.md`:

1. Una lista larga enviada por WhatsApp desde un Android y desde un iPhone, y por correo con Outlook en una computadora: que el mensaje llegue entero a la persona de contacto, con una lista que todavía cabe en un enlace y con una que ya no cabe (la página pide copiarla). Con lo que se mida, ajustar `LINK_LIMITS` en `src/lib/contact-core.mjs` (hoy 1,900 caracteres por canal, un límite conservador que no se midió contra ninguna aplicación).
2. «Copiar solicitud» y pegar la solicitud en WhatsApp y en un correo, en esos mismos teléfonos y en la computadora.
3. Que la lista siga ahí después de cerrar y volver a abrir el navegador.
4. En Safari de un iPhone, la lista después de más de siete días en los que se use Safari sin visitar el sitio (la regla cuenta días de uso del navegador, no de calendario): si se borró, como se espera, que la página de privacidad y [`datos-y-modos.md`](datos-y-modos.md#10-la-lista-guardada-en-el-navegador) ya lo digan (hoy la página de privacidad dice «si pasan varios días»).
5. Firefox y Safari, en computadora y en teléfono, un lector de pantalla real y los colores forzados de un Windows real, en las páginas del paso 2.
6. En un navegador real, volver con Atrás a una página guardada en la caché de ida y vuelta (la ficha después de agregar un producto y «Cotizar mi lista» después de cambiar la lista en otra pestaña), y en Safari escribir rápido en la búsqueda del catálogo para ver si la dirección de la página se queda atrás.
7. En un teléfono real, en «Cotizar mi lista»: escribir una cantidad no válida en un renglón y, sin salir del campo, tocar un control de más abajo («Quitar» de otro renglón, «Vaciar cotización», un envío). El control debe responder al primer toque, y «+» de otro renglón, a cada toque seguido; después, un toque en otro control de ese renglón o del siguiente debe caer donde se ve ([`diseno.md`](diseno.md#168-estados)). Y dos toques seguidos en «Quitar», «Unirlos», «Vaciar cotización», «Deshacer» y «Quitarlo de mi cotización»: el segundo no debe abrir otra página ni cambiar otro renglón ([`diseno.md`](diseno.md#164-cotizar-mi-lista)). En una computadora, lo mismo con el ratón, con el doble clic del sistema en su ajuste más lento y con el botón de en medio. Solo se probó en Chromium, con ratón y con el tacto emulado.

**Abrir a mano los enlaces que salen del sitio.** Ninguna comprobación abre los enlaces externos (el verificador de enlaces dice cuántos no consultó): se abren los catálogos y los sitios de los fabricantes de cada marca, los documentos de cada ficha y la página del crédito de cada foto, y se corrige o se quita el que ya no responda ([`catalogo-y-actualizaciones.md`](catalogo-y-actualizaciones.md#10-el-catálogo-del-fabricante-de-una-marca)).

**La página de privacidad la revisa la empresa.** El texto de `/privacidad/` dice qué guarda el navegador y qué no sale de él, pero es un borrador y no es el aviso de privacidad de la empresa: la empresa lo revisa y entrega su aviso.

**Política de referencia (`Referrer-Policy`).** En la ficha, «Catálogo» de la ruta regresa a los resultados de los que se llegó leyendo la dirección de la página anterior ([`diseno.md`](diseno.md#10-scripts-del-navegador)). La cabecera `Referrer-Policy` debe ser `same-origin` o `strict-origin-when-cross-origin` (el valor por omisión de los navegadores y el que fija `vercel.json`). Con `no-referrer`, `origin` o `strict-origin`, el regreso a los resultados desaparece sin ningún aviso: el enlace lleva al catálogo completo, y solo el botón Atrás sigue regresando a los resultados.

**Comprobado en el alojamiento** el 24 de diciembre de 2026: una dirección desconocida recibe la página 404 con estado 404; `/catalogo` sin diagonal final responde la misma página que `/catalogo/` (la dirección canónica dice cuál es la buena), y los archivos de `/_astro/` se guardan un año en el navegador. **Por comprobar:** volver a una versión anterior desde la lista de despliegues del proyecto y quién puede hacerlo; el resultado se anota en `ESTADO.md`. Siempre queda el otro camino: revertir el cambio en `main`.

## 5. QR y dominio

El 24 de diciembre de 2026 se entregó un QR hacia <https://sercom-catalogo.vercel.app>, para compartir el sitio. Para lo que se imprime en cantidad, sigue la propuesta:

- El QR de las tarjetas debe apuntar a un **subdominio de un dominio que controle Sercom**, para que la dirección impresa sobreviva a un cambio de alojamiento. Este proyecto nunca modifica `sercomactive.com` ni supone acceso a ese dominio: el subdominio lo configura quien lo administre.
- Nunca apunta a una vista previa ni a una dirección de un despliegue concreto.
- Se genera solo con una dirección pública estable ya probada, y se prueba impreso en tamaño real con varios teléfonos.
- Si el sitio cambia de alojamiento, la dirección impresa sigue funcionando y redirige.
