import test from 'node:test';
import assert from 'node:assert/strict';
import { auditRows, AUDIT_CHECKS } from '../scripts/importar/auditoria.mjs';
import { parseRows } from '../scripts/importar/entrada.mjs';

// La revisión de lo bajado antes de transformar nada (scripts/importar/auditoria.mjs). Filas sintéticas, escritas para
// estas pruebas: ningún texto viene de un fabricante.

const row = (n, extra = {}) => ({
  url: `https://fabricante-sintetico.invalid/producto/${n}`, fetchedAt: '2026-11-20T10:00:00Z', status: 200, lang: 'es-MX',
  title: `Producto sintético ${n}`, codes: [{ label: 'Código', value: `SIN-${n}00` }], categories: ['Categoría sintética'],
  summary: 'Producto sintético de las pruebas.', description: [], features: [], specs: [], variants: [], norms: [], documents: [], images: [],
  ...extra,
});
const many = (count, change = () => ({})) => Array.from({ length: count }, (_, i) => row(i + 1, change(i + 1)));
const checks = findings => findings.map(finding => finding.check);
const stopChecks = rows => checks(auditRows(rows, { modelLabels: ['Código'] }).stops);
const noticeChecks = (rows, settings = { modelLabels: ['Código'] }) => checks(auditRows(rows, settings).notices);
const variants = codes => codes.map(code => ({ label: `Talla ${code.slice(-1)}`, attributes: { Talla: code.slice(-1) }, code }));

test('las filas de productos.jsonl: una línea que no es JSON o no es un objeto detiene la lectura y dice cuál', () => {
  assert.deepEqual(parseRows(`${JSON.stringify(row(1))}\n\n${JSON.stringify(row(2))}\n`).rows.length, 2);
  assert.match(parseRows(`${JSON.stringify(row(1))}\n{"url": \n`).error, /^La línea 2 de productos\.jsonl no es JSON; /);
  assert.match(parseRows('[1, 2]\n').error, /^La línea 1 de productos\.jsonl no es un objeto/);
});

test('se detiene cuando dos productos llevan el mismo juego de códigos de variante (las variantes de otro producto)', () => {
  // El defecto de una descarga real: el lector tomó el bloque de variantes de otro producto de la página.
  const rows = many(4, n => ({ variants: variants([`SIN-${n}00-1`, `SIN-${n}00-2`]) }));
  assert.deepEqual(stopChecks(rows), []);
  rows[2].variants = variants(['SIN-200-2', 'SIN-200-1']);
  const { stops } = auditRows(rows, { modelLabels: ['Código'] });
  // El producto 3 lleva además el juego entero de otro producto, que es la otra revisión.
  assert.deepEqual(checks(stops), ['juegos-de-variantes', 'variantes-de-otro-producto']);
  assert.equal(stops[0].count, 2);
  assert.ok(stops[0].examples.some(example => example.includes('Producto sintético 2') && example.includes('Producto sintético 3')), stops[0].examples.join('\n'));
  // El ejemplo dice los códigos que comparten.
  assert.match(stops[0].examples[0], /^códigos «SIN-200-1», «SIN-200-2» en Producto sintético 2 /);
  assert.match(stops[0].meaning, /hay que corregir la descarga, no el importador/);
  // Productos sin códigos de variante no se comparan.
  assert.deepEqual(stopChecks(many(3, () => ({ variants: [{ label: 'Chica', attributes: {}, code: '' }] }))), []);
});

