// La revisión de lo bajado de una marca, antes de transformar nada. Cuenta lo que no cuadra: cada revisión nace de un
// defecto que ya salió una vez en datos reales y que una mirada a diez productos no vio (las variantes de otro producto
// en 41 de 97 productos de una marca; 38 de 162 tablas de especificaciones corridas, nombre con nombre y valor con
// valor, en otra). Las dos se encontraron contando.
//
// Cada hallazgo detiene la importación o es un aviso para el informe. Detienen:
//   - el mismo juego de códigos de variante en dos productos o más (el lector tomó el bloque de otro producto);
//   - más del 2 % de los productos con códigos de variante cuyo juego entero es de otro producto: ninguno empieza con un
//     código propio y todos empiezan con un código de un mismo producto distinto (los juegos rotaron entre productos);
//   - más del 2 % de las tablas de especificaciones que no cuadran (la tabla corrida): una fila sin nombre (salvo la
//     tabla vacía: una sola fila sin nombre con «N/A»); un valor que es el nombre de una fila de la marca, aunque otros
//     productos publiquen el mismo par; un nombre que lleva dos filas o más; o una fila de normas de la configuración
//     cuyo valor no lleva una cifra;
//   - más del 5 % de las páginas que no respondieron 200;
//   - dos productos con el mismo código principal, comparado como el catálogo compara modelos.
// Lo demás es un aviso, con hasta cinco ejemplos. Un producto que la configuración retiene (`hold`, por su código o
// por su página) no se revisa: no es un hallazgo ni cuenta entre las filas de ninguna revisión, porque no se importa
// (sus datos bajados están mal, y por eso se retiene). Pero retenerlo cubre solo esa fila: sus códigos siguen contando
// para revisar a los demás, así que otro producto que lleva su juego de variantes, el juego de sus variantes o su código
// principal sigue siendo un hallazgo. La configuración de una marca puede reconocer un hallazgo que alguien
// revisó y está bien (`acknowledged`: la revisión, los productos que cubre o cuántas filas como máximo, y el motivo):
// pasa a aviso y el informe dice el motivo. Un hallazgo más grande que su reconocimiento no está reconocido. No hay una
// opción que se salte la revisión.
//
// Es pura: recibe las filas y la configuración de la marca y devuelve los hallazgos.
import { answered, fixAddress, listOf, mainImage, pageAddress, rowName, textOf } from './entrada.mjs';
import { BROKEN_PAIR, cleanLines, isEnglish, isPlaceholderText, modelKey, PLACEHOLDER_TITLES } from './texto.mjs';
import { formatCount } from '../../src/lib/pagination.mjs';

/** Lo que significa un hallazgo que detiene la importación. */
export const STOP_MEANING = 'Los datos bajados de esta marca parecen estar mal leídos; hay que corregir la descarga, no el importador.';
/** Proporción de tablas que no cuadran por encima de la cual se detiene. */
export const MAX_SHIFTED_TABLES = 0.02;
/** Proporción de páginas que no respondieron 200 por encima de la cual se detiene. */
export const MAX_FAILED_PAGES = 0.05;
/** Proporción de los productos con códigos de variante que llevan el juego de otro producto por encima de la cual se detiene. */
export const MAX_ROTATED_SETS = 0.02;
/** Lo menos que mide (en letras y cifras) el código de otro producto para leer que un juego de variantes es suyo. */
const MIN_OWNER_CODE = 4;
/** Un nombre de fila que lleva dos filas o más («Material: Lona Ancho: 40 mm»): el valor de otra fila leído como nombre. */
const SEVERAL_ROWS = /[\p{L}\p{N})]:\s.*[\p{L}\p{N})]:\s/u;
/** Ejemplos que lleva cada hallazgo. */
export const EXAMPLES = 5;

