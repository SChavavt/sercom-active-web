# Importar el catálogo de un fabricante

El importador convierte lo que se bajó del sitio de un fabricante en las fichas de su marca: el archivo
`src/data/importado/<brandId>.json`, su manifiesto, las fotos en `src/assets/productos/` y un informe,
`src/data/importado/<brandId>.informe.md`. Lo corre una persona cada vez que se vuelve a bajar una marca, y lo que
escribe llega al sitio solo cuando se sube al repositorio en un commit (sección «Después de importar»). Cómo se unen
las fichas importadas a las escritas a mano y qué revisa el validador: [`catalogo-y-actualizaciones.md`](catalogo-y-actualizaciones.md),
sección 11.

## Sus tres leyes

1. **Nada se inventa y nada se reescribe.** Un texto del fabricante entra como lo publicó o no entra. Lo que no pasa una
   regla del sitio se deja fuera y se cuenta en el informe; nadie (ni una persona ni un programa) completa, traduce o
   corrige una ficha importada.
2. **Lo bajado se revisa antes de confiar en ello.** Antes de transformar nada, el importador cuenta lo que no cuadra
   en la descarga (variantes de otro producto, tablas corridas, páginas caídas, códigos repetidos) y se detiene si los
   datos parecen mal leídos.
3. **Cada texto se prueba.** Después de armar cada ficha, el importador busca cada uno de sus textos en la página
   bajada de ese producto. Si uno no está, se detiene y no escribe nada.

## De dónde sale la carpeta de una descarga

Los programas que bajan el sitio de cada fabricante no están en este repositorio. Los guarda y los corre quien coordina
el catálogo, y escriben la carpeta de una marca en el formato de la versión 3 (`v3`), el que describe la sección
siguiente. La carpeta se guarda fuera del repositorio, o dentro de él en `private-imports/<brandId>/`, que
`.gitignore` deja fuera: lo bajado son las páginas y las fotos de otros sitios tal como se bajaron, y **nunca se sube
al repositorio**. Al repositorio llega solo lo que el importador escribe a partir de ella.

## Lo que lee: la carpeta de la descarga

La carpeta de una marca tiene `productos.jsonl` (un objeto JSON por línea, uno por página de producto) e `imagenes/`
(las fotos bajadas). Las claves que usa el importador:

| Clave | Qué es |
| --- | --- |
| `url` | la página del producto en el sitio del fabricante |
| `fetchedAt` | cuándo se bajó (su fecha es `source.checkedOn` de la ficha) |
| `status` | la respuesta HTTP de la página: solo se lee una página que respondió 200 |
| `lang` | el idioma que declara la página |
| `title` | el título de la página |
| `codes` | `[{ label, value }]`: los códigos que publica la página («SKU», «Modelo»…) |
| `breadcrumbs`, `categories` | la ruta y los nombres de las categorías del fabricante para ese producto |
| `summary` | el resumen |
| `description` | una lista de párrafos o de líneas |
| `features` | una lista de líneas |
| `specs` | `[{ name, value }]`: la tabla de especificaciones |
| `variants` | `[{ label, attributes, code, slug? }]` |
| `norms` | una lista de designaciones de normas |
| `documents` | `[{ label, url }]` |
| `images` | `[{ role, url, file, format, width, height, bytes, sha256 }]`; `file` es relativo a la carpeta; solo se usa la de `role: "main"` |

Cualquier clave puede faltar o venir vacía. Una marca puede agregar claves propias (por ejemplo `uvexInName`); las
demás se ignoran. Una línea que no es JSON detiene la lectura y dice cuál es.

## Cómo se corre

```
node scripts/importar-catalogo.mjs <brandId> <carpeta> [--simular] [--aceptar-baja]
```

- `<brandId>` es el id de la marca en `src/data/brands.json` (`golden-eagle`), y la marca necesita su módulo,
  `scripts/importar/marcas/<brandId>.mjs`.
- `--simular` hace todo (también convertir las fotos) y no escribe nada: ni el archivo, ni el manifiesto, ni el
  informe, ni las fotos. Conviene correrla primero.
- `--aceptar-baja`: si esta vez salen menos del 80 % de las fichas que tiene el archivo de la marca, el importador se
  detiene («la descarga parece incompleta»). Esta opción solo lo deja seguir: las fichas que no salen se conservan como
  estaban, no se retiran ni se borran. Para retirar un producto se agrega a `retired` de la configuración (más abajo).

Lo que imprime cuando termina:

```
Golden Eagle (golden-eagle): 162 páginas leídas.
Fichas escritas: 158 (con foto: 158; conservadas de antes: 0; reemplazadas: 0; retiradas: 0).
Omitidas: 4 · fuera de las diez categorías del sitio: 0 · retenidas: 0 · avisos de la revisión: 4.
Escrito: src/data/importado/golden-eagle.json, su manifiesto src/data/importado/golden-eagle.manifiesto.json, su informe src/data/importado/golden-eagle.informe.md y las fotos en src/assets/productos/.
Para revisar el resultado: npm run check
```

Si el lector de la marca deja páginas fuera por una decisión de quien dirige el proyecto (más abajo), la tercera línea
las cuenta también, entre las de fuera de las diez categorías y las retenidas: «fuera por decisión de quien dirige el
proyecto: 89». Sin ninguna, la línea es la de arriba.

Con `--simular`, las dos últimas líneas son una sola, «Simulación: no se escribió nada. Para escribirlo, corre la orden
sin --simular.», y si hay retenidas lo dice así: «Cada retenida necesita una decisión: la corrida sin --simular escribe
el informe, que dice cuál y por qué.».

Cuando se detiene, dice por qué, una razón por línea, termina con código 1 y no escribe nada. Lo que lo detiene: una
marca que no está en `brands.json`, una marca sin módulo, un módulo con errores, una carpeta sin `productos.jsonl`, una
línea que no es JSON, un hallazgo de la revisión de lo bajado, un archivo de la marca editado a mano (más abajo), la
descarga incompleta, un texto que la prueba de origen no encuentra, el servidor de las fotos que no está en el registro de investigación, dos fichas que
llevarían el mismo nombre (una de antes que vuelve y una de esta vez de otra página, «Volver a correr») y un resultado que no pasa el
validador del catálogo.

## Después de importar: hasta publicar

Lo que escribe el importador está en la computadora de quien lo corrió y en ningún otro lugar. El sitio que se publica
se compila desde el repositorio, así que **una marca llega al sitio publicado solo cuando sus archivos se suben en un
commit**. El camino completo:

1. `npm run check`: el validador revisa el catálogo unido (las fichas escritas a mano y las de todos los archivos
   importados), cada foto y cada manifiesto.
2. Leer el informe de la marca (`src/data/importado/<brandId>.informe.md`): las retenidas, lo que se dejó fuera, los
   avisos de la revisión de lo bajado. Cada retenida es una decisión (más abajo).
3. `npm run build` y `npm run preview`: mirar en el navegador el catálogo, la página de la marca y algunas fichas.
4. Subir en un commit el archivo de la marca, su manifiesto y sus fotos:
   `src/data/importado/<brandId>.json`, `src/data/importado/<brandId>.manifiesto.json` y
   `src/assets/productos/<brandId>-*.webp`. El informe **no** se sube: `.gitignore` lo deja fuera
   (`src/data/importado/*.informe.md`); se lee en la computadora de quien importó y se vuelve a escribir en cada
   corrida.
5. Abrir la solicitud de cambios. GitHub corre ahí las comprobaciones completas (el flujo «Verificar catálogo y
   sitio»: `npm ci`, `check`, `test`, `build` y `verify`).

**Lo que pesa.** Con las descargas de noviembre de 2026 de las ocho primeras marcas, la de Safe-Fit y las fotos elegidas
en `mainPhotos` (24 de diciembre de 2026), las nueve marcas suben 1,622 archivos y 82,963,828 bytes: los 9 archivos de
las marcas (3,313,825 bytes), sus 9 manifiestos (335,829) y 1,604 fotos WebP (79,314,174). Los 9 informes, que no se
suben, pesan alrededor de 210 KB. Por marca (archivo, manifiesto y fotos):