test('se detiene cuando más del 2 % de los productos llevan el juego entero de variantes de otro producto (juegos rotados)', () => {
  // Los juegos rotan entre productos: ninguno se repite, pero cada producto lleva los códigos de otro.
  const rows = many(60, n => ({ variants: variants([`SIN-${n}00-1`, `SIN-${n}00-2`]) }));
  assert.deepEqual(stopChecks(rows), []);
  // Uno de 60 (menos del 2 %) es un aviso; dos de 60 (más del 2 %) detienen.
  rows[0].variants = variants(['SIN-200-1', 'SIN-200-2']);
  rows[1].variants = variants(['SIN-300-1', 'SIN-300-2']);
  rows[2].variants = variants(['SIN-100-1', 'SIN-100-2']);
  const one = auditRows([rows[0], ...rows.slice(3)].concat(row(2), row(3)), { modelLabels: ['Código'] });
  assert.deepEqual(checks(one.stops), []);
  assert.deepEqual(checks(one.notices).filter(check => check.startsWith('variantes')), ['variantes-de-otro-producto']);
  const { stops } = auditRows(rows, { modelLabels: ['Código'] });
  assert.deepEqual(checks(stops), ['variantes-de-otro-producto']);
  assert.equal(stops[0].count, 3);
  assert.equal(stops[0].total, 60);
  // El ejemplo dice los códigos y los dos productos.
  assert.equal(stops[0].examples[0], 'Producto sintético 1 (https://fabricante-sintetico.invalid/producto/1), de código «SIN-100», lleva los códigos «SIN-200-1», «SIN-200-2», que son de Producto sintético 2 (https://fabricante-sintetico.invalid/producto/2), de código «SIN-200»');
  // Códigos que no se parecen al propio ni son de otro producto: solo el aviso de siempre.
  const strange = many(60, n => ({ variants: variants([`SIN-${n}00-1`, `SIN-${n}00-2`]) }));
  strange[0].variants = variants(['XYZ-1', 'XYZ-2']);
  strange[1].variants = variants(['XYZ-3', 'XYZ-4']);
  assert.deepEqual(stopChecks(strange), []);
  assert.deepEqual(noticeChecks(strange).filter(check => check.startsWith('variantes')), ['variantes-sin-parecido']);
});

test('el límite de los juegos rotados, de los dos lados: el 2 % es un aviso y un producto más detiene', () => {
  // 200 productos con códigos de variante; los `rotated` primeros llevan, en cadena, el juego del siguiente.
  const build = rotated => {
    const rows = many(200, n => ({ variants: variants([`SIN-${n}00-1`, `SIN-${n}00-2`]) }));
    const sets = rows.slice(0, rotated).map(item => item.variants);
    rows.slice(0, rotated).forEach((item, i) => { item.variants = sets[(i + 1) % rotated]; });
    return rows;
  };
  const four = auditRows(build(4), { modelLabels: ['Código'] });
  assert.deepEqual(checks(four.stops), []);
  assert.equal(four.notices.find(finding => finding.check === 'variantes-de-otro-producto')?.count, 4);
  const five = auditRows(build(5), { modelLabels: ['Código'] });
  assert.deepEqual(checks(five.stops), ['variantes-de-otro-producto']);
  assert.equal(five.stops[0].count, 5);
  assert.equal(five.stops[0].total, 200);
});

test('un juego del que solo algunos códigos son de otro producto no es el juego de otro producto', () => {
  // Cinco de 200 (más del 2 %) llevan un código de otro producto y otro que no es de nadie: no rotaron, solo no se
  // parecen al suyo (el aviso de siempre).
  const rows = many(200, n => ({ variants: variants([`SIN-${n}00-1`, `SIN-${n}00-2`]) }));
  for (let i = 0; i < 5; i += 1) rows[i].variants = variants([`SIN-${i + 2}00-1`, `XYZ-${i}`]);
  const { stops, notices } = auditRows(rows, { modelLabels: ['Código'] });
  assert.deepEqual(checks(stops), []);
  assert.deepEqual(checks(notices).filter(check => check.startsWith('variantes')), ['variantes-sin-parecido']);
  // Con todos sus códigos de un mismo producto, los mismos cinco sí detienen.
  for (let i = 0; i < 5; i += 1) rows[i].variants = variants([`SIN-${i + 2}00-1`, `SIN-${i + 2}00-3`]);
  assert.deepEqual(stopChecks(rows), ['variantes-de-otro-producto']);
});

