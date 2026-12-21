// Lo que el importador dice: el resumen que imprime la orden, lo que imprime cuando se detiene y el informe de cada
// marca (src/data/importado/<brandId>.informe.md), en español sencillo para quien mantiene el catálogo. Es puro y
// determinista como los datos: sin la fecha de hoy ni la carpeta de quien lo corre.
import { normalizeText } from '../../src/lib/text.mjs';
import { textOf } from './entrada.mjs';
import { formatCount } from '../../src/lib/pagination.mjs';

const plural = (value, one, many) => `${formatCount(value)} ${value === 1 ? one : many}`;
/** Ordena por un texto, sin acentos ni mayúsculas y, entre iguales, tal cual. */
const byText = key => (a, b) => {
  const [x, y] = [normalizeText(key(a)), normalizeText(key(b))];
  if (x !== y) return x < y ? -1 : 1;
  return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0;
};
/** Un texto en una línea de Markdown: sin saltos de línea y con los signos que Markdown lee como formato escapados. */
const md = text => String(text ?? '').replace(/\s+/g, ' ').replace(/([\\`*_[\]<>|#])/g, '\\$1');

/** Los bloques que se cuentan en cada ficha, con su nombre en el informe. */
export const BLOCKS = Object.freeze([
  ['description', 'descripción'], ['characteristics', 'características'], ['specifications', 'especificaciones'], ['standards', 'normas'],
  ['variants', 'variantes'], ['documents', 'documentos'], ['image', 'foto'], ['saleUnit', 'unidad de venta'],
]);
/** Los bloques de texto del fabricante: una ficha sin ninguno tiene solo nombre, código y categoría. */
const TEXT_BLOCKS = ['description', 'characteristics', 'specifications', 'standards'];

/** Cuántas fichas tienen cada bloque, y cuántas no tienen ningún texto del fabricante. */
export function countBlocks(records) {
  const blocks = Object.fromEntries(BLOCKS.map(([key]) => [key, records.filter(record => record[key] !== undefined).length]));
  return { ...blocks, withoutText: records.filter(record => TEXT_BLOCKS.every(key => record[key] === undefined)).length };
}

/**
 * Los productos distintos que comparten los mismos bytes de foto o la misma dirección de un documento (la página de
 * cada producto no cuenta: es suya). El fabricante a veces publica la misma foto o la misma ficha técnica para dos
 * productos; el informe los junta para que alguien revise que sean dos productos y no uno repetido.
 * @param {{ id: string, documents?: { url: string }[], source?: { url?: string } }[]} records
 * @param {Map<string, string>} photoHashes id de la ficha → huella de los bytes de su foto
 * @returns {{ photos: string[][], documents: { url: string, ids: string[] }[] }}
 */
export function sharedGroups(records, photoHashes) {
  const groups = pairs => {
    const by = new Map();
    for (const [key, id] of pairs) by.set(key, [...new Set([...(by.get(key) ?? []), id])]);
    return [...by].filter(([, ids]) => ids.length > 1).map(([key, ids]) => [key, [...ids].sort()]);
  };
  const photos = groups(records.filter(record => photoHashes.has(record.id)).map(record => [photoHashes.get(record.id), record.id]))
    .map(([, ids]) => ids).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const documents = groups(records.flatMap(record => (record.documents ?? [])
    .filter(document => document.url !== record.source?.url).map(document => [document.url, record.id])))
    .map(([url, ids]) => ({ url, ids })).sort((a, b) => (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));
  return { photos, documents };
}

/**
 * Un hallazgo de la revisión de lo bajado, en una línea: qué es, cuántos, los ejemplos (o todos, si la revisión los
 * lista enteros) y, si detiene, qué significa.
 */
export function renderFinding(finding) {
  const examples = finding.examples.length ? ` ${finding.all ? 'Son' : 'Ejemplos'}: ${finding.examples.join('; ')}.` : '';
  return `${finding.title}: ${formatCount(finding.count)} de ${formatCount(finding.total)}.${examples}${finding.meaning ? ` ${finding.meaning}` : ''}`;
}

/** Lo que imprime la orden cuando se detiene. */
export function renderStops(brand, stops) {
  return [`La importación de ${brand.name} se detiene y no escribe nada:`, ...stops.map(stop => `- ${stop}`)];
}

/** Cómo se nombra una entrada de `withoutPhoto`: su código o su página. */
const takedownName = entry => String(entry?.model ?? entry?.url ?? '');
/** Lo que se dice de una entrada de `withoutPhoto` o de `placeholderPhotos` que no encuentra nada. */
const UNUSED_TAKEDOWN = 'no nombra ninguna página leída ni ninguna ficha de antes, y no quitó ninguna foto';
const UNUSED_FILL = 'no es la foto principal de ninguna página de lo bajado';
/** Lo que se dice de una entrada de `mainPhotos` que no encuentra nada. */
const UNUSED_CHOSEN = 'no nombra ninguna página leída ni ninguna ficha de antes, y no dio ninguna foto';

/**
 * Lo que dice el informe antes de las conservadas de antes: ninguna descarga borra una ficha publicada, y qué foto
 * conserva cada una. La foto de relleno se quita solo de la que vuelve porque su página no trajo datos.
 */
export const KEPT_INTRO = 'Una descarga que no trae un producto, lo trae sin datos (también con otro código en su misma página) o lo trae en una versión que el validador del catálogo rechaza nunca borra su ficha: queda la de antes, como estaba y con su foto, salvo que la configuración la retire o le quite la foto (withoutPhoto). Solo la que se conserva porque su página volvió sin datos queda además sin foto cuando la que su página publica esta vez es de relleno (placeholderPhotos); la que se conserva por otro motivo guarda su foto hasta que su página vuelva con datos o withoutPhoto se la quite.';

/** Lo que se dice de las páginas que quedan fuera por una decisión de quien dirige el proyecto. */
const DECIDED = 'fuera por decisión de quien dirige el proyecto';
/** Su cuenta en el resumen, solo si hay alguna: el resumen de una marca sin ninguna no cambia. */
const decidedCount = report => ((report.outByDecision ?? []).length ? ` · ${DECIDED}: ${formatCount(report.outByDecision.length)}` : '');

/** El resumen que imprime la orden cuando termina. */
export function renderSummary(report, { simulate, photos }) {
  const kept = report.kept.length + report.failedPages.filter(page => page.kept).length;
  const retired = report.retired.length;
  const lines = [
    `${report.brandName} (${report.brandId}): ${plural(report.pagesRead, 'página leída', 'páginas leídas')}.`,
    `Fichas escritas: ${formatCount(report.written)} (con foto: ${formatCount(photos)}; conservadas de antes: ${formatCount(kept)}; reemplazadas: ${formatCount((report.replaced ?? []).length)}; retiradas: ${formatCount(retired)}).`,
    `Omitidas: ${formatCount(report.omitted.length)} · fuera de las diez categorías del sitio: ${formatCount(report.out.length)}${decidedCount(report)} · retenidas: ${formatCount(report.held.length)} · avisos de la revisión: ${formatCount(report.notices.length)}.`,
  ];
  // Una entrada de la configuración que no encuentra nada se dice también aquí: una foto que había que quitar no puede
  // quedarse callada.
  const settingsFile = `scripts/importar/marcas/${report.brandId}.mjs`;
  for (const entry of report.unusedWithoutPhoto ?? []) lines.push(`Aviso: withoutPhoto ${takedownName(entry)} ${UNUSED_TAKEDOWN}; revisa el ajuste en ${settingsFile}.`);
  for (const value of report.unusedPlaceholderPhotos ?? []) lines.push(`Aviso: placeholderPhotos ${value} ${UNUSED_FILL}; revisa el ajuste en ${settingsFile}.`);
  for (const entry of report.unusedMainPhotos ?? []) lines.push(`Aviso: mainPhotos ${takedownName(entry)} ${UNUSED_CHOSEN}; revisa el ajuste en ${settingsFile}.`);
  // Una simulación no escribe el informe ni nada que revisar: dice cómo escribirlos.
  if (simulate) {
    if (report.held.length) lines.push('Cada retenida necesita una decisión: la corrida sin --simular escribe el informe, que dice cuál y por qué.');
    lines.push('Simulación: no se escribió nada. Para escribirlo, corre la orden sin --simular.');
    return lines;
  }
  if (report.held.length) lines.push('Cada retenida necesita una decisión: el informe dice cuál y por qué.');
  lines.push(`Escrito: src/data/importado/${report.brandId}.json, su manifiesto src/data/importado/${report.brandId}.manifiesto.json, su informe src/data/importado/${report.brandId}.informe.md y las fotos en src/assets/productos/.`);
  lines.push('Para revisar el resultado: npm run check');
  return lines;
}

/** Una lista de productos del informe: título, motivo y página. */
const productLines = list => (list.length
  ? [...list].sort(byText(entry => `${entry.title} ${entry.url}`)).map(entry => `- ${md(entry.title)} — ${md(entry.reason)} (${md(entry.url)})`)
  : ['Ninguno.']);

/**
 * El informe de una marca.
 * @param {ReturnType<import('./transformar.mjs').emptyReport>} report
 * @param {Record<string, any>[]} rows las filas bajadas (para las fechas de la descarga)
 */
export function renderReport(report, rows) {
  const dates = [...new Set(rows.map(row => textOf(row?.fetchedAt).slice(0, 10)).filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)))].sort();
  const blocks = report.blocks ?? countBlocks([]);
  const lines = [
    `# Importación de ${md(report.brandName)} (${report.brandId})`, '',
    'Lo escribe el importador (scripts/importar-catalogo.mjs) junto con el archivo de la marca. No se edita a mano: lo que esté mal se corrige en el módulo de la marca (scripts/importar/marcas/) y se vuelve a correr la orden. Cómo leerlo: docs/importar-un-catalogo.md.', '',
    dates.length ? `Páginas bajadas ${dates.length === 1 ? `el ${dates[0]}` : `entre el ${dates[0]} y el ${dates.at(-1)}`}.` : 'Las filas no dicen cuándo se bajaron.', '',
    '## Cuentas', '',
    `- Páginas leídas: ${formatCount(report.pagesRead)} (no respondieron 200: ${formatCount(report.failedPages.length)}; de otra marca del mismo sitio: ${formatCount(report.otherBrand.length)})`,
    `- Fichas escritas: ${formatCount(report.written)} (conservadas de antes: ${formatCount(report.kept.length + report.failedPages.filter(page => page.kept).length)}; reemplazadas: ${formatCount((report.replaced ?? []).length)}; retiradas: ${formatCount(report.retired.length)})`,
    `- Omitidas: ${formatCount(report.omitted.length)}`,
    `- Fuera de las diez categorías del sitio: ${formatCount(report.out.length)}`,
    ...((report.outByDecision ?? []).length ? [`- Fuera por decisión de quien dirige el proyecto: ${formatCount(report.outByDecision.length)}`] : []),
    `- Retenidas: ${formatCount(report.held.length)}`,
    `- Fichas con cada bloque: ${BLOCKS.map(([key, name]) => `${name} ${formatCount(blocks[key])}`).join(' · ')}`,
    `- Sin ningún texto del fabricante (ni descripción, ni características, ni especificaciones, ni normas): ${formatCount(blocks.withoutText)}`, '',
    '## Avisos de la revisión de lo bajado', '',
  ];
  if (!report.notices.length) lines.push('Ninguno.');
  for (const notice of report.notices) {
    lines.push(`- ${md(renderFinding(notice))}`);
    if (notice.acknowledged) lines.push(`  - Reconocido en la configuración de la marca: ${md(notice.acknowledged)}`);
  }
  lines.push('', '## Retenidas (cada una necesita una decisión)', '',
    'Corrige el módulo de la marca y vuelve a correr la orden, o acepta que el producto no entra. Una ficha retenida nunca se escribe a mano en el archivo importado.', '',
    ...productLines(report.held));
  lines.push('', '## Omitidas', '', ...productLines(report.omitted));

  lines.push('', '## Fuera de las diez categorías del sitio', '');
  const outBy = new Map();
  for (const entry of report.out) for (const name of entry.categories) outBy.set(name, [...(outBy.get(name) ?? []), entry]);
  if (!outBy.size) lines.push('Ninguno.');
  for (const [name, entries] of [...outBy].sort(byText(([key]) => key))) {
    lines.push(`- ${md(name)}: ${formatCount(entries.length)}`);
    for (const entry of [...entries].sort(byText(item => item.title))) lines.push(`  - ${md(entry.title)} (${md(entry.url)})`);
  }

  // Las páginas que el lector de la marca deja fuera por una decisión de quien dirige el proyecto, por motivo, como las
  // de fuera de las diez categorías; la sección se escribe solo si hay alguna.
  const decided = report.outByDecision ?? [];
  if (decided.length) {
    lines.push('', '## Fuera por decisión de quien dirige el proyecto', '');
    const byReason = new Map();
    for (const entry of decided) byReason.set(entry.reason, [...(byReason.get(entry.reason) ?? []), entry]);
    for (const [reason, entries] of [...byReason].sort(byText(([key]) => key))) {
      lines.push(`- ${md(reason)}: ${formatCount(entries.length)}`);
      for (const entry of [...entries].sort(byText(item => `${item.title} ${item.url}`))) lines.push(`  - ${md(entry.title)} (${md(entry.url)})`);
    }
  }

  if (report.kept.length) {
    lines.push('', '## Conservadas de antes', '', KEPT_INTRO, '');
    for (const entry of [...report.kept].sort(byText(item => item.id))) lines.push(`- ${md(entry.name)} (${entry.id}, ${md(entry.url)}) — ${md(entry.reason)}`);
  }
  if (report.replaced?.length) {
    lines.push('', '## Reemplazadas (su página dio esta vez otra ficha)', '', 'Una página da un solo producto: la ficha de antes se quita y queda la de esta vez.', '');
    for (const entry of [...report.replaced].sort(byText(item => item.id))) lines.push(`- ${entry.id} → ${entry.by} (${md(entry.url)})`);
  }
  if (report.retired.length || report.retiredWithoutRecord.length) {
    lines.push('', '## Retiradas', '');
    for (const id of report.retired) lines.push(`- ${id}`);
    for (const entry of report.retiredWithoutRecord) lines.push(`- ${md(entry.model ?? entry.id)}: la configuración lo retira y no hay ficha con ese código`);
  }
  if (report.failedPages.length) {
    lines.push('', '## Páginas que no respondieron 200', '');
    for (const entry of [...report.failedPages].sort(byText(item => item.url))) lines.push(`- ${md(entry.title)} — respondió ${md(entry.status)} (${md(entry.url)})${entry.kept ? `; se conserva su ficha de antes, ${entry.kept}` : ''}`);
  }

  lines.push('', '## Lo que se dejó fuera, por campo y regla', '');
  const dropped = [...report.dropped.values()].sort((a, b) => (a.field !== b.field ? (a.field < b.field ? -1 : 1) : b.count - a.count || (a.rule < b.rule ? -1 : 1)));
  const tally = report.tally ?? new Map();
  const included = report.included ?? new Map();
  const unread = report.unread ?? new Map();
  if (!dropped.length && !tally.size && !unread.size) lines.push('Nada.');
  // Cada campo empieza con sus cuentas: lo leído es lo escrito más lo dejado fuera, porque un texto se cuenta una sola
  // vez, bajo la primera regla que rompe. Si no suman, el informe lo dice en lugar de esconderlo. Las cuentas dicen lo
  // que incluyen (la página del producto entre los documentos, las filas de normas entre las normas) y las líneas
  // bajadas que no se leen.
  const fields = [...new Set([...tally.keys(), ...unread.keys(), ...dropped.map(entry => entry.field)])].sort();
  for (const field of fields) {
    const entries = dropped.filter(entry => entry.field === field);
    const counted = tally.get(field);
    const skipped = unread.get(field);
    if (skipped) lines.push(`- ${md(field)}: ${plural(skipped.count, 'bajada que no se lee', 'bajadas que no se leen')} (${md(skipped.why)})`);
    if (counted) {
      const out = entries.reduce((sum, entry) => sum + entry.count, 0);
      const parts = [plural(counted.read, 'leída', 'leídas'), plural(counted.written, 'escrita', 'escritas'), plural(out, 'dejada fuera', 'dejadas fuera')];
      const inside = included.get(field);
      const includes = inside ? `; de las leídas, ${formatCount(inside.count)} ${md(inside.count === 1 ? inside.what[0] : inside.what[1])}` : '';
      lines.push(counted.read === counted.written + out
        ? `- ${md(field)}: ${parts[0]} = ${parts[1]} + ${parts[2]}${includes}`
        : `- ${md(field)}: ${parts[0]}, ${parts[1]} y ${parts[2]}: no suman; es un defecto del importador`);
    }
    for (const entry of entries) {
      lines.push(`- ${md(entry.field)} · ${md(entry.rule)}: ${formatCount(entry.count)}`);
      for (const example of entry.examples) lines.push(`  - ${md(example)}`);
    }
  }

  // Lo que la regla de «100 %» deja fuera, producto por producto: un material que falta en la lista del escáner se ve aquí.
  lines.push('', '## Productos que pierden un texto con «100 %», por código', '');
  const composition = report.composition ?? [];
  if (!composition.length) lines.push('Ninguno.');
  else lines.push('El sitio publica «100 %» solo como la composición, junto a un material de la lista cerrada del escáner (R-RULE-06); estos textos se dejan fuera enteros. Si falta un material en esa lista, se agrega en scripts/scan-dist.mjs; el texto nunca se reescribe.', '');
  for (const entry of [...composition].sort(byText(item => `${item.code ?? ''} ${item.url} ${item.field} ${item.text}`))) {
    lines.push(`- ${md(entry.code ?? 'sin código')} — ${md(entry.title)}, ${md(entry.field)}: «${md(entry.text)}» (${md(entry.url)})`);
  }

  // Una entrada de brokenTexts que no deja fuera nada esta vez: la página cambió.
  lines.push('', '## Textos rotos de la configuración que ya no están en lo bajado', '');
  const unused = report.unusedBrokenTexts ?? [];
  if (!unused.length) lines.push('Ninguno.');
  for (const entry of unused) lines.push(`- brokenTexts ${md(entry.sha256)} (${md(entry.products.join(', '))}): ya no está en la página: revisar el ajuste`);

  // Una entrada de englishTexts que no dejó fuera nada esta vez: la página cambió, o el producto no se escribió.
  lines.push('', '## Textos en inglés de la configuración que no dejaron fuera nada', '');
  const unusedEnglish = report.unusedEnglishTexts ?? [];
  if (!unusedEnglish.length) lines.push('Ninguno.');
  for (const entry of unusedEnglish) lines.push(`- englishTexts ${md(entry.sha256)} (${md(entry.products.length ? entry.products.join(', ') : 'todos los productos')}): no dejó fuera ningún texto: revisar el ajuste`);

  // Una entrada de withoutPhoto, mainPhotos o placeholderPhotos que no encuentra nada: mal escrita, o la página cambió.
  lines.push('', '## Fotos de la configuración que no encuentran ningún producto', '');
  const unusedTakedowns = report.unusedWithoutPhoto ?? [];
  const unusedFills = report.unusedPlaceholderPhotos ?? [];
  const unusedChosen = report.unusedMainPhotos ?? [];
  if (!unusedTakedowns.length && !unusedFills.length && !unusedChosen.length) lines.push('Ninguna.');
  for (const entry of unusedChosen) lines.push(`- mainPhotos ${md(takedownName(entry))}: ${UNUSED_CHOSEN}: revisar el ajuste`);
  for (const entry of unusedTakedowns) lines.push(`- withoutPhoto ${md(takedownName(entry))}: ${UNUSED_TAKEDOWN}: revisar el ajuste`);
  for (const value of unusedFills) lines.push(`- placeholderPhotos ${md(value)}: ${UNUSED_FILL}: revisar el ajuste`);

  lines.push('', '## Productos distintos con la misma foto o el mismo documento', '');
  const shared = report.shared ?? { photos: [], documents: [] };
  if (!shared.photos.length && !shared.documents.length) lines.push('Ninguno.');
  else lines.push('Como los publica el fabricante; revisa que sean productos distintos.', '');
  for (const ids of shared.photos) lines.push(`- La misma foto: ${ids.join(', ')}`);
  for (const entry of shared.documents) lines.push(`- El mismo documento (${md(entry.url)}): ${entry.ids.join(', ')}`);

  lines.push('', '## Caracteres rotos reparados', '');
  if (!report.repairs.length) lines.push('Ninguno.');
  for (const repair of [...report.repairs].sort(byText(item => `${item.url} ${item.field} ${item.before}`))) {
    lines.push(`- ${md(repair.title)}, ${md(repair.field)}: «${md(repair.before)}» → «${md(repair.after)}»`);
  }

  lines.push('', '## Categorías del fabricante y lo que hace la tabla de la marca', '');
  if (!report.categories.size) lines.push('Ninguna.');
  for (const [name, entry] of [...report.categories].sort(byText(([key]) => key))) lines.push(`- ${md(name)} → ${md(entry.action)}: ${formatCount(entry.count)}`);
  lines.push('', '## Categorías del fabricante que la tabla no tiene', '');
  if (!report.unlistedCategories.size) lines.push('Ninguna.');
  for (const [name, value] of [...report.unlistedCategories].sort(byText(([key]) => key))) lines.push(`- ${md(name)}: ${formatCount(value)}`);
  return `${lines.join('\n')}\n`;
}