| Marca | Fotos | Bytes |
| --- | --- | --- |
| Golden Eagle | 158 | 3,448,359 |
| MR Seguridad | 199 | 5,774,689 |
| Derma Care | 229 | 8,422,726 |
| JYRSA | 280 | 16,333,860 |
| DuPont | 6 | 70,967 |
| UVEX | 3 | 38,121 |
| MCR Safety | 312 | 14,372,048 |
| MSA | 197 | 7,714,518 |
| Safe-Fit | 220 | 26,788,540 |

## Lo que hace con cada página

Cada página termina de una de estas formas, y el informe las cuenta:

- **escrita**: una ficha `approved`, con `approval.by: "Propietario del proyecto"` y `approval.on` de la configuración;
- **omitida**: una ficha escrita a mano ya tiene ese producto (por su marca y su código, por su página, por su id o por
  su nombre: la escrita a mano siempre gana y el importador nunca la cambia), o la configuración la deja fuera (`skip`);
- **fuera de las diez categorías del sitio**: sus categorías del fabricante están marcadas `"out"`; no es un error y
  nadie tiene que hacer nada;
- **fuera por decisión de quien dirige el proyecto**: el lector de la marca la deja fuera con su motivo
  (`outByDecision`); ya se decidió, así que no es un error ni una retenida. Así quedan fuera las páginas de las líneas
  hechas en México de MCR Safety, por la decisión del 17 de diciembre de 2026;
- **retenida**: algo impide escribirla (sin código, un código o un nombre que rompe una regla, en inglés, repetido, sin
  categoría del sitio, un id demasiado largo, el validador del catálogo la rechaza (el motivo lleva su mensaje), o su
  página no da nada del producto: ni foto, ni descripción, ni
  características, ni especificaciones, y el motivo dice «la página no publica datos del producto»; esto último solo a
  un producto nuevo: si el archivo de la marca ya tiene su ficha, también con otro código en la misma página, se
  conserva la de antes, como dice «Volver a correr», y la foto que la página publica y `withoutPhoto` quita cuenta como
  dato). Cada retenida es
  una decisión que alguien tiene que tomar; la que no tiene categoría del sitio dice también lo que impide su nombre,
  si algo lo impide («…; y el fabricante no publica un nombre»). Si el archivo de la marca ya tenía ese producto, su
  ficha de antes se conserva mientras tanto, salvo cuando lo retiene la configuración (`hold`) o un producto de esta
  vez de otra página que sí se escribe lleva su nombre: entonces la de antes se quita, o, si su página volvió sin datos
  o con una versión que el validador rechaza, la orden se detiene, como dice «Volver a correr»;
- **sin leer**: la página no respondió 200, o es de otra marca del mismo sitio (`only`).

Lo que se toma de cada página:

- `model`: el código, como dice la configuración. `id`: la marca y el código sin acentos ni signos
  (`golden-eagle-pc100k-p2pd`); sin código, la marca y el nombre.
- `name`: el título seguido del código cuando el título no lo lleva, o el sustantivo de su categoría seguido del código;
  cuando el título no dice qué es el producto, el sustantivo de `nounsBeforeName` va delante.
  Sin ™ ® ©; nunca se corta. Un nombre que lleva, como palabra entera y escrito como lo escribe esa marca, el nombre de
  otra marca de `src/data/brands.json` («3M» en el nombre de un producto de otra marca) retiene el producto: en el
  sitio parecería de esa otra marca.
- `description`: las frases del principio del resumen (o del primer párrafo), enteras y en orden, hasta 300
  caracteres; se detiene antes de la primera que no pasa una regla, no cabe o no termina, y después de la última frase
  de un grupo de líneas cuando el texto no sigue en el grupo siguiente (los separa una línea vacía, o el siguiente no
  empieza otra frase). Un texto que la tienda cortó («…») o de menos de tres palabras no es una descripción. Dónde
  termina una frase y dónde una línea sigue en la siguiente lo dicen las reglas de la prueba de origen (abajo), con las
  mismas funciones: una frase que sigue a «aprox.» va con ella, y si las dos juntas no pasan o no caben, la descripción
  se detiene antes.
- `characteristics`: las líneas de `features` que pasan, de 160 caracteres como máximo, sin repetir una frase de la
  descripción; las primeras 8. Las líneas de una frase que la página partió (abajo: la de arriba termina en una coma,
  en «:», en un artículo, una preposición, una conjunción o una negación, o la de abajo empieza con minúscula) son una
  sola característica, unidas con un espacio. Una línea que termina en otra palabra, sin signo final, seguida de una
  que empieza con mayúscula o una cifra, es un elemento de la lista y queda sola.
- `specifications`: las filas de la tabla que pasan, dentro de los límites del contrato y sin repetir un nombre.
- `standards`: cada norma de `norms` y de las filas de normas, con una cifra y de 80 caracteres como máximo; las
  primeras 12. Nada se saca de un texto corrido.
- `variants`: la etiqueta publicada (o la del diccionario de la configuración), el código y un id del código. Con
  `oneSelector`, ninguna si las opciones son de dos selectores o más.
- `documents`: cada documento con una dirección `https` que el validador acepta, con la etiqueta de la configuración, y
  al final la página del producto, «Página del producto en el sitio del fabricante».
- `image`: la foto principal, si se lee entera y mide 400 px o más por su lado más largo, convertida a WebP (sRGB, de
  1000 px como máximo, quieta, calidad 80) en `src/assets/productos/<id>.webp`.
- `saleUnit`: solo de la configuración.

La única limpieza: una línea, sin caracteres de control ni invisibles, sin ™ ® © (entre dos letras dejan un espacio:
«Pro®Kevlar» da «Pro Kevlar»; antes de un espacio, de un signo o al final no dejan nada), el espacio de no separación como
espacio y sin la viñeta al principio de una línea. La única corrección: un texto que la tienda sirvió con su UTF-8
leído como Windows-1252 («japonÃ©s») se devuelve a su forma, tramo roto por tramo roto, cuando cada tramo se puede
devolver; el resto del texto no se toca («Lente – ArmazÃ³n» da «Lente – Armazón»). Si un tramo no se puede devolver,
el texto no se usa. El informe lista cada reparación. El código de la página que sobrevivió a la descarga (una etiqueta HTML, «[vc_row …]», o un «<» o un «>» suelto al
principio o al final del texto, lo que queda de una etiqueta cortada) no es texto: se deja fuera entero y se cuenta; no
se le quita el signo. Una comparación con su cifra al principio («>40 kN», «< 1 %») es texto. Una línea que la página
del fabricante trae rota (una palabra cortada y pegada a la siguiente, una cifra que no puede ser) y que la
configuración nombra por la huella de la línea limpia (`brokenTexts`) no se publica en ninguna parte: ni sola, ni unida
a la línea que la sigue, ni partida en frases, en la descripción, en las características o en la tabla. Se cuenta bajo
«texto roto en la página del fabricante»: no se completa ni se corrige. La huella puede ser también la de una frase
entera del resumen o de la descripción, cuando la página los publica en una sola línea: la descripción se detiene antes
de esa frase y conserva las anteriores. Así se dejan fuera las medidas de Golden Eagle que no pueden ser o que la misma
página contradice: si no se sabe cuál es la buena, las dos. Una entrada cuya huella no está en ninguna línea ni en
ninguna frase de lo bajado de sus productos va al informe con «ya no está en la página: revisar el ajuste». Un texto en
inglés que la prueba común no puede decir (una línea de menos de ocho palabras, una lista de la tabla con un elemento en
inglés) y que la configuración nombra por la huella del texto como se publicaría (`englishTexts`) se deja fuera entero y
se cuenta bajo «en inglés (englishTexts)»: no se traduce ni se le quita el elemento en inglés. Los nombres de producto y
de marca en inglés no son texto en inglés. Una entrada que esta vez no dejó fuera ningún texto va al informe con «no dejó
fuera ningún texto: revisar el ajuste».