/** Las revisiones, por su identificador: el que usa `acknowledged` en la configuración de una marca. */
export const AUDIT_CHECKS = Object.freeze({
  'paginas-sin-200': 'Páginas que no respondieron 200',
  'juegos-de-variantes': 'El mismo juego de códigos de variante en dos productos o más',
  'variantes-de-otro-producto': 'Productos cuyo juego entero de códigos de variante es de otro producto',
  'tablas-que-no-cuadran': 'Tablas de especificaciones que no cuadran (una fila sin nombre, un valor que es el nombre de una fila, un nombre que lleva varias filas o una fila de normas sin norma)',
  'codigo-principal-repetido': 'El mismo código principal en dos productos',
  'etiquetas-como-identificador': 'Etiquetas de variante con forma de identificador interno',
  'variantes-sin-parecido': 'Productos con variantes cuyos códigos no se parecen al del producto',
  'misma-foto': 'La misma foto principal en dos productos o más',
  'mismo-documento': 'El mismo documento en tres productos o más',
  'texto-en-ingles': 'Productos con texto en inglés',
  'caracteres-rotos': 'Textos con caracteres rotos',
  'titulo-de-relleno': 'Títulos de relleno',
  'texto-de-relleno': 'Textos de relleno',
  'sin-codigo': 'Productos sin ningún código',
  'control-de-formulario': 'Valores que son el texto de un control del formulario',
  'resumen-cortado': 'Resúmenes cortados con «…»',
  'codigo-distinto-del-titulo': 'Productos cuyo código publicado es distinto del título',
});

/** El texto de un control del formulario de la tienda, no un valor. */
const FORM_CONTROL = /^\s*(?:elige una opci[oó]n|selecciona(?: una opci[oó]n)?|seleccione(?: una opci[oó]n)?|choose an option|select an option)\b/i;
/** ¿Un valor es el texto de un control del formulario («Elige una opción…»)? */
export const isFormControl = value => FORM_CONTROL.test(textOf(value));
/** Un código, para compararlo con otros: solo letras y cifras, en mayúsculas (como la revisión de la descarga). */
const codeShape = value => textOf(value).toUpperCase().replace(/[^A-Z0-9]/g, '');
/** Una etiqueta con forma de identificador interno: minúsculas, cifras y guiones, que no es solo un número. */
const INTERNAL_LABEL = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * El código principal de una fila según la configuración de su marca: el primero de `codes` con una etiqueta de
 * `modelLabels`, o el título si `titleIsModel`; sin `modelLabels` ni `titleIsModel`, el primer código que tenga. Una
 * marca sin códigos (`noModel`) no tiene. No usa `modelByUrl`: un código que la configuración pone por dirección es
 * justamente lo que esta revisión hace ver.
 */
export function mainCode(row, settings = {}) {
  if (settings.noModel) return '';
  const codes = listOf(row.codes).filter(code => cleanLines(code?.value));
  for (const label of settings.modelLabels ?? []) {
    const found = codes.find(code => code.label === label);
    if (found) return cleanLines(found.value);
  }
  if (settings.titleIsModel) return cleanLines(row.title);
  if (!settings.modelLabels) return codes.length ? cleanLines(codes[0].value) : '';
  return '';
}

/** Los textos de una fila que se revisan por idioma y por caracteres rotos, con su campo. */
function* rowTexts(row) {
  yield ['title', row.title];
  yield ['summary', row.summary];
  for (const [i, value] of listOf(row.description).entries()) yield [`description[${i}]`, value];
  for (const [i, value] of listOf(row.features).entries()) yield [`features[${i}]`, value];
  for (const [i, spec] of listOf(row.specs).entries()) {
    yield [`specs[${i}].name`, spec?.name];
    yield [`specs[${i}].value`, spec?.value];
  }
  for (const [i, variant] of listOf(row.variants).entries()) yield [`variants[${i}].label`, variant?.label];
}

/**
 * ¿La configuración retiene esta fila (`hold`)? Por su página, o por su código: el que la configuración da a su página
 * (`modelByUrl`) o, si no, su código principal (`mainCode`), comparados como el catálogo compara modelos.
 */
