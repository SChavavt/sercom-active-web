// El importador de catálogos: convierte lo que se bajó del sitio de un fabricante en las fichas de su marca
// (src/data/importado/<brandId>.json), sus fotos (src/assets/productos/) y su informe
// (src/data/importado/<brandId>.informe.md). Cómo se usa y qué hace: docs/importar-un-catalogo.md.
//
//   node scripts/importar-catalogo.mjs <brandId> <carpeta> [--simular] [--aceptar-baja]
//
// --simular hace todo y no escribe nada; --aceptar-baja deja escribir una importación que da muchas menos fichas que las
// que hay (una baja de verdad del fabricante). Termina con código 1 cuando se detiene.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { importBrand } from './importar/orden.mjs';

const USAGE = 'Uso: node scripts/importar-catalogo.mjs <brandId> <carpeta> [--simular] [--aceptar-baja]';
const OPTIONS = ['--simular', '--aceptar-baja'];

const args = process.argv.slice(2);
const options = args.filter(arg => arg.startsWith('--'));
const [brandId, folder, ...rest] = args.filter(arg => !arg.startsWith('--'));
const unknown = options.filter(option => !OPTIONS.includes(option));
if (!brandId || !folder || rest.length || unknown.length) {
  if (unknown.length) console.error(`Opción desconocida: ${unknown.join(', ')}.`);
  console.error(USAGE);
  process.exit(1);
}

const root = fileURLToPath(new URL('..', import.meta.url));
try {
  const result = await importBrand({ root, brandId, folder: resolve(folder), simulate: options.includes('--simular'), acceptDrop: options.includes('--aceptar-baja') });
  (result.ok ? console.log : console.error)(result.lines.join('\n'));
  process.exit(result.ok ? 0 : 1);
} catch (error) {
  console.error(`La importación de ${brandId} falló y los archivos quedaron como estaban: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