test('se detiene cuando más del 2 % de las tablas no cuadran (nombre con nombre, valor con valor)', () => {
  const table = [{ name: 'Material', value: 'Poliéster sintético' }, { name: 'Color', value: 'Gris de prueba' }, { name: 'Peso', value: '1 kg' }];
  // La tabla corrida: el valor de una fila es el nombre de otra fila de la marca.
  // (El valor de «Material» pasa a ser el nombre de la fila siguiente; aquí es un texto que ninguna otra tabla usa como
  // valor: si lo fuera, esas tablas también tendrían un valor que es el nombre de una fila.)
  const sideways = [{ name: 'Material', value: 'Color' }, { name: 'Poliéster de otra tabla', value: 'Gris de prueba' }];
  const rows = many(100, () => ({ specs: table }));
  assert.deepEqual(stopChecks(rows), []);
  rows[0].specs = sideways;
  rows[1].specs = sideways;
  // 2 de 100 es el límite: todavía es un aviso.
  assert.deepEqual(stopChecks(rows), []);
  assert.ok(noticeChecks(rows).includes('tablas-que-no-cuadran'));
  rows[2].specs = [{ name: '', value: 'Gris de prueba' }, ...table];
  // 3 de 100 pasa el límite.
  const { stops } = auditRows(rows, { modelLabels: ['Código'] });
  assert.deepEqual(checks(stops), ['tablas-que-no-cuadran']);
  assert.equal(stops[0].count, 3);
  assert.equal(stops[0].total, 100);
  // Los productos sin tabla no cuentan en el total.
  const fewer = many(40, n => ({ specs: n <= 30 ? table : [] }));
  fewer[0].specs = sideways;
  assert.deepEqual(stopChecks(fewer), ['tablas-que-no-cuadran']);
});

test('una tabla corrida se reconoce por su valor: un valor que es el nombre de una fila de la marca, con cualquier frecuencia', () => {
  const table = [{ name: 'Material', value: 'Poliéster sintético' }, { name: 'Color', value: 'Gris de prueba' }];
  const rows = many(100, () => ({ specs: table }));
  // «Carcasa sintética» es el nombre de una fila de un solo producto; en otro producto es el valor de «Componentes»,
  // un par que nadie más publica: la tabla está corrida aunque el nombre lo use un solo producto.
  rows[0].specs = [...table, { name: 'Carcasa sintética', value: 'Lona de prueba' }];
  rows[1].specs = [{ name: 'Componentes sintéticos', value: 'Carcasa sintética' }, ...table];
  const one = auditRows(rows, { modelLabels: ['Código'] });
  assert.deepEqual(checks(one.stops), []);
  const notice = one.notices.find(finding => finding.check === 'tablas-que-no-cuadran');
  assert.equal(notice.count, 1);
  assert.match(notice.examples[0], /^Producto sintético 2 .*«Componentes sintéticos» → «Carcasa sintética»/);
  // Tres de 100 pasan el límite del 2 %.
  rows[2].specs = [{ name: 'Componentes sintéticos', value: 'Material' }, ...table];
  rows[3].specs = [{ name: 'Accesorio sintético', value: 'Color' }, ...table];
  assert.deepEqual(stopChecks(rows), ['tablas-que-no-cuadran']);
  // Un par que publican dos productos o más no se salva si su valor es el nombre de una fila de la marca: dos tablas
  // corridas de la misma forma repiten el par.
  const pair = many(100, () => ({ specs: table }));
  pair[0].specs = [...table, { name: 'Carcasa sintética', value: 'Lona de prueba' }];
  pair[1].specs = [{ name: 'Sistema sintético', value: 'Carcasa sintética' }, ...table];
  pair[2].specs = [{ name: 'Sistema sintético', value: 'Carcasa sintética' }, ...table];
  const repeated = auditRows(pair, { modelLabels: ['Código'] }).notices.find(finding => finding.check === 'tablas-que-no-cuadran');
  assert.equal(repeated?.count, 2);
});

test('el mismo par corrido en muchas tablas detiene, lo use como nombre de fila un producto o muchos', () => {
  const table = [{ name: 'Material', value: 'Poliéster sintético' }, { name: 'Peso', value: '1 kg' }];
  const build = (uses, shifted) => {
    const rows = many(50, () => ({ specs: table }));
    // «Talla sintética» es el nombre de una fila en `uses` productos, y el valor de «Nota» en `shifted` productos: un
    // lector que se equivoca siempre igual.
    for (let i = 0; i < uses; i += 1) rows[i].specs = [...table, { name: 'Talla sintética', value: 'Única' }];
    for (let i = 0; i < shifted; i += 1) rows[49 - i].specs = [{ name: 'Nota', value: 'Talla sintética' }, ...table];
    return rows;
  };
  for (const uses of [1, 4, 5, 20]) {
    // Uno de 50 (el 2 %) es un aviso; dos de 50 ya detienen.
    assert.deepEqual(stopChecks(build(uses, 1)), [], `${uses} productos con la fila`);
    assert.ok(noticeChecks(build(uses, 1)).includes('tablas-que-no-cuadran'), `${uses} productos con la fila`);
    const { stops } = auditRows(build(uses, 10), { modelLabels: ['Código'] });
    assert.deepEqual(checks(stops), ['tablas-que-no-cuadran'], `${uses} productos con la fila`);
    assert.equal(stops[0].count, 10);
    assert.match(stops[0].examples[0], /«Nota» → «Talla sintética»/);
  }
});

