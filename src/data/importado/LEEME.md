# Fichas importadas

Los archivos de esta carpeta (`<brandId>.json`, uno por marca) los escribe el importador a partir de los datos que se descargan del sitio de cada fabricante. Llevan el texto que publica el fabricante, o nada.

- Nunca se editan a mano: ni una persona ni un programa reescriben, completan, traducen o corrigen una ficha importada.
- Una ficha mal escrita se corrige en el importador o en la configuración de su marca, y el archivo se genera otra vez.
- Cada archivo es `{ "schemaVersion": 1, "brandId": "<brandId>", "products": [ … ] }`, y su nombre es su `brandId`.

Cómo se cargan, qué puede faltar en una ficha importada y qué revisa el validador: [`docs/catalogo-y-actualizaciones.md`](../../../docs/catalogo-y-actualizaciones.md).
