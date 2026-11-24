import test from 'node:test';
import assert from 'node:assert/strict';
import { countBlocks, renderReport, renderSummary } from '../scripts/importar/informe.mjs';
import { dropText } from '../scripts/importar/contenido.mjs';
import { emptyReport } from '../scripts/importar/transformar.mjs';

// El informe de una marca y el resumen de la orden (scripts/importar/informe.mjs), con un informe sintético.
const URL = 'https://www.goldeneagle.com.mx/producto-sintetico/?p=';

function sample() {
  const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
  Object.assign(report, { pagesRead: 6, written: 3 });
  report.held.push({ title: 'Guante sintético B', url: `${URL}2`, reason: 'el fabricante no publica un código para este producto' });
  report.held.push({ title: 'Guante sintético A', url: `${URL}1`, reason: 'sin categoría del sitio (la página no tiene categorías)' });
  report.omitted.push({ title: 'Guante sintético C', url: `${URL}3`, reason: 'ya está escrito a mano (golden-eagle-sin-3): el mismo código' });
  report.out.push({ title: 'Detector sintético', url: `${URL}4`, categories: ['Detectores'] });
  report.notices.push({ check: 'misma-foto', title: 'La misma foto principal en dos productos o más', count: 2, total: 6, examples: ['Guante sintético A · Guante sintético B'], acknowledged: 'Revisado: es la foto de la familia.' });
  dropText(report, 'característica', 'más de 160 caracteres', 'Línea sintética larga');
  report.repairs.push({ field: 'nombre', title: 'Guante sintético japonés', url: `${URL}5`, before: 'Guante sintÃ©tico japonÃ©s', after: 'Guante sintético japonés' });
  report.categories.set('Guantes sintéticos', { action: 'manos', count: 4 });
  report.unlistedCategories.set('Nueva sintética', 1);
  report.blocks = countBlocks([{ description: 'x', image: {} }, { characteristics: ['y'] }, {}]);
  return report;
}

test('el informe lleva sus partes en el orden que se lee', () => {
  const text = renderReport(sample(), [{ fetchedAt: '2026-11-20T10:00:00Z' }, { fetchedAt: '2026-11-21T10:00:00Z' }]);
  const headings = text.split('\n').filter(line => line.startsWith('#'));
  assert.deepEqual(headings, [
    '# Importación de Golden Eagle (golden-eagle)',
    '## Cuentas',
    '## Avisos de la revisión de lo bajado',
    '## Retenidas (cada una necesita una decisión)',
    '## Omitidas',
    '## Fuera de las diez categorías del sitio',
    '## Lo que se dejó fuera, por campo y regla',
    '## Caracteres rotos reparados',
    '## Categorías del fabricante y lo que hace la tabla de la marca',
    '## Categorías del fabricante que la tabla no tiene',
  ]);
  assert.match(text, /Páginas bajadas entre el 2026-11-20 y el 2026-11-21\./);
  assert.match(text, /- Fichas con cada bloque: descripción 1 · características 1 · especificaciones 0 · normas 0 · variantes 0 · documentos 0 · foto 1 · unidad de venta 0\n- Sin ningún texto del fabricante \(ni descripción, ni características, ni especificaciones, ni normas\): 1\n/);
  // Las retenidas, por título.
  assert.match(text, /- Guante sintético A — sin categoría del sitio .*\n- Guante sintético B — el fabricante no publica/);
  assert.match(text, /  - Reconocido en la configuración de la marca: Revisado: es la foto de la familia\./);
  assert.match(text, /- Detectores: 1\n  - Detector sintético \(/);
  assert.match(text, /- característica · más de 160 caracteres: 1\n  - Línea sintética larga\n/);
  assert.match(text, /«Guante sintÃ©tico japonÃ©s» → «Guante sintético japonés»/);
  assert.match(text, /- Guantes sintéticos → manos: 4\n/);
  assert.match(text, /- Nueva sintética: 1\n$/);
  // El mismo informe da el mismo texto.
  assert.equal(renderReport(sample(), []), renderReport(sample(), []));
});

test('el resumen dice lo escrito, lo que necesita una decisión y cómo revisar', () => {
  const report = sample();
  assert.deepEqual(renderSummary(report, { simulate: false, photos: 1 }), [
    'Golden Eagle (golden-eagle): 6 páginas leídas.',
    'Fichas escritas: 3 (con foto: 1; conservadas de antes: 0; retiradas: 0).',
    'Omitidas: 1 · fuera de las diez categorías del sitio: 1 · retenidas: 2 · avisos de la revisión: 1.',
    'Cada retenida necesita una decisión: el informe dice cuál y por qué.',
    'Escrito: src/data/importado/golden-eagle.json, su informe src/data/importado/golden-eagle.informe.md y las fotos en src/assets/productos/.',
    'Para revisar el resultado: npm run check',
  ]);
  assert.equal(renderSummary(report, { simulate: true, photos: 1 })[4], 'Simulación: no se escribió nada. Para escribirlo, corre la orden sin --simular.');
});