test('una tabla corrida también se reconoce por un nombre que lleva varias filas y por una fila de normas sin norma', () => {
  const table = [{ name: 'Material', value: 'Poliéster sintético' }, { name: 'Norma', value: 'NORMA-SINTÉTICA 100' }];
  const settings = { modelLabels: ['Código'], normSpecs: ['Norma'] };
  const notice = rows => auditRows(rows, settings).notices.find(finding => finding.check === 'tablas-que-no-cuadran');
  assert.equal(notice(many(60, () => ({ specs: table }))), undefined);
  // El valor de la fila de antes leído como el nombre de la siguiente: el nombre lleva dos filas o más.
  const several = many(60, () => ({ specs: table }));
  several[0].specs = [{ name: 'Carcasa sintética', value: 'Piezas sintéticas' }, { name: 'Material: Lona sintética Ancho: 40 mm', value: 'Peso: 600 g' }];
  assert.equal(notice(several)?.count, 1);
  assert.match(notice(several).examples[0], /«Material: Lona sintética Ancho: 40 mm» → «Peso: 600 g»/);
  // Un nombre con una sola fila dentro («Prueba X: Abrasión») es un nombre.
  const one = many(60, () => ({ specs: table }));
  one[0].specs = [...table, { name: 'Prueba X: Abrasión sintética', value: '4' }];
  assert.equal(notice(one), undefined);
  // Una fila de normas de la configuración cuyo valor no lleva una cifra no es una norma: la tabla está corrida.
  const norm = many(60, () => ({ specs: table }));
  norm[0].specs = [{ name: 'Material', value: 'Poliéster sintético' }, { name: 'Norma', value: 'Piezas sintéticas' }];
  assert.equal(notice(norm)?.count, 1);
  assert.match(notice(norm).examples[0], /«Norma» → «Piezas sintéticas»/);
  // Sin filas de normas en la configuración, esa fila es una fila más.
  assert.equal(auditRows(norm, { modelLabels: ['Código'] }).notices.find(finding => finding.check === 'tablas-que-no-cuadran'), undefined);
});

test('una tabla vacía (una sola fila, sin nombre, con un texto de relleno) no es una tabla corrida', () => {
  const table = [{ name: 'Material', value: 'Poliéster sintético' }, { name: 'Peso', value: '1 kg' }];
  const shifted = rows => {
    const { stops, notices } = auditRows(rows, { modelLabels: ['Código'] });
    return [...stops, ...notices].find(finding => finding.check === 'tablas-que-no-cuadran');
  };
  // La página publica una tabla vacía: su única fila no tiene nombre y su valor es «N/A». No hay nada que corra.
  const empty = many(60, () => ({ specs: table }));
  empty[0].specs = [{ name: '', value: 'N/A' }];
  empty[1].specs = [{ name: '  ', value: ' #N/A ' }];
  assert.equal(shifted(empty), undefined);
  // Una fila sin nombre con un valor que no es de relleno sí cuenta, también sola.
  const lost = many(60, () => ({ specs: table }));
  lost[0].specs = [{ name: '', value: 'Lona sintética' }];
  assert.equal(shifted(lost)?.count, 1);
  // Y una fila sin nombre con «N/A» en una tabla de dos filas o más también.
  const longer = many(60, () => ({ specs: table }));
  longer[0].specs = [{ name: '', value: 'N/A' }, ...table];
  assert.equal(shifted(longer)?.count, 1);
});

test('se detiene cuando más del 5 % de las páginas no respondieron 200', () => {
  const rows = many(100, n => (n <= 5 ? { status: 404 } : {}));
  assert.deepEqual(stopChecks(rows), []);
  assert.ok(noticeChecks(rows).includes('paginas-sin-200'));
  rows[5].status = 500;
  const { stops } = auditRows(rows, { modelLabels: ['Código'] });
  assert.deepEqual(checks(stops), ['paginas-sin-200']);
  assert.equal(stops[0].count, 6);
  assert.equal(stops[0].total, 100);
});