export function isHeld(row, settings = {}) {
  const entries = listOf(settings.hold);
  if (!entries.length) return false;
  const page = pageAddress(row?.url);
  const byUrl = Object.entries(settings.modelByUrl ?? {}).find(([address]) => pageAddress(address) === page)?.[1];
  const code = modelKey(byUrl ?? mainCode(row, settings));
  return entries.some(item => (item?.url !== undefined ? pageAddress(item.url) === page : code !== '' && modelKey(item?.model) === code));
}

/** Lo que identifica a una fila para reconocer un hallazgo: su dirección y su código principal (como el catálogo compara
 * modelos: sin distinguir mayúsculas, acentos ni signos). */
const rowKeys = (row, settings) => [pageAddress(row.url), modelKey(mainCode(row, settings))].filter(Boolean);
const short = (text, length = 120) => ([...text].length > length ? `${[...text].slice(0, length).join('')}…` : text);
const describe = row => `${short(rowName(row), 80)} (${fixAddress(row.url)})`;

/**
 * Revisa las filas de una marca.
 * @param {Record<string, any>[]} rows las filas de productos.jsonl
 * @param {Record<string, any>} [settings] la configuración de la marca (`modelLabels`, `titleIsModel`, `noModel`,
 *   `only`, `titleCodeLabel`, `hold`, `modelByUrl`, `acknowledged`)
 * @returns {{ stops: Finding[], notices: Finding[] }}
 *
 * @typedef {{ check: string, title: string, count: number, total: number, examples: string[], meaning?: string,
 *   acknowledged?: string, rows: Record<string, any>[][] }} Finding
 */