**La voz del vendedor.** Un texto en el que la tienda habla de sí misma o vende («nuestros guantes», «ofrecemos»,
«tenemos», «el más vendido», «el favorito de…», «muy popular», «tienda en línea», «adquirir en línea», «comprar en línea», «pedir en línea», «compra ahora», «envíos», «no busque
más», «los mejores», «precio accesible», «llámanos»), afirma lo que no se puede probar («el más rendidor», «Rendidor.»
como frase entera, «único en el mercado», «los más cómodos del mercado», «número uno», «número 1 en ventas», «el preferido de»,
«líder en», «inigualable», «excelente calidad», «calidad premium», «primera calidad», «calidad superior», «alta
calidad», «producto estrella», «top en ventas», «mejor precio», «pídelo ya», «el producto más completo»), da una
garantía («garantía», «tres años de garantía», «garantiza», «garantizan», «garantizado», «garantizada»,
«garantizados», «garantizadas», «garantizar»: la garantía la da el fabricante, no la promete el catálogo; «garantizado»
y sus formas se cuentan antes bajo R-RULE-06, que el escáner ya busca) o habla de lo
que se pide aparte («sobre pedido», «bajo pedido») o del dinero («precio» o «precios», «costo» o «costos»,
«presupuesto» o «presupuestos», «asequible» o «asequibles» y «dinero», como palabras: el sitio no muestra precios y dice
que los productos se muestran sin precio; «presupuestarias» no cuenta, ni «económico», que en estos catálogos nombra un
peso o un grado del producto, ni «ahorra tiempo») no describe el producto: se deja fuera entero, como cualquier texto
que rompe una regla, y se cuenta bajo «voz del vendedor o frase de venta». Nunca se reescribe. La lista está en `SELLER_VOICE` de `scripts/importar/texto.mjs`.

**Otro modelo.** Una descripción o una característica que lleva, como palabra entera, el código de otro producto de la
misma marca es la de ese otro producto (una tienda que copia la descripción de un modelo en la página de otro): se deja
fuera entera y se cuenta bajo «nombra otro modelo». Los códigos salen de los campos de código de lo bajado de la marca
(los de `codes` y los de las variantes de todas sus filas, sin espacios, con una cifra y de tres caracteres o más),
nunca del texto libre; no cuentan los del producto mismo, los de sus variantes ni el principio del suyo antes de un
guion («SIN-30» en la página de «SIN-30-G»). Sin distinguir mayúsculas ni acentos, y a cada lado de una «/». Con
`modelWords`, también el código que el texto presenta con una de esas palabras («modelo SIN-10» en la página de
SIN-100), aunque no esté en lo bajado. Un kit cuya descripción lista los códigos de sus piezas pierde así su
descripción.

**Cada texto se cuenta una vez.** Un texto que rompe varias reglas se deja fuera una sola vez, bajo la primera que
rompe, en este orden: caracteres rotos; un texto que la configuración dice roto; lo que la configuración o la forma del campo deja fuera (una fila sin valor,
una fila que la configuración no muestra, una norma sin cifra); las reglas del sitio, el inglés y la voz del vendedor;
otro modelo; el largo; y, al final, si ya estaba (repetido) o si sobra (más de las que caben). Por eso, en cada campo, lo leído es lo escrito más lo dejado
fuera, y el informe lo muestra.

## El módulo de una marca

`scripts/importar/marcas/<brandId>.mjs` exporta `settings` (la configuración) y, si hacen falta, `reader` y `pageKey`.
Nada más: una clave que el importador no conoce es un error que la nombra.

### La configuración, clave por clave

La configuración es una tabla que una persona revisa: es el único lugar donde entra su juicio. Nunca lleva el texto de
un producto, salvo el sustantivo de una categoría y las etiquetas que el sitio pone a un documento o a una variante,
que la prueba de origen nombra una por una.