test('se detiene cuando dos productos tienen el mismo código principal, comparado como el catálogo compara modelos', () => {
  const rows = many(3);
  rows[1].codes = [{ label: 'Código', value: ' sin-100' }];
  assert.deepEqual(stopChecks(rows), ['codigo-principal-repetido']);
  // Sin el guion, o con otro signo, es el mismo modelo para el catálogo, que compara los códigos como el sitio.
  for (const value of ['SIN100', 'SIN 100', 'SIN.100']) {
    rows[1].codes = [{ label: 'Código', value }];
    assert.deepEqual(stopChecks(rows), ['codigo-principal-repetido'], value);
  }
  // Una cifra más es otro código.
  rows[1].codes = [{ label: 'Código', value: 'SIN-1000' }];
  assert.deepEqual(stopChecks(rows), []);
  // El código principal es el de la etiqueta de la configuración, o el título.
  const titled = many(2, () => ({ title: 'SIN-1', codes: [] }));
  assert.deepEqual(checks(auditRows(titled, { titleIsModel: true }).stops), ['codigo-principal-repetido']);
  assert.deepEqual(checks(auditRows(titled, { noModel: true }).stops), []);
});

test('un hallazgo reconocido en la configuración pasa a aviso con su motivo; con otros productos sigue deteniendo', () => {
  const rows = many(4);
  rows[1].codes = [{ label: 'Código', value: 'SIN-100' }];
  const reason = 'Dos páginas sintéticas comparten el código; cada una lleva el suyo por su dirección.';
  const acknowledged = [{ check: 'codigo-principal-repetido', products: [rows[0].url, rows[1].url], reason }];
  const result = auditRows(rows, { modelLabels: ['Código'], acknowledged });
  assert.deepEqual(checks(result.stops), []);
  const notice = result.notices.find(finding => finding.check === 'codigo-principal-repetido');
  assert.equal(notice.acknowledged, reason);
  // Si el reconocimiento no nombra todos los productos del hallazgo, no lo cubre, y la detención dice cuántas filas
  // encontró la revisión y cuántas admite el reconocimiento.
  const partial = auditRows(rows, { modelLabels: ['Código'], acknowledged: [{ ...acknowledged[0], products: [rows[0].url] }] });
  assert.deepEqual(checks(partial.stops), ['codigo-principal-repetido']);
  assert.match(partial.stops[0].meaning, /^El reconocimiento de la configuración no lo cubre: la revisión encontró 2 filas y el reconocimiento admite 1 \(los productos que nombra\); fuera de él: /);
  // Por código también.
  assert.deepEqual(checks(auditRows(rows, { modelLabels: ['Código'], acknowledged: [{ ...acknowledged[0], products: ['SIN-100'] }] }).stops), []);
  // Un límite se reconoce con un máximo de filas; un hallazgo más grande que el máximo sigue deteniendo.
  const gone = many(10, n => (n === 1 ? { status: 404 } : {}));
  assert.deepEqual(checks(auditRows(gone, { modelLabels: ['Código'] }).stops), ['paginas-sin-200']);
  const accepted = auditRows(gone, { modelLabels: ['Código'], acknowledged: [{ check: 'paginas-sin-200', max: 1, reason: 'Productos que el fabricante retiró y sigue listando.' }] });
  assert.deepEqual(checks(accepted.stops), []);
  assert.equal(accepted.notices.find(finding => finding.check === 'paginas-sin-200').acknowledged, 'Productos que el fabricante retiró y sigue listando.');
  const more = many(10, n => (n <= 2 ? { status: 404 } : {}));
  const exceeded = auditRows(more, { modelLabels: ['Código'], acknowledged: [{ check: 'paginas-sin-200', max: 1, reason: 'Productos que el fabricante retiró y sigue listando.' }] });
  assert.deepEqual(checks(exceeded.stops), ['paginas-sin-200']);
  assert.match(exceeded.stops[0].meaning, /la revisión encontró 2 filas y el reconocimiento admite 1 como máximo\./);
  // Sin productos ni máximo, no cubre nada.
  assert.deepEqual(checks(auditRows(gone, { modelLabels: ['Código'], acknowledged: [{ check: 'paginas-sin-200', reason: 'Productos que el fabricante retiró y sigue listando.' }] }).stops), ['paginas-sin-200']);
});