export function auditRows(rows, settings = {}) {
  /** @type {{ check: string, count: number, total: number, examples: string[], groups: Record<string, any>[][], stop: boolean }[]} */
  const found = [];
  // `all`: el hallazgo se lista entero, no solo unos ejemplos.
  const add = (check, groups, total, stop, example = group => group.map(describe).join(' · '), all = false) => {
    if (!groups.length) return;
    found.push({ check, count: groups.flat().length, total, examples: (all ? groups : groups.slice(0, EXAMPLES)).map(example), groups, stop, all });
  };
  // Las filas que la configuración retiene no se revisan (`isHeld`), pero sus códigos cuentan para revisar a las demás
  // (`compared`): retener un producto no esconde al que lleva sus códigos.
  const held = new Set(rows.filter(row => isHeld(row, settings)));
  const compared = rows.filter(row => answered(row) && (!settings.only || Boolean(row[settings.only])));
  const read = compared.filter(row => !held.has(row));
  const considered = rows.filter(row => !held.has(row) && (!settings.only || Boolean(row[settings.only]) || !answered(row)));
  /** Un grupo de filas con algo en común es un hallazgo si tiene dos o más y alguna no está retenida; cuenta las que no. */
  const withFree = groups => groups.filter(group => group.length > 1 && group.some(row => !held.has(row)));
  const describeIn = row => `${describe(row)}${held.has(row) ? ' (retenido)' : ''}`;

  // 1. Páginas que no respondieron.
  const failed = considered.filter(row => !answered(row));
  add('paginas-sin-200', failed.map(row => [row]), considered.length, considered.length > 0 && failed.length / considered.length > MAX_FAILED_PAGES,
    ([row]) => `${describe(row)}: respondió ${row.status ?? 'sin estado'}`);

  // 2. El mismo juego de códigos de variante.
  const sets = new Map();
  for (const row of compared) {
    const codes = listOf(row.variants).map(variant => codeShape(variant?.code)).filter(Boolean);
    if (!codes.length) continue;
    const key = [...codes].sort().join('\u0000');
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(row);
  }
  const shared = withFree([...sets.values()]);
  const codeList = row => {
    const codes = [...new Set(listOf(row.variants).map(variant => cleanLines(variant?.code)).filter(Boolean))];
    return `${codes.slice(0, 4).map(code => `«${short(code, 30)}»`).join(', ')}${codes.length > 4 ? ` y ${formatCount(codes.length - 4)} más` : ''}`;
  };
  const sharedFree = shared.map(group => group.filter(row => !held.has(row)));
  found.push(...(shared.length ? [{ check: 'juegos-de-variantes', count: sharedFree.flat().length, total: read.filter(row => listOf(row.variants).length).length,
    examples: shared.slice(0, EXAMPLES).map(group => `códigos ${codeList(group[0])} en ${group.map(describeIn).join(' · ')}`), groups: sharedFree, stop: true }] : []));

  // 2b. El juego de otro producto: ninguno de sus códigos de variante empieza con un código propio, y todos empiezan con
  // un código de UN mismo producto distinto (el lector tomó el bloque de otro producto, sin repetir el juego).
  const ownCodes = row => {
    const own = listOf(row.codes).map(code => codeShape(code?.value)).filter(Boolean);
    if (settings.titleIsModel) own.push(codeShape(row.title));
    return own.filter(Boolean);
  };
  const withVariantCodes = read.filter(row => listOf(row.variants).some(variant => codeShape(variant?.code)));
  const rotated = new Map();
  for (const row of withVariantCodes) {
    const codes = listOf(row.variants).map(variant => codeShape(variant?.code)).filter(Boolean);
    const own = ownCodes(row);
    if (!own.length || codes.some(code => own.some(mine => code.startsWith(mine) || mine.startsWith(code)))) continue;
    const owner = compared.find(other => other !== row
      && ownCodes(other).some(theirs => theirs.length >= MIN_OWNER_CODE && codes.every(code => code.startsWith(theirs))));
    if (owner) rotated.set(row, owner);
  }
  add('variantes-de-otro-producto', [...rotated.keys()].map(row => [row]), withVariantCodes.length,
    withVariantCodes.length > 0 && rotated.size / withVariantCodes.length > MAX_ROTATED_SETS,
    ([row]) => `${describe(row)}, de código «${short(mainCode(row, settings) || cleanLines(row.title), 30)}», lleva los códigos ${codeList(row)}, que son de ${describeIn(rotated.get(row))}, de código «${short(mainCode(rotated.get(row), settings) || cleanLines(rotated.get(row).title), 30)}»`);

  // 3. Tablas que no cuadran.
  const rowNameUse = new Map();
  for (const row of read) {
    for (const name of new Set(listOf(row.specs).map(spec => textOf(spec?.name).trim()).filter(Boolean))) rowNameUse.set(name, (rowNameUse.get(name) ?? 0) + 1);
  }
  const normRows = new Set(listOf(settings.normSpecs));
  // Una fila corrida (la tabla se leyó nombre con nombre y valor con valor, o corrida una fila):
  //   - sin nombre, salvo la tabla vacía: una sola fila, sin nombre, con un texto de relleno («N/A»), que no tiene con
  //     qué correrse (la página publica la tabla sin nada; la fila no se importa);
  //   - su valor es el nombre de una fila de la marca, lo use un producto o muchos, y aunque otros productos publiquen
  //     el mismo par: un lector que se equivoca siempre igual repite el par en cada tabla que corre;
  //   - su nombre lleva dos filas o más («Material: Lona Ancho: 40 mm»): es el valor de la fila de antes;
  //   - es una fila de normas de la configuración (`normSpecs`) y su valor no lleva una cifra: una norma siempre la lleva.
  const shiftedSpec = (spec, table) => {
    const name = textOf(spec?.name).trim();
    const value = textOf(spec?.value).trim();
    if (!name) return !(table.length === 1 && isPlaceholderText(value));
    return rowNameUse.has(value) || SEVERAL_ROWS.test(name) || (normRows.has(name) && !/\p{N}/u.test(value));
  };
  const shiftedRows = row => listOf(row.specs).filter((spec, _, table) => shiftedSpec(spec, table));
  const withTable = read.filter(row => listOf(row.specs).length);
  const shifted = withTable.filter(row => shiftedRows(row).length);
  add('tablas-que-no-cuadran', shifted.map(row => [row]), withTable.length, withTable.length > 0 && shifted.length / withTable.length > MAX_SHIFTED_TABLES,
    ([row]) => `${describe(row)}: ${shiftedRows(row).slice(0, 2)
      .map(spec => `«${short(textOf(spec?.name), 40)}» → «${short(textOf(spec?.value), 40)}»`).join(', ')}`);

  // 4. El mismo código principal.
  const byCode = new Map();
  for (const row of compared) {
    const code = mainCode(row, settings);
    if (!code) continue;
    const key = modelKey(code);
    if (!byCode.has(key)) byCode.set(key, []);
    byCode.get(key).push(row);
  }
  const repeated = withFree([...byCode.values()]);
  found.push(...(repeated.length ? [{ check: 'codigo-principal-repetido', count: repeated.flat().filter(row => !held.has(row)).length, total: read.length,
    examples: repeated.slice(0, EXAMPLES).map(group => `«${mainCode(group[0], settings)}»: ${group.map(describeIn).join(' · ')}`),
    groups: repeated.map(group => group.filter(row => !held.has(row))), stop: true }] : []));

  // Los avisos.
  const labelLike = read.filter(row => listOf(row.variants).some(variant => INTERNAL_LABEL.test(textOf(variant?.label)) && !/^\d+$/.test(textOf(variant?.label))));
  add('etiquetas-como-identificador', labelLike.map(row => [row]), read.length, false,
    ([row]) => `${describe(row)}: ${listOf(row.variants).map(variant => textOf(variant?.label)).filter(label => INTERNAL_LABEL.test(label) && !/^\d+$/.test(label)).slice(0, 3).map(label => `«${label}»`).join(', ')}`);

  const unlike = read.filter(row => {
    const codes = listOf(row.variants).map(variant => codeShape(variant?.code)).filter(Boolean);
    const own = listOf(row.codes).map(code => codeShape(code?.value)).filter(Boolean);
    if (settings.titleIsModel) own.push(codeShape(row.title));
    return !rotated.has(row) && codes.length && own.length && !codes.some(code => own.some(mine => code.slice(0, 4) === mine.slice(0, 4)));
  });
  add('variantes-sin-parecido', unlike.map(row => [row]), read.length, false);

  const photos = new Map();
  for (const row of read) {
    const sha = textOf(mainImage(row)?.sha256);
    if (!sha) continue;
    if (!photos.has(sha)) photos.set(sha, []);
    photos.get(sha).push(row);
  }
  add('misma-foto', [...photos.values()].filter(group => group.length > 1), read.length, false);

  const documents = new Map();
  for (const row of read) {
    for (const url of new Set(listOf(row.documents).map(document => fixAddress(document?.url)).filter(Boolean))) {
      if (!documents.has(url)) documents.set(url, []);
      documents.get(url).push(row);
    }
  }
  add('mismo-documento', [...documents].filter(([, group]) => group.length >= 3).map(([, group]) => group), read.length, false,
    group => `${formatCount(group.length)} productos: ${group.slice(0, 3).map(describe).join(' · ')}`);

  const english = read.filter(row => [...rowTexts(row)].some(([, value]) => isEnglish(value)));
  add('texto-en-ingles', english.map(row => [row]), read.length, false);

  const broken = read.filter(row => [...rowTexts(row)].some(([, value]) => BROKEN_PAIR.test(textOf(value)) || textOf(value).includes('�')));
  add('caracteres-rotos', broken.map(row => [row]), read.length, false,
    ([row]) => `${describe(row)}: «${short(cleanLines([...rowTexts(row)].map(([, value]) => textOf(value)).find(value => BROKEN_PAIR.test(value) || value.includes('�'))), 60)}»`);

  const placeholderTitles = read.filter(row => !cleanLines(row.title) || PLACEHOLDER_TITLES.includes(cleanLines(row.title).toUpperCase()));
  add('titulo-de-relleno', placeholderTitles.map(row => [row]), read.length, false);

  const placeholderTexts = read.filter(row => [...rowTexts(row)].some(([field, value]) => field !== 'title' && isPlaceholderText(value)));
  add('texto-de-relleno', placeholderTexts.map(row => [row]), read.length, false);

  const withoutCode = read.filter(row => !listOf(row.codes).some(code => cleanLines(code?.value)));
  add('sin-codigo', withoutCode.map(row => [row]), read.length, false);

  const control = read.filter(row => listOf(row.specs).some(spec => isFormControl(spec?.value)) || listOf(row.variants).some(variant => isFormControl(variant?.label)));
  add('control-de-formulario', control.map(row => [row]), read.length, false);

  const cut = read.filter(row => /(?:…|\.\.\.)\s*$/.test(textOf(row.summary)));
  add('resumen-cortado', cut.map(row => [row]), read.length, false);

  if (settings.titleCodeLabel) {
    const differing = read.filter(row => {
      const code = listOf(row.codes).find(entry => entry?.label === settings.titleCodeLabel);
      return code && cleanLines(code.value) !== cleanLines(row.title);
    });
    // Cada uno, no unos ejemplos: quien revisa la marca necesita la lista entera de los códigos que no se usan.
    add('codigo-distinto-del-titulo', differing.map(row => [row]), read.length, false, ([row]) => {
      const code = listOf(row.codes).find(entry => entry?.label === settings.titleCodeLabel);
      return `${describe(row)}: ${settings.titleCodeLabel} «${cleanLines(code?.value)}»`;
    }, true);
  }

  // Lo reconocido en la configuración: cubre solo los productos que nombra, o como máximo `max` filas. Si el hallazgo
  // tiene más, no lo cubre: se detiene (o queda como aviso) como si no estuviera reconocido, y dice cuántas filas
  // encontró la revisión y cuántas admite el reconocimiento.
  const stops = [];
  const notices = [];
  for (const finding of found) {
    const out = { check: finding.check, title: AUDIT_CHECKS[finding.check], count: finding.count, total: finding.total, examples: finding.examples, rows: finding.groups, ...(finding.all && { all: true }) };
    const entry = listOf(settings.acknowledged).find(item => item?.check === finding.check);
    const rowsFound = finding.groups.flat();
    let covered = false;
    let beyond = '';
    if (entry && Array.isArray(entry.products)) {
      const named = new Set(entry.products.map(product => (String(product).startsWith('https://') ? pageAddress(product) : modelKey(product))));
      const outside = rowsFound.filter(row => !rowKeys(row, settings).some(key => named.has(key)));
      covered = outside.length === 0;
      if (!covered) beyond = `El reconocimiento de la configuración no lo cubre: la revisión encontró ${formatCount(rowsFound.length)} filas y el reconocimiento admite ${formatCount(named.size)} (los productos que nombra); fuera de él: ${outside.slice(0, EXAMPLES).map(describe).join(' · ')}.`;
    } else if (entry && Number.isInteger(entry.max)) {
      covered = rowsFound.length <= entry.max;
      if (!covered) beyond = `El reconocimiento de la configuración no lo cubre: la revisión encontró ${formatCount(rowsFound.length)} filas y el reconocimiento admite ${formatCount(entry.max)} como máximo.`;
    }
    if (covered) notices.push({ ...out, acknowledged: entry.reason });
    else if (finding.stop) stops.push({ ...out, meaning: beyond ? `${beyond} ${STOP_MEANING}` : STOP_MEANING });
    else notices.push(beyond ? { ...out, meaning: beyond } : out);
  }
  return { stops, notices };
}