| Clave | Qué dice | Ejemplo |
| --- | --- | --- |
| `approvedOn` | la fecha en que se aprobó la primera importación de la marca (obligatoria): es `approval.on` de cada ficha, así que una segunda corrida no cambia nada | `'2026-11-23'` |
| `modelLabels` | las etiquetas de `codes` que dan el código, en orden de preferencia | `['SKU']` |
| `titleIsModel` | el título de la página es el código | `true` |
| `modelWords` | las palabras con que la marca presenta el código de un producto en sus textos: una descripción o una característica que presenta así un código que no es el del producto, ni el de una de sus variantes, ni el principio del suyo antes de un guion, nombra otro modelo y se deja fuera entera (vale también para un código que no está en lo bajado, como el de un modelo mal escrito) | `['modelo']` |
| `noModel` | el fabricante no publica un código por producto: las fichas no llevan `model` y su id sale del nombre (no va con `modelLabels`) | `true` |
| `modelByUrl` | el código de una página, por su dirección (dos páginas de una tienda comparten un código) | `{ 'https://fabricante.mx/p/sin-1-plus': 'SIN-1+' }` |
| `titleCodeLabel` | la etiqueta de `codes` que la revisión compara con el título, para avisar cuando difieren | `'SKU'` |
| `titleSeparator` | el texto con que el fabricante separa las piezas del título («código - nombre - rasgo - rasgo»): para la prueba de origen, cada pieza del título partido en ese texto es una pieza de la página, y también lo que sigue al código del producto al principio del título, cuando lo sigue un espacio o el separador (también sin uno de sus espacios: «SIN-1 -Nombre», «SIN-1 Nombre»; nunca «SIN-1-Nombre»). Así el lector puede tomar el nombre y las características de las piezas del título | `' - '` |
| `only` | una clave de la fila que debe tener valor para que la fila se lea; las demás son «de otra marca del mismo sitio» | `'uvexInName'` |
| `skip` | páginas que la configuración deja fuera, por código o por dirección, cada una con su motivo | `[{ model: 'SIN-0', reason: 'Es una página de relleno.' }]` |
| `hold` | productos que no se importan hasta que alguien decida (sus datos bajados están mal, o su página dice que no está listo), por código o por dirección, cada uno con su motivo: el informe los lista entre los retenidos, su ficha de antes no se conserva y la revisión de lo bajado no los cuenta, aunque sus códigos siguen contando para revisar a los demás productos | `[{ model: 'SIN-8', reason: 'Sus variantes llevan los códigos de otro producto.' }]` |
| `categories` | la tabla de categorías: nombre del fabricante → `{ categoryIds, noun?, alone? }`, `null` (no decide: otro nombre del producto decide) o `'out'` (fuera de las diez categorías) | `{ Guantes: { categoryIds: ['manos'], noun: 'Guante' }, Accesorios: null, Detectores: 'out' }` |
| `defaultCategoryIds` | las categorías de todos los productos cuando las páginas no tienen ninguna | `['ropa']` |
| `productCategoryIds` | las categorías de un producto cuya página no tiene ninguna, por código o por dirección | `{ 'SIN-3': ['manos'] }` |
| `productCategories` | las categorías de un producto, por código o por dirección, aunque su página tenga las suyas: ganan sobre la tabla, y el producto nunca queda fuera de las diez categorías. Un producto no va en esta clave y en `productCategoryIds` a la vez | `{ 'SIN-6': ['ropa'] }` |
| `nameFrom` | `'title'` (el título, seguido del código si no lo lleva) o `'noun'` (el sustantivo de su categoría seguido del código) | `'noun'` |
| `names` | el nombre de un producto, por código o por dirección: un texto que está en su página (raro) | `{ 'SIN-4': 'Guante de nitrilo' }` |
| `nouns` | el sustantivo con que empieza el nombre de un producto, por código o por dirección, seguido de su código (como `nameFrom: 'noun'`, pero para ese producto): el que su página (o una página hermana: una de lo bajado que lleva, entre sus categorías del fabricante, la última de la suya) usa para decir qué es. Para un nombre publicado que dice otro producto («Ropa para Soldadura» en unos guantes). La prueba de origen lo busca en su página y en sus hermanas sin distinguir mayúsculas, como palabra entera; si no está, se detiene. Un producto no va en esta clave y en `names` a la vez | `{ 'SIN-6': 'Manga' }` |
| `nounsBeforeName` | el sustantivo que va antes del nombre publicado de un producto (el título o el que da el lector), por código o por dirección, cuando ese nombre no dice qué es el producto (una línea, un modelo o un uso: «Altas temperaturas» da «Visor Altas temperaturas»): el nombre es el sustantivo, el nombre publicado y el código si no lo lleva. El sustantivo, como en `nouns`, está en su página o en una página hermana; la prueba de origen lo busca ahí y prueba el resto como cualquier nombre. Un producto no va en esta clave y en `names` o `nouns` a la vez | `{ 'SIN-7': 'Peto' }` |
| `descriptionFrom` | de dónde salen las frases de la descripción: `'summary'` o `'description'`; sin la clave, del resumen y, si no hay, del primer párrafo | `'description'` |
| `features` | `false`: las líneas de `features` no se usan (por ejemplo, cuando son las mismas en todos los productos) | `false` |
| `bulletItems` | `true`: en una lista de características donde alguna línea lleva viñeta («•»), una línea sin viñeta sigue el elemento de la anterior (unida con un espacio) y una con viñeta empieza otro, aunque la anterior termine sin signo y la siguiente empiece con mayúscula, una cifra o «(». Una lista sin viñetas sigue la regla de siempre. La prueba de origen agrupa igual las líneas de `features` | `true` |
| `lowercaseJoins` | `false`: una línea que empieza con minúscula no sigue por eso la anterior que no termina su frase: queda como su propia pieza, en lo que se escribe y en la prueba de origen. Las demás uniones de líneas (después de una coma, de «:», de un artículo, una preposición o una conjunción, o de una línea en mayúsculas) siguen igual. Para un fabricante que escribe elementos de una lista en minúscula, uno debajo de otro; sin la clave, una línea en minúscula sigue la anterior | `false` |
| `descriptionLines` | `true`: los elementos de `description` son las líneas de un solo texto, no párrafos. Sus encabezados (una línea que termina en «:» y no lleva una palabra que niega: «Función:», «Características:») lo parten en secciones: un encabezado es una pieza sola y nada se une por encima de él; dentro de una sección, un texto puede cruzar de una línea a otra como en el resumen. El lector elige la sección (con `isHeading` de `scripts/importar/texto.mjs`) y la deja como párrafo | `true` |
| `englishPages` | `true`: una página cuyo resumen o primer párrafo de la descripción está en inglés es una página en inglés, y todo su texto (descripción, características, filas de la tabla, etiquetas de variantes y nombres de documentos) se deja fuera y se cuenta bajo «en inglés (la página está en inglés)», también las líneas de menos de ocho palabras, que solas no se pueden decir en inglés. Quedan el nombre y las normas. Para un sitio que mezcla páginas en español y en inglés | `true` |
| `normSpecs` | las filas de la tabla cuyo valor es una lista de normas: van a `standards`, partidas en sus comas | `['Norma']` |
| `dropSpecs` | las filas de la tabla que nunca se muestran | `['Nombre']` |
| `variantSpecs` | las filas que se quitan solo cuando las variantes escritas del producto llevan ese atributo: su nombre, que es también el del atributo, o `{ name, attribute }` cuando la tabla nombra la fila de otra forma que el atributo de las variantes | `['Color', { name: 'Tallas', attribute: 'Talla' }]` |
| `specNames` | los únicos nombres de fila que se admiten | `['Material', 'Peso']` |
| `dropSpecValuesStartingWith` | el principio de un valor que no es un valor sino el texto de un control del formulario | `['Elige una opción']` |
| `variantLabels` | etiqueta del fabricante → etiqueta que se muestra, para las etiquetas que la revisión señala como identificadores | `{ njhv: 'Naranja' }` |
| `codeAsLabel` | cuando la etiqueta de una variante no se puede usar (falta, pasa de 120 caracteres o rompe una regla), su código es su etiqueta | `true` |
| `oneSelector` | `true`: lo bajado son las opciones de cada selector de la página, no sus combinaciones. Un producto cuyas opciones llevan dos nombres de atributo o más (dos selectores, como la talla y el color) no lleva variantes: cada opción se cuenta bajo «opciones de dos selectores o más: sus combinaciones no se publican». Las de un solo selector son variantes como siempre | `true` |
| `variantsNotOffered` | las variantes que no se ofrecen, por el valor de un atributo | `[{ attribute: 'Estado', value: 'Descontinuado' }]` |
| `dropValues` | valores publicados que no son del producto (una talla que una hoja de cálculo volvió un número de fecha), por su texto exacto y, si hace falta, solo para los productos que nombra por código o por dirección: la fila de la tabla o la variante (por su etiqueta o un atributo) con ese valor se deja fuera entera y se cuenta en su propia línea del informe; si no queda ninguna variante, el producto no tiene variantes | `[{ value: '99999', products: ['SIN-7'] }]` |
| `brokenTexts` | líneas que la página del fabricante publica rotas, por la huella sha256 de la línea limpia (para no copiarla en la configuración), los productos que la llevan, por código o por dirección, y el motivo (20 caracteres o más): esa línea no se publica en ninguna parte (ni unida a la siguiente ni partida en frases) y se cuenta como texto roto, también cuando la descripción se detiene antes de llegar a ella; la huella de una frase entera del resumen o de la descripción detiene la descripción antes de esa frase; una huella que no está en ninguna línea ni en ninguna frase de lo bajado de sus productos se dice en el informe | `[{ sha256: '<64 cifras>', products: ['SIN-9'], reason: 'La línea trae una palabra cortada y pegada.' }]` |
| `englishTexts` | textos que la página del fabricante publica en inglés y que la prueba común no puede decir (una línea corta, una lista de la tabla con un elemento en inglés), por la huella sha256 del texto como se publicaría (para no copiarlo en la configuración), los productos que lo llevan, por código o por dirección (sin `products`, todos los de la marca), y el motivo (20 caracteres o más): ese texto se deja fuera entero (una característica, una frase de la descripción, el valor o el nombre de una fila de la tabla, la etiqueta de una variante, que con `codeAsLabel` pasa a ser su código) y se cuenta bajo «en inglés (englishTexts)»; una entrada que no deja fuera nada se dice en el informe | `[{ sha256: '<64 cifras>', reason: 'Una característica en inglés.' }]` |
| `documentLabels` | la etiqueta de la ficha técnica: `one` cuando el producto tiene un documento; `several`, con `{nombre}` (el nombre publicado del documento sin «.pdf», o el del archivo de su dirección), cuando tiene varios | `{ one: 'Ficha técnica del producto (PDF)', several: 'Ficha técnica del producto: {nombre} (PDF)' }` |
| `documentLabelsAsPublished` | las etiquetas de los documentos se usan como las publica el fabricante (no va con `documentLabels`) | `true` |
| `saleUnits` | categoría del sitio → unidad de venta, para los productos cuyas categorías están todas en la tabla | `{ calzado: 'par' }` |
| `placeholderPhotos` | fotos de relleno que no se usan, por su dirección o por un sha256: vale el sha256 de los bytes del archivo bajado y también el campo `images[].sha256` que la descarga declara (casi nunca son el mismo: la descarga calcula el suyo de otra forma, así que cualquiera de los dos sirve). Una ficha de antes que se conserva porque su página volvió sin datos (también con otro código) queda sin foto si la que su página publica esta vez es de relleno; la que se conserva por otro motivo (ya no está en lo bajado, su página quedó retenida o no respondió, el validador rechaza su versión de esta vez) guarda su foto hasta que su página vuelva con datos o `withoutPhoto` se la quite | `['https://fabricante.mx/sin-foto.png']` |
| `withoutPhoto` | productos que se escriben sin foto (su fabricante pidió quitarla), por código o por dirección, cada uno con su motivo: la ficha se escribe sin `image` y su foto se quita de `src/assets/productos/` | `[{ model: 'SIN-3', reason: 'El fabricante pidió quitar la foto.' }]` |
| `mainPhotos` | la foto principal que se escribe para un producto cuya página publica una foto de relleno, ninguna, una de menos de 400 px o la de otro producto, por código (`model`) o por dirección (`url`): `file` es la foto ya bajada, relativa a la carpeta de la descarga (sin `/` al principio ni `..`), `photoUrl` la dirección `https` de donde se bajó y `reason` por qué. Debe ser una foto del mismo modelo publicada por el fabricante; la ficha sigue citando la página del producto como fuente. Si el archivo no está, el producto queda sin foto («el archivo de la foto no está en la carpeta»); una entrada que no nombra ningún producto se dice en el informe | `[{ url: 'https://fabricante.mx/st1', file: 'fotos-agregadas/st1.jpg', photoUrl: 'https://cdn.fabricante.mx/st1.jpg', reason: 'La página muestra la foto de relleno.' }]` |
| `retired` | productos que el negocio dejó de ofrecer, por código o por id, con su motivo | `[{ model: 'SIN-5', reason: 'Se dejó de ofrecer.' }]` |
| `acknowledged` | hallazgos de la revisión de lo bajado que alguien revisó y están bien: la revisión, los productos que cubre (`products`, por dirección o por código, sin distinguir mayúsculas, acentos, espacios ni guiones, como el catálogo compara modelos) o cuántas filas como máximo (`max`), y el motivo (20 caracteres o más, no solo signos) | `[{ check: 'paginas-sin-200', max: 3, reason: 'Productos que el fabricante retiró y todavía lista.' }]` |

Sin `documentLabels` ni `documentLabelsAsPublished`, los documentos bajados se dejan fuera (se cuentan) y la ficha
lleva solo la página del producto.

### El lector (`reader`)

Una función pura fila → fila para lo que una tabla no puede decir: «el título es código - nombre - rasgo - rasgo», «la
descripción son las líneas entre `Función:` y el siguiente encabezado», «una línea sin viñeta sigue a la anterior».
Devuelve la misma clase de fila con cada pieza en su lugar, y puede marcar una fila como dejada fuera con
`leftOut: '<motivo>'` (queda retenida con ese motivo) o como fuera por una decisión de quien dirige el proyecto con
`outByDecision: '<motivo>'` (no se escribe ni se retiene: el informe la cuenta aparte, con ese motivo, y su ficha de
antes no se conserva; esa clave de una fila bajada no se lee). Puede dar también el nombre, `name`: un texto de la página (una
línea, o una línea sin su punto final) que va en lugar del título, seguido del código cuando no lo lleva; `names`,
`nouns` y `nameFrom: 'noun'` de la configuración ganan sobre él, y `nounsBeforeName` va delante de él. Solo el lector da `name`: esa clave de una fila bajada
no se lee.

Un lector **solo elige, parte en los separadores del propio fabricante y une líneas que están seguidas en la página**.
Nunca escribe una palabra, no cambia una letra ni une dos líneas que no están seguidas. No hace falta confiar en eso: la
prueba de origen lo comprueba en cada corrida y se detiene, con el producto, el campo y el texto, si un texto no está
en la página bajada. El lector recibe una copia de la fila; la prueba usa la fila como se bajó.

**Qué lee la prueba de origen.** Solo las claves de la fila que guardan el texto de la página: `title`, `codes` (sus
etiquetas y sus valores), `breadcrumbs`, `categories`, `summary`, `description`, `features`, `specs` (sus nombres y sus
valores), `variants` (sus etiquetas y sus códigos), `norms`, `packaging` y las etiquetas de `documents`. Nunca lo que
escribió el programa de descarga (`notes`, `raw`, `url`, `fetchedAt`, `brandId`, `lang`, `status`) ni las fotos. La
página son piezas: una fila de la tabla, una norma, cada línea del resumen, cada línea de un párrafo de la
descripción, cada línea de las características, una etiqueta. Con `titleSeparator`, también cada pieza del título
partido en el separador del fabricante, y lo que sigue al código al principio del título, partido igual: dos piezas
pegadas o una pieza cortada no están en la página.

Una línea sigue en la siguiente (y la siguiente nunca es una pieza sola) cuando no termina una frase y termina en una
coma, en «:», en un artículo («el», «la», «los», «las», «lo», «un», «una», «unos», «unas», «al», «del»), en una
preposición («a», «ante», «con», «contra», «de», «desde», «durante», «en», «entre», «hacia», «hasta», «mediante»,
«para», «por», «según», «sin», «sobre», «tras», «versus», «vía»), en una conjunción o en «que» o «como» («y», «e»,
«o», «u», «ni», «pero», «sino», «aunque», «porque», «que», «como», «cuando», «donde», «mientras»), o en una palabra
que niega (la lista de abajo); una palabra de una sola letra cuenta solo en minúscula: «Clase A» o «Tipo E» al final
de una línea es el nombre de una clase. También sigue una línea en mayúsculas cuando la siguiente está en mayúsculas y
las líneas en mayúsculas que siguen llegan, sin una línea vacía, a una que termina una frase («ESTE GUANTE ES» / «APTO
PARA SOLDAR.»); una lista en mayúsculas («PUÑO TEJIDO» / «PALMA LISA», una lista de códigos o de títulos) nunca
termina una frase y queda en piezas. Y una pregunta sigue en la línea de su respuesta cuando la respuesta empieza con
una negación («¿Apto para chispa?» / «No.»). Y una línea que no termina una frase sigue en la siguiente cuando esta
empieza con minúscula (con lo que abre delante: comillas, «(», «¿», «¡»): la página partió ahí la frase («Las
perforaciones no afectan su» / «flotabilidad.», «Una frase partida» / «en dos líneas»). Esas líneas son una sola pieza,
unidas con un espacio. Una línea que termina en otra palabra, sin signo final, seguida de una que empieza con
mayúscula o con una cifra, es un elemento de una lista (así son casi todas las listas de características) y queda
sola. Una línea vacía, o que es solo una viñeta,
corta: nada se une por encima de ella. Una línea que la configuración dice rota (`brokenTexts`) no da ninguna pieza: ni
ella, ni la pieza que la une a otra.

Una frase termina en «.», «!» o «?», con lo que la cierra, donde termina la pieza o seguido de un espacio y de una
mayúscula, una cifra o un signo que abre («¿», «¡», comillas, un paréntesis). No termina una frase: el punto de «3.5»;
un punto seguido de una minúscula («1.83 m. de largo»); el punto de una abreviatura de una lista cerrada, escrita como
en la página: «p.», «pág.», «págs.», «No.», «Núm.», «núm.», «aprox.», «Aprox.», «approx.», «pulg.», «Ref.», «ref.»,
«Mod.», «Ej.», «ej.», «Fig.», «Tel.», «Art.», «Vol.», «vol.», «Sr.», «Sra.», «Dr.», «Ing.», «Lic.», «Cía.», «vs.» y las
que se encontraron en las ocho descargas: «máx.», «max.», «Max.», «mín.», «min.», «Min.», «MIN.», «uds.», «diam.»,
«EE.UU.» y «St.» (la lista es `ABBREVIATIONS` de `scripts/importar/texto.mjs`); unos puntos suspensivos («...» o «…»);
ni un «?» seguido de una minúscula o de una respuesta que empieza con una negación («¿Apto para chispa? No.» es una
sola frase). Una unidad o «etc.» («m.», «cm.», «mts.», «kg.», «etc.») y una palabra cualquiera («luz.», «gas.») no
son abreviaturas: terminan la frase cuando lo que sigue empieza otra.

Un texto de una ficha es, y nada más:

- una pieza entera;
- frases enteras y seguidas de una pieza: empieza donde empieza la pieza o una frase y termina donde termina la pieza o
  una frase;
- el campo entero de una pieza después de un «:» seguido de un espacio, si su rótulo (lo de antes del «:», desde donde
  empieza su frase) no lleva una palabra que niega: «no», «ni», «sin», «nunca», «jamás», «tampoco», «ningún»,
  «ninguna», «ninguno», «nada», «excepto», «salvo», «prohibido», «prohibida», «prohibidos» o «prohibidas», en
  mayúsculas o minúsculas, con acento o sin él. «Uso: No apto para soldar» da «No apto para soldar», entero; «No
  recomendado para: soldar» no da «soldar», ni «No cumple: NORMA 1» da «NORMA 1». Vale también cuando el «:» termina
  la línea: el campo es la línea siguiente, que va unida al rótulo y no es una pieza sola;
- una norma: también un elemento entero de una fila de normas de la configuración (`normSpecs`), partida en sus comas;
- frases enteras de piezas seguidas de un mismo texto del resumen o de un mismo párrafo de la descripción (con
  `descriptionLines`, de una misma sección de la descripción), unidas con un espacio, solo donde la primera termina una
  frase del texto unido y no las separa una línea vacía: así se escribe una descripción de varias líneas. Dos párrafos de la descripción o dos líneas de las características nunca se unen
  si la página no partió ahí una frase.

Un texto que no es ninguna de estas detiene la importación: el final de una línea con el principio de la siguiente,
un texto que empieza o termina a media frase («apto para soldar» de «No apto para soldar»; una frase que empieza
después de «aprox.» o termina en «No.»; una pregunta sin su respuesta), una línea que sigue una frase partida, sola, o
la línea donde esa frase empieza, sola; dos líneas de una lista pegadas; el campo de un rótulo con negación; dos
párrafos que terminan su frase pegados; dos líneas con una línea vacía en medio; o dos claves (el final del resumen y
el principio de la descripción, el título y la etiqueta del código, una característica y el nombre de una fila).

El límite: la prueba no ve lo que la página no dice. Una frase que la página partió después de una palabra cualquiera
antes de una mayúscula o una cifra («El guante no resiste» / «300 grados») son dos piezas, como dos elementos de una lista, y la prueba no lo puede
saber: «300 grados» solo pasa. Con las descargas de noviembre de 2026 pasa en JYRSA: la página de JYR-5000 parte la
designación de una norma antes de su número, y la de ECO-1094MEDN90, JYR-1016MBN90 y JYR-4007 parte una frase en
mayúsculas antes de una cifra. El importador no las une; en JYR-5000 la línea de la norma se deja fuera de todos modos
(R-RULE-04), y su descripción no se publica.

Dos textos se prueban como par: una especificación (su nombre
y su valor son el nombre y el valor enteros de una misma fila de la tabla, no el nombre de una y el valor de otra, ni un
pedazo de la celda) y una variante con código (su código es el código entero de una opción, y su etiqueta es la
etiqueta entera de esa misma opción, la que el diccionario da para esa etiqueta, o el código mismo: «Grande» no es la
etiqueta de la opción «Extra Grande»).

Lo único que se excusa, y nada más:

- el código que la configuración da para esa página (`modelByUrl`), cuando la página no lo publica;
- el código agregado al final del nombre;
- el punto final de la línea de la página que da el nombre (o su principio, delante del código): un nombre no termina en
  «.»;
- delante de ese código, el sustantivo de una categoría de la configuración (`categories`, `noun`), o el del producto en
  `nouns`: este último vale solo si está en su página (también en una línea que la configuración dice rota: esa línea no
  se publica, pero dice qué es el producto) o en una página hermana (la de lo bajado que lleva la última categoría del
  fabricante de la suya), sin distinguir mayúsculas;
- delante del nombre publicado, el sustantivo del producto en `nounsBeforeName`, con la misma condición;
- la etiqueta de una variante que da el diccionario (`variantLabels`), un código usado como etiqueta y una etiqueta
  repetida con su código entre paréntesis;
- las etiquetas de documentos de la configuración (`documentLabels`, con el nombre publicado del documento, entero o
  sin su «.pdf», o, sin él, el nombre del archivo de su dirección) y las publicadas, enteras, si la configuración las
  admite (`documentLabelsAsPublished`);
- la etiqueta de la página del producto, con la dirección de esa misma página;
- el texto alternativo de la foto, que es el nombre (o su principio).

La dirección de cada documento también se prueba: es la de un documento de la fila o la de su página, la misma página
como las compara `src/lib/address-match.mjs`.

### La misma página (`pageKey`)

Una función pura dirección → texto: dos direcciones que dan el mismo texto son la misma página. Sirve para reconocer
una ficha escrita a mano cuya fuente es la misma página con otra ruta (por ejemplo, el número después de `/p/`).

## La revisión de lo bajado

Antes de transformar nada, el importador cuenta. **Se detiene** con:

- el mismo juego de códigos de variante en dos productos o más (`juegos-de-variantes`: el lector de la descarga tomó el
  bloque de otro producto); los ejemplos dicen los códigos que comparten;
- más del 2 % de los productos con códigos de variante que llevan el juego entero de otro producto
  (`variantes-de-otro-producto`: ninguno de sus códigos empieza con un código propio y todos empiezan con un código de
  un mismo producto distinto; los juegos rotaron entre productos sin repetirse); los ejemplos dicen los códigos y los
  dos productos. Por debajo del 2 % es un aviso;
- más del 2 % de las tablas que no cuadran (`tablas-que-no-cuadran`: la tabla está corrida, nombre con nombre y valor
  con valor, o los valores corridos una fila): una fila sin nombre (salvo la tabla vacía: una sola fila, sin nombre, con
  un texto de relleno como «N/A», que no tiene con qué correrse); un valor que es el nombre de una fila de la marca,
  lo use un producto o muchos, aunque otros productos publiquen el mismo par (un lector que se equivoca siempre igual
  repite el par en cada tabla que corre); un nombre que lleva dos filas o más («Material: Lona Ancho: 40 mm», el valor
  de la fila de antes); o una fila de normas de la configuración (`normSpecs`) cuyo valor no lleva una cifra. Un par de
  verdad que la revisión señala («Tipo: Repuesto», cuando «Repuesto» es también el nombre de una fila de otro
  producto) se revisa en su página y se reconoce por sus productos en `acknowledged`. Lo que esta revisión no puede
  ver: en una marca que repite un mismo nombre de fila en casi todas sus tablas (MR Seguridad), una tabla corrida da
  pares que esta revisión no distingue de los de verdad, y las tablas se importan como se bajaron;
- más del 5 % de las páginas que no respondieron 200 (`paginas-sin-200`);
- dos productos con el mismo código principal (`codigo-principal-repetido`).

Un producto que la configuración retiene (`hold`) no se revisa: no es un hallazgo ni cuenta entre los productos de
ninguna revisión, porque no se importa. Retenerlo cubre solo esa fila: sus códigos siguen contando para revisar a los
demás. Otro producto que lleva su juego entero de códigos de variante, el mismo juego o su código principal sigue
siendo un hallazgo, y el ejemplo dice que el otro está retenido; retener un producto nunca deja sin revisar los
códigos de otro.

Una detención significa que **los datos bajados de esa marca parecen estar mal leídos: hay que corregir la descarga, no
el importador**. Si alguien revisó el hallazgo y está bien (las páginas caídas son productos que el fabricante retiró;
dos páginas comparten el código de la tienda y la configuración da el de cada una), se reconoce en `acknowledged` con
su motivo (de 20 caracteres o más, que diga qué se revisó) y con los productos que cubre (`products`, por dirección o
código) o con cuántas filas como máximo (`max`): pasa a aviso y el informe dice el motivo. Un reconocimiento cubre solo
eso: si la revisión encuentra un producto que no nombra, o más filas que su máximo, se detiene como si no estuviera
reconocido y dice cuántas filas encontró y cuántas admite el reconocimiento. No hay una opción que se salte la
revisión.

Los **avisos** van al informe con hasta cinco ejemplos (el código distinto del título, con todos los productos: quien
revisa la marca necesita la lista entera de los códigos que no se usan): etiquetas de variante con forma de identificador
(`etiquetas-como-identificador`), variantes cuyos códigos no se parecen al del producto (`variantes-sin-parecido`), la
misma foto principal en dos productos (`misma-foto`), el mismo documento en tres (`mismo-documento`), texto en inglés
(`texto-en-ingles`), caracteres rotos (`caracteres-rotos`), un título de relleno (`titulo-de-relleno`), un texto de
relleno (`texto-de-relleno`), un producto sin código (`sin-codigo`), el texto de un control del formulario
(`control-de-formulario`), un resumen cortado con «…» (`resumen-cortado`) y un código distinto del título
(`codigo-distinto-del-titulo`).

## El informe

`src/data/importado/<brandId>.informe.md` se escribe junto con el archivo y, como él, da los mismos bytes con la misma
descarga. En este orden:

1. las cuentas: páginas leídas, fichas escritas, omitidas, fuera de las diez categorías, fuera por decisión de quien
   dirige el proyecto (solo si hay alguna), retenidas, conservadas de antes, reemplazadas y retiradas; cuántas fichas tienen cada bloque y cuántas no tienen ningún texto del fabricante;
2. los avisos de la revisión, y los hallazgos reconocidos con su motivo;
3. **las retenidas**, con su título, su página y el motivo;
4. las omitidas, con el motivo;
5. las que quedan fuera de las diez categorías, por categoría del fabricante, y, si hay, las que quedan fuera por
   decisión de quien dirige el proyecto, por motivo;
6. las conservadas de antes, cada una con su motivo («ya no aparece en lo bajado», «su página se leyó y esta vez quedó
   retenida…», «el validador del catálogo rechaza su versión de esta vez…» o «la descarga no trajo datos del
   producto»), las reemplazadas (su página dio esta vez otra ficha), las
   retiradas y las páginas que no respondieron 200, cada una con su ficha de antes si la tenía, si hay;
7. lo que se dejó fuera, por campo y regla, con hasta tres ejemplos; cada campo empieza con sus cuentas, «4 leídas = 3
   escritas + 1 dejada fuera» (si alguna vez no suman, el informe lo dice: es un defecto del importador), y dice lo que
   incluyen las leídas que no vienen de ese campo de la página: entre los documentos, la página de cada producto, que
   agrega el importador; entre las normas, las designaciones de las filas de normas de la tabla (`normSpecs`). Las
   líneas de `features` que la configuración no lee (`features: false`) se cuentan en su propia línea, «12 bajadas que
   no se leen»;
8. por código, los productos que pierden un texto con «100 %» (abajo), también el que se retiene porque su nombre lo
   lleva;
9. las entradas de `brokenTexts` cuya huella ya no está en ninguna línea ni en ninguna frase de lo bajado de sus
   productos: «ya no está en la página: revisar el ajuste», y las de `englishTexts` que esta vez no dejaron fuera ningún
   texto: «no dejó fuera ningún texto: revisar el ajuste»;
   después, las de `withoutPhoto` que no nombran ninguna página leída ni ninguna ficha de antes, y las de
   `placeholderPhotos` que no son la foto principal de ninguna página de lo bajado (por su dirección, por el sha256 que
   la descarga declara o por el de los bytes del archivo): «revisar el ajuste». Estas dos se dicen también en la
   consola, en una línea «Aviso: …» cada una, porque una foto que había que quitar no puede quedarse callada;
10. los productos distintos que comparten los mismos bytes de foto o la dirección de un documento (sin contar la página
   de cada producto), como los publica el fabricante, para revisar que sean productos distintos;
11. los caracteres rotos reparados (antes → después);
12. las categorías del fabricante con lo que hace la tabla de cada una, y las que la tabla no tiene (una categoría
   nueva en el sitio del fabricante aparece aquí).

**«100 %».** El sitio publica «100 %» solo como la composición, junto a un material de la lista cerrada del escáner
(R-RULE-06, `scripts/scan-dist.mjs`); un texto con cualquier otro «100 %» se deja fuera entero, y el informe nombra
cada producto que pierde uno, por código. Si falta un material en esa lista, se agrega en el escáner; el texto nunca
se reescribe. Con las descargas de noviembre de 2026, Golden Eagle pierde así una frase de la descripción de K118, K218, KB218,
9200, SAP-D, SAP-D-ULT, SAP-DG, SAP-DG-ULT, SAR-D, SAR-DG, SAW-AD, SAW-DG, SAW-DGLD, SAW-ZD, SAW-ZDG, SAW-ZDGD,
SAW-ZDGLD, SAW-ZDLD, SAW-ZNDD, SAX-D y SAX-DG, y MR Seguridad pierde una línea de SR1013, SR1014, SR1014-R, SR1038,
SR1042, SR1043, SR1060 y SR1075 y retiene SR1073 y SR1074, cuyo nombre lleva «100 %». MCR Safety pierde una frase de
la descripción de 39142, 39418, 39423, SX9629, SXA9378T y SXA9378TE y una característica de 8600C, y retiene 9662,
SX39136CL, SX9627, SX9633 y SX9633X, cuyo nombre lleva «100 %». Derma Care pierde una frase de la descripción de
15-550-B y ME-9720. JYRSA pierde una característica de DB-32, DB-32DISP500PR, DB-32ORNG, DB-33YELW, DD-1058BIO,
DD-1158V, DD-1219NVCR, DD-2021V, ECO-1155BIO, EKHO-27AM, EKHO-27AZBDET, EKHO-32CJ, EKHO-32PINK, EKHO-32RDETCJ,
EKHO-33CJ, JYR-CAM100 y JYR-PAN100. DuPont y Uvex no pierden ninguno. MSA, que no publica códigos, pierde un texto con
«100 %» en siete productos; su informe los nombra por su título y su página. Safe-Fit pierde 24 textos con «100 %» de
21 productos; su informe los nombra por código.

**Qué hacer con una retenida.** O se corrige el módulo de la marca (una categoría que falta en la tabla, un código por
dirección, una etiqueta del diccionario) y se vuelve a correr la orden, o se acepta que ese producto no entra. Nunca se
escribe a mano en el archivo importado: la siguiente corrida se detiene y lo dice («el archivo se editó a mano»), y el
texto ya no sería el del fabricante. Si hace falta ese producto con otras palabras, se escribe como ficha a mano en
`catalog.json`, y desde entonces el importador lo omite.

## Volver a correr

- La misma carpeta da los mismos bytes: el archivo, su manifiesto, el informe y cada foto. Las fichas se escriben ordenadas por id, con
  sus claves en un orden fijo, y ninguna lleva la fecha de hoy.
- Una ficha que estaba en el archivo y que esta vez no sale (el producto ya no está en lo bajado, su página falló,
  quedó retenido, o el validador del catálogo rechaza su versión de esta vez) **se conserva como estaba**, con su foto,
  y el informe la lista una vez: en las conservadas de antes con su motivo, o con su página en las que no respondieron
  200. El motivo de la retención o del rechazo sigue entre las retenidas: alguien tiene que decidir. Si la versión
  rechazada traía otro código de la misma página, la ficha de antes no se cuenta entre las reemplazadas: se conserva.
  También la que vuelve vacía: si la página de un producto que el archivo ya tiene esta vez no trae foto, descripción,
  características ni especificaciones, no se retiene ni se borra; queda la ficha de antes, byte por byte y con su foto,
  y el informe la cuenta entre las conservadas con el motivo «la descarga no trajo datos del producto». La foto es la
  excepción cuando la que su página publica esta vez es de relleno (`placeholderPhotos`, por su dirección, por el
  sha256 declarado o por el de sus bytes): una foto de relleno no es un dato del producto, así que la ficha de antes se
  conserva sin foto y su archivo se quita, como hace `withoutPhoto`. Esa excepción es solo de la ficha que vuelve vacía:
  la que se conserva por otro motivo guarda su foto hasta que su página vuelva con datos o `withoutPhoto` se la quite.
  Lo mismo si la página vuelve vacía y con otro código: la ficha nueva se retiene («la página no publica datos del
  producto») y la de antes se conserva, con el motivo «la descarga no trajo datos del producto» y sin la foto de
  relleno, y no se cuenta entre las reemplazadas. Una descarga fallida, vacía o rechazada nunca borra un producto
  publicado. Lo que esta vez se dejó fuera a propósito no se conserva: la configuración la deja fuera (`skip`) o la
  retiene (`hold`), es de otra marca del mismo sitio (`only`), quedó fuera de las diez categorías o por una decisión de
  quien dirige el proyecto (`outByDecision`), una ficha escrita a mano la tiene, o un producto de esta vez de otra página que sí se escribe lleva su nombre y la página de la de antes
  no volvió sin datos ni con una versión que el validador rechaza (el informe lo dice entre las retenidas: «se quita la
  de antes»). Si ese producto no se escribe (su página no trae datos o el validador lo rechaza), la de antes se conserva
  con su propio motivo.
- **La única excepción es la configuración: retirar es un acto de quien dirige el proyecto.** `retired` es su decisión
  explícita sobre una página o un nombre, y por eso puede quitar del archivo una ficha publicada cuando la descarga no
  podría: si una página publicada vuelve vacía con un código nuevo que está en `retired`, la ficha retirada de esta vez
  reemplaza a la de antes (el informe la cuenta entre las reemplazadas y entre las retiradas, y la foto de la de antes
  se quita); y una ficha retirada de otra página que lleva el nombre de una publicada la quita, como cualquier ficha de
  esta vez que se escribe (una ficha retirada también tiene su página y su nombre).
- **Dos fichas con el mismo nombre detienen la orden.** Si la ficha de antes que se conserva porque su página volvió sin
  datos, o con una versión que el validador rechaza, tiene el nombre que esta vez lleva un producto de otra página que
  sí se escribe, ninguna de las dos se quita sola y el sitio no publica dos productos con el mismo nombre: la orden se
  detiene, no escribe nada y no borra nada. El mensaje nombra las dos fichas con su id y su página («Dos fichas de
  Golden Eagle llevarían el mismo nombre, «…»: golden-eagle-… (https://…) y golden-eagle-… (https://…).») y dice qué
  hacer: mirar las dos páginas en lo bajado y, si la página volvió sin datos y el producto que da esta vez ya no se
  ofrece, retirar ese código con `retired` (el mensaje escribe la entrada): la ficha de antes se quita y la otra se
  escribe con ese nombre; si no, esperar a la siguiente descarga, y cuando esa página vuelva con datos su ficha nueva
  reemplaza a la de antes. Si el validador rechazó la versión de esta vez, el mensaje dice el rechazo, y retirar una de
  las dos no basta (una ficha retirada también lleva su nombre): se espera a la siguiente descarga.
- Una página da un solo producto: si su página da esta vez otra ficha (el fabricante cambió el código) y esa ficha se
  escribe, la de antes se quita, no queda al lado, y el informe la lista en las reemplazadas.
- Y una ficha es de una sola página: si una ficha de esta vez tiene el id de una de antes que venía de otra página (dos
  páginas cambiaron de código, o la configuración da a una página el código de otra), la orden se detiene, nombra las
  dos páginas y no escribe nada. Si es el mismo producto en otra dirección, se quita la ficha de antes del archivo de la
  marca y se corre otra vez.
- Una corrida completa quita de `src/assets/productos/` cada foto de esta marca (su nombre empieza con el id de la
  marca y un guion) que no usa ninguna ficha, también la que dejó una corrida que se cortó, y las nombra en lo que
  imprime («Fotos de la marca que no usa ninguna ficha, quitadas: …»; con `--simular`, «que se quitarían»). Las de las
  fichas escritas a mano y las de otras marcas nunca se tocan.
- Nada queda a medias: todo se arma en memoria (las fotos, convertidas en una carpeta temporal del sistema), el
  resultado entero pasa por el validador del catálogo y los archivos se reemplazan al final, en este orden: el
  manifiesto, el archivo de la marca, el manifiesto otra vez, el informe y al final las fotos. Si algo falla al
  escribir, los archivos quedan como estaban. Si el programa se corta (lo matan, se va la luz), lo que ya estaba queda
  como estaba mientras convierte las fotos; la siguiente corrida quita primero lo que dejó (los archivos
  `.importando` y su carpeta temporal), lo dice en la primera línea y escribe lo que faltó. Si se corta mientras
  escribe las fotos (lo último), el archivo de la marca y su manifiesto ya son los nuevos y faltan las fotos que no
  alcanzó a escribir: la marca necesita otra corrida, y hasta entonces `npm run validate:catalog` se detiene con una
  sola línea por archivo («importado/<brandId>.json: faltan N fotos de sus fichas en src/assets/productos/ (…). Una
  importación que se cortó mientras escribía las fotos deja la marca así: vuelve a correr su importación…»). Las
  fotos no se agregan a mano.
- **El manifiesto.** Junto al archivo de la marca el importador escribe `src/data/importado/<brandId>.manifiesto.json`:
  el id de cada ficha que escribió, su página y la huella (sha256) de la ficha tal como la escribió. El sitio no lo lee; `npm run validate:catalog` (y con él
  `npm run check` y `npm run build`) compara cada archivo de una marca con su manifiesto y se detiene con el mismo mensaje
  y la misma salida.
  Al empezar, una ficha del archivo de la marca que no está en el manifiesto, o cuya huella cambió, detiene la corrida
  y la nombra: «El archivo se editó a mano: la ficha … no la escribió el importador» o «… cambió desde que el
  importador la escribió». La salida: quitar esa edición o esa ficha del archivo (o borrar el archivo de la marca y su
  manifiesto, y la corrida empieza de cero) y volver a correr la orden. Lo que está mal en una ficha importada se
  corrige en el módulo de la marca, nunca en el archivo.
  Si el manifiesto falta, no es JSON válido o no tiene su lista de fichas, sin él no se puede saber si el archivo se
  editó: el importador y el validador se detienen con una sola línea que nombra el manifiesto y dice cómo escribirlo de
  nuevo («Falta el manifiesto … del archivo …»): borrar el archivo de la marca (y el manifiesto que no sirve) y volver a
  correr el importador, que escribe los dos.

**Retirar un producto.** Se agrega a `retired` de la configuración, por su código o por su id, con su motivo, y se
vuelve a correr la orden. La ficha queda `retired` (su página dice que ya no se ofrece) aunque la descarga ya no lo
tenga, y su foto se quita.

**Quitar una foto que su fabricante pide quitar.** Se agrega el producto a `withoutPhoto` de la configuración de la
marca, por su código o por su dirección, con su motivo, y se vuelve a correr la orden: la ficha se escribe sin `image`,
la página muestra el pictograma de su categoría y la foto sale de `src/assets/productos/` en esa misma corrida. Quita la
foto, nunca el producto: una ficha cuya página solo publica su foto se escribe igual, sin foto (lo que la página
publica se mira antes de quitarla), y una ficha conservada de antes también pierde su foto. Una entrada que no
encuentra ningún producto (un código mal escrito) se dice en la consola y en el informe. Nunca
se borra a mano del archivo importado ni de la carpeta de fotos (la siguiente corrida se detendría o la volvería a
escribir). Si la foto que hay que quitar es la de relleno que el fabricante pone a muchos productos, va en
`placeholderPhotos`: la deja fuera de cada ficha que se escribe esta vez y de la ficha de antes que se conserva porque
su página volvió sin datos. Una ficha conservada por otro motivo guarda la foto que tenía hasta que su página vuelva con
datos; para quitársela antes, va también en `withoutPhoto`. La foto de una ficha escrita a mano se quita en `catalog.json` ([`licencias-de-terceros.md`](licencias-de-terceros.md#fotografías-de-producto)).

## Lo que el importador nunca hace

- Escribir una palabra que no está en la página bajada, cambiar una mayúscula, agregar un punto, traducir o corregir
  la ortografía.
- Cortar un nombre, una frase o una etiqueta; pegar una frase posterior después de una que se dejó fuera.
- Sacar una norma de un texto corrido, adivinar una unidad de venta o una categoría.
- Cambiar o borrar una ficha escrita a mano, o su foto, o las fichas y fotos de otra marca.
- Escribir algo cuando la revisión de lo bajado, la prueba de origen o el validador lo detienen.
- Leer la red: trabaja solo con la carpeta bajada.