test('cada aviso con una entrada que lo provoca y otra que no', () => {
  const cases = [
    ['etiquetas-como-identificador', { variants: [{ label: 'njhv', attributes: {}, code: 'SIN-100-A' }] }, { variants: [{ label: 'Naranja', attributes: {}, code: 'SIN-100-A' }] }],
    ['variantes-sin-parecido', { variants: [{ label: 'Chica', attributes: {}, code: 'ZZZZ-9' }] }, { variants: [{ label: 'Chica', attributes: {}, code: 'SIN-100-CH' }] }],
    ['texto-en-ingles', { summary: 'This is the synthetic product of the tests and it is for the hands.' }, { summary: 'Este es el producto sintético de las pruebas y es para las manos.' }],
    ['caracteres-rotos', { title: 'Producto sintÃ©tico 1' }, { title: 'Producto sintético 1' }],
    ['titulo-de-relleno', { title: 'NUEVO' }, { title: 'Nuevo guante sintético' }],
    ['texto-de-relleno', { summary: '#N/A' }, { summary: 'N/A en la tabla de prueba.' }],
    ['sin-codigo', { codes: [] }, {}],
    ['control-de-formulario', { specs: [{ name: 'Talla', value: 'Elige una opción Chica Mediana Limpiar' }] }, { specs: [{ name: 'Talla', value: 'Chica, Mediana' }] }],
    ['resumen-cortado', { summary: 'Guante sintético de las pruebas con palma de…' }, { summary: 'Guante sintético de las pruebas…  con palma.' }],
  ];
  for (const [check, bad, good] of cases) {
    assert.ok(check in AUDIT_CHECKS, check);
    assert.ok(noticeChecks([row(1, bad), row(2)]).includes(check), `${check} con la entrada que lo provoca`);
    assert.ok(!noticeChecks([row(1, good), row(2)]).includes(check), `${check} con la entrada que no`);
  }
  // La misma foto principal en dos productos; el mismo documento en tres.
  const photo = n => ({ images: [{ role: 'main', file: `imagenes/${n}.jpg`, sha256: n <= 2 ? 'a'.repeat(64) : `${n}`.padStart(64, '0') }] });
  assert.ok(noticeChecks(many(3, photo)).includes('misma-foto'));
  assert.ok(!noticeChecks(many(3, n => ({ images: [{ role: 'main', sha256: `${n}`.padStart(64, '0') }] }))).includes('misma-foto'));
  const document = { documents: [{ label: 'Ficha', url: 'https://fabricante-sintetico.invalid/catalogo.pdf' }] };
  assert.ok(!noticeChecks(many(2, () => document)).includes('mismo-documento'));
  assert.ok(noticeChecks(many(3, () => document)).includes('mismo-documento'));
  // El código de la página distinto del título, solo si la configuración nombra la etiqueta que se compara.
  const titled = [row(1, { title: 'SIN-100', codes: [{ label: 'SKU', value: 'SIN-100-X' }] }), row(2, { title: 'SIN-200', codes: [{ label: 'SKU', value: 'SIN-200' }] }), row(3, { title: 'SIN-300', codes: [{ label: 'SKU', value: 'sin-300' }] })];
  assert.ok(!noticeChecks(titled, { titleIsModel: true }).includes('codigo-distinto-del-titulo'));
  const differing = auditRows(titled, { titleIsModel: true, titleCodeLabel: 'SKU' }).notices.find(finding => finding.check === 'codigo-distinto-del-titulo');
  // Una minúscula también es otro código: la página lo escribe distinto.
  assert.equal(differing.count, 2);
});

test('un aviso dice cuántos y hasta cinco ejemplos', () => {
  const notice = auditRows(many(8, () => ({ codes: [] })), {}).notices.find(finding => finding.check === 'sin-codigo');
  assert.equal(notice.count, 8);
  assert.equal(notice.examples.length, 5);
});

test('solo se revisan las filas que se leen: las de otra marca del mismo sitio no cuentan', () => {
  const rows = many(4, n => ({ uvexInName: n <= 2 }));
  rows[2].codes = rows[0].codes;
  rows[3].codes = rows[0].codes;
  assert.deepEqual(checks(auditRows(rows, { modelLabels: ['Código'], only: 'uvexInName' }).stops), []);
  rows[1].codes = rows[0].codes;
  assert.deepEqual(checks(auditRows(rows, { modelLabels: ['Código'], only: 'uvexInName' }).stops), ['codigo-principal-repetido']);
});

test('un reconocimiento nombra un código sin distinguir mayúsculas, acentos ni signos, como el catálogo compara modelos', () => {
  const rows = many(4);
  rows[1].codes = [{ label: 'Código', value: 'SIN-100' }];
  const acknowledge = products => auditRows(rows, { modelLabels: ['Código'], acknowledged: [{ check: 'codigo-principal-repetido', products, reason: 'Dos páginas sintéticas comparten el código; cada una lleva el suyo por su dirección.' }] });
  for (const code of ['sin-100', 'Sin-100', ' SÍN-100 ', 'SIN100', 'sin 100']) assert.deepEqual(checks(acknowledge([code]).stops), [], code);
  // Otro código no lo cubre.
  assert.deepEqual(checks(acknowledge(['SIN-1000']).stops), ['codigo-principal-repetido']);
});

test('un producto que la configuración retiene (hold) no cuenta en la revisión: ni como hallazgo ni entre los que se cuentan', () => {
  // 40 productos con códigos de variante; los del producto 1 son todos del producto 2 (1 de 40: más del 2 %).
  const rows = many(40, n => ({ variants: variants([`SIN-${n}00-1`, `SIN-${n}00-2`]) }));
  rows[0].variants = variants(['SIN-200-3', 'SIN-200-4']);
  const settings = { modelLabels: ['Código'] };
  assert.deepEqual(checks(auditRows(rows, settings).stops), ['variantes-de-otro-producto']);
  // Retenido por su código (sin distinguir mayúsculas) o por su página: la revisión no lo ve, y los demás no son 40.
  for (const hold of [{ model: 'sin-100' }, { url: 'https://fabricante-sintetico.invalid/producto/1/' }]) {
    const held = auditRows(rows, { ...settings, hold: [{ ...hold, reason: 'Sus variantes llevan los códigos de otro producto sintético.' }] });
    assert.deepEqual(checks(held.stops), [], JSON.stringify(hold));
    assert.deepEqual(checks(held.notices).filter(check => check.startsWith('variantes')), [], JSON.stringify(hold));
    assert.equal(held.notices.length, 0, JSON.stringify(hold));
  }
  // Retener otro producto no cambia nada.
  assert.deepEqual(checks(auditRows(rows, { ...settings, hold: [{ model: 'SIN-3000', reason: 'Un producto sintético que no está en lo bajado.' }] }).stops), ['variantes-de-otro-producto']);
  // Uno retenido no es una página que no respondió, ni el total de las páginas: con 2 de 30 caídas y una de ellas
  // retenida, es 1 de 29 (no llega al 5 %).
  const pages = many(30);
  pages[0].status = 404;
  pages[1].status = 500;
  assert.deepEqual(checks(auditRows(pages, settings).stops), ['paginas-sin-200']);
  const one = auditRows(pages, { ...settings, hold: [{ url: pages[0].url, reason: 'Una página sintética que el fabricante retiró.' }] });
  assert.deepEqual(checks(one.stops), []);
  assert.equal(one.notices.find(finding => finding.check === 'paginas-sin-200').total, 29);
});

test('retener un producto cubre solo esa fila: el que lleva sus códigos, su juego de variantes o su código sigue en la revisión', () => {
  const reason = 'Un producto sintético retenido para esta prueba.';
  const settings = { modelLabels: ['Código'] };
  // 40 productos con códigos de variante; los del producto 1 son todos del producto 2 (1 de 40: más del 2 %).
  const rows = many(40, n => ({ variants: variants([`SIN-${n}00-1`, `SIN-${n}00-2`]) }));
  rows[0].variants = variants(['SIN-200-3', 'SIN-200-4']);
  // Retener al dueño de los códigos (el 2) no esconde al que los lleva (el 1): se detiene igual, y el ejemplo dice que el
  // dueño está retenido.
  const owner = auditRows(rows, { ...settings, hold: [{ model: 'SIN-200', reason }] });
  assert.deepEqual(checks(owner.stops), ['variantes-de-otro-producto']);
  assert.equal(owner.stops[0].count, 1);
  assert.match(owner.stops[0].examples[0], /^Producto sintético 1 .*que son de Producto sintético 2 \(https:\/\/fabricante-sintetico\.invalid\/producto\/2\) \(retenido\)/);
  // Retener al que los lleva lo saca de la revisión (y el dueño no es un hallazgo).
  assert.deepEqual(checks(auditRows(rows, { ...settings, hold: [{ model: 'SIN-100', reason }] }).stops), []);

  // El mismo juego de códigos en dos productos, uno retenido: el otro sigue siendo un hallazgo, y solo él cuenta.
  const sets = many(4, n => ({ variants: variants([`SIN-${n}00-1`, `SIN-${n}00-2`]) }));
  sets[2].variants = variants(['SIN-200-1', 'SIN-200-2']);
  // Retenido el dueño (el 2), el 3 lleva además el juego entero de otro producto; retenido el 3, el 2 lleva el suyo.
  for (const [model, expected] of [['SIN-200', ['juegos-de-variantes', 'variantes-de-otro-producto']], ['SIN-300', ['juegos-de-variantes']]]) {
    const one = auditRows(sets, { ...settings, hold: [{ model, reason }] });
    assert.deepEqual(checks(one.stops), expected, model);
    assert.equal(one.stops[0].count, 1, model);
    assert.match(one.stops[0].examples[0], /\(retenido\)/, model);
  }
  // Los dos retenidos: nada que revisar.
  assert.deepEqual(checks(auditRows(sets, { ...settings, hold: [{ model: 'SIN-200', reason }, { model: 'SIN-300', reason }] }).stops), []);

  // El mismo código principal en dos páginas, una retenida: la otra sigue siendo un hallazgo.
  const codes = many(4);
  codes[1].codes = [{ label: 'Código', value: 'SIN-100' }];
  const code = auditRows(codes, { ...settings, hold: [{ url: codes[1].url, reason }] });
  assert.deepEqual(checks(code.stops), ['codigo-principal-repetido']);
  assert.equal(code.stops[0].count, 1);
  // Reconocerlo por el producto que no está retenido lo cubre.
  const acknowledged = auditRows(codes, { ...settings, hold: [{ url: codes[1].url, reason }],
    acknowledged: [{ check: 'codigo-principal-repetido', products: [codes[0].url], reason: 'Dos páginas sintéticas con el mismo código, una retenida.' }] });
  assert.deepEqual(checks(acknowledged.stops), []);
});

test('un producto se retiene también por el código que la configuración da a su página (modelByUrl)', () => {
  const rows = many(40, n => ({ variants: variants([`SIN-${n}00-1`, `SIN-${n}00-2`]) }));
  rows[0].variants = variants(['SIN-200-3', 'SIN-200-4']);
  // La página 1 publica el código SIN-100; la configuración le da otro, y se retiene por ese otro.
  const settings = { modelLabels: ['Código'], modelByUrl: { [rows[0].url]: 'SIN-100-B' }, hold: [{ model: 'sin-100-b', reason: 'Retenido por el código que la configuración da a su página.' }] };
  assert.deepEqual(checks(auditRows(rows, settings).stops), []);
});

test('el código publicado distinto del título se lista entero, producto por producto, no solo unos ejemplos', async () => {
  const { renderFinding } = await import('../scripts/importar/informe.mjs');
  const rows = many(7, n => ({ title: `SIN-${n}00`, codes: [{ label: 'SKU', value: `SIN-${n}00-X` }] }));
  const finding = auditRows(rows, { titleIsModel: true, titleCodeLabel: 'SKU' }).notices.find(item => item.check === 'codigo-distinto-del-titulo');
  assert.equal(finding.count, 7);
  assert.equal(finding.examples.length, 7);
  const line = renderFinding(finding);
  for (let n = 1; n <= 7; n += 1) assert.ok(line.includes(`SKU «SIN-${n}00-X»`), `SIN-${n}00`);
  assert.ok(!line.includes('Ejemplos:'));
  // Las demás revisiones siguen dando unos ejemplos.
  const photo = { images: [{ role: 'main', file: 'imagenes/una.jpg', sha256: 'a'.repeat(64) }] };
  const shared = auditRows(many(14, () => photo), { modelLabels: ['Código'] }).notices.find(item => item.check === 'misma-foto');
  assert.ok(renderFinding(shared).includes('Ejemplos:'));
});
