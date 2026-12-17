import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { brokenTextsFor, characteristicsOf, descriptionOf, englishPage, englishTextsFor, otherModelsOf, sentencesOf, specificationsOf, standardsOf, textContext } from '../scripts/importar/contenido.mjs';
import { emptyReport } from '../scripts/importar/transformar.mjs';
import { continuesLine, hasPageCode, lineGroups, readText, repairText, sellerVoice } from '../scripts/importar/texto.mjs';
import { registryLeaks } from '../scripts/scan-dist.mjs';
import { readJson } from './helpers.mjs';

// El texto de una ficha importada: como lo publica el fabricante, o nada (scripts/importar/contenido.mjs y texto.mjs).
// Textos sintéticos, escritos para estas pruebas. Los límites esperados se escriben como números: no salen del código
// que se prueba.
const registry = await readJson('research/Sercom_Active_Fuentes_Catalogos.json');
const brands = await readJson('src/data/brands.json');
const leaks = registryLeaks(registry, brands);
const URL = 'https://www.goldeneagle.com.mx/producto-sintetico/?p=1';
const fresh = () => {
  const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
  return { report, context: textContext({ report, leaks, title: 'Producto sintético', url: URL }) };
};
const dropped = report => [...report.dropped.values()].map(entry => `${entry.field} · ${entry.rule} · ${entry.count}`);
const describe = (row, settings = {}) => {
  const { report, context } = fresh();
  return { description: descriptionOf({ summary: '', description: [], ...row }, settings, context), report };
};
const words = (n, word = 'sintético') => Array.from({ length: n }, () => word).join(' ');

test('los caracteres rotos se reparan tramo por tramo, solo cuando cada tramo vuelve a su forma', () => {
  assert.deepEqual(repairText('Guante sintÃ©tico japonÃ©s'), { text: 'Guante sintético japonés', repaired: true, broken: false });
  assert.deepEqual(repairText('Comillas â€œsintÃ©ticasâ€\u009d'), { text: 'Comillas “sintéticas”', repaired: true, broken: false });
  // Un tramo roto junto a letras bien escritas se repara solo: el resto del texto no se toca.
  assert.deepEqual(repairText('Comillas â€œsintéticasâ€\u009d'), { text: 'Comillas “sintéticas”', repaired: true, broken: false });
  assert.deepEqual(repairText('Guante sintético japonÃ©s'), { text: 'Guante sintético japonés', repaired: true, broken: false });
  // Un título con un guion bien escrito y dos tramos rotos, de la forma de uno que una tienda sirvió así.
  assert.deepEqual(repairText('Lente sintético – ArmazÃ³n Gris AntiempaÃ±ante'), { text: 'Lente sintético – Armazón Gris Antiempañante', repaired: true, broken: false });
  // Lo que no es un par roto no se toca: «Ã» sola, una «Â» de verdad, una letra con acento junto a unas comillas.
  assert.deepEqual(repairText('La letra Ã sola'), { text: 'La letra Ã sola', repaired: false, broken: false });
  assert.deepEqual(repairText('ÂNGULO sintético'), { text: 'ÂNGULO sintético', repaired: false, broken: false });
  assert.deepEqual(repairText('Cinta sintética “PRECAUCIÓN” amarilla'), { text: 'Cinta sintética “PRECAUCIÓN” amarilla', repaired: false, broken: false });
  // Un tramo que no vuelve a su forma, o el carácter de reemplazo: ese texto no se usa.
  assert.equal(repairText('Comillas sintéticas â€ sueltas').broken, true);
  assert.equal(repairText('Guante sintÃ©tico y comillas â€ sueltas').broken, true);
  assert.equal(repairText('Guante sint�tico').broken, true);
  assert.deepEqual(readText('Comillas sintéticas â€ sueltas'), { text: '', repaired: false, broken: true, before: 'Comillas sintéticas â€ sueltas' });
});

test('la limpieza permitida: una línea, sin ™ ® ©, sin viñeta, sin espacio de no separación ni caracteres que no se ven', () => {
  assert.equal(readText('• Guante™ sintético para​ensayos\n  con® forro©').text, 'Guante sintético paraensayos con forro');
  // Nada más: ni mayúsculas, ni puntos, ni ortografía.
  assert.equal(readText('guante SINTETICO sin punto').text, 'guante SINTETICO sin punto');
});

test('una marca registrada entre dos letras deja un espacio; antes de un espacio, de un signo o al final no deja nada', () => {
  assert.equal(readText('Guante Ensayo®Sintético').text, 'Guante Ensayo Sintético');
  assert.equal(readText('Manga Prueba™Fibra© azul').text, 'Manga Prueba Fibra azul');
  assert.equal(readText('Peto ficticio®™forro').text, 'Peto ficticio forro');
  assert.equal(readText('Fibra Ensayo® de 12 cm, Prueba™. Peto©').text, 'Fibra Ensayo de 12 cm, Prueba. Peto');
  // Entre una letra y una cifra, o entre dos cifras, no hay espacio nuevo.
  assert.equal(readText('Modelo Sintético®2 y 4©5').text, 'Modelo Sintético2 y 45');
});

test('el código de la página no es texto; los corchetes de la escritura de siempre sí', () => {
  for (const code of ['[vc_row et_uniqid="x"]Texto', 'Texto [/vc_column_text]', '<p>Texto</p>', 'Texto&nbsp;sintético', '<!-- nota -->']) assert.equal(hasPageCode(code), true, code);
  for (const text of ['Guante [opcionalmente en silicona]', 'Talla [M]', 'Medida [10 cm]', 'Correa [A-B]']) assert.equal(hasPageCode(text), false, text);
  const withCode = describe({ description: ['[vc_row et_uniqid="x"][vc_column]Frase sintética para ensayos. Otra frase sintética para ensayos.'] });
  assert.equal(withCode.description, undefined);
  assert.deepEqual(dropped(withCode.report), ['descripción · código de la página · 1']);
  assert.equal(describe({ summary: 'Guante sintético [opcionalmente en silicona] para ensayos.' }).description, 'Guante sintético [opcionalmente en silicona] para ensayos.');
});

test('la descripción son las frases del principio, enteras y en orden', () => {
  assert.equal(describe({ summary: 'Frase sintética uno para ensayos. Frase sintética dos para ensayos!' }).description, 'Frase sintética uno para ensayos. Frase sintética dos para ensayos!');
  // Sin resumen, el primer párrafo de description; con descriptionFrom, solo el que dice.
  assert.equal(describe({ description: ['Párrafo sintético uno para ensayos.', 'Párrafo sintético dos.'] }).description, 'Párrafo sintético uno para ensayos.');
  assert.equal(describe({ summary: 'Resumen sintético para ensayos.', description: ['Párrafo sintético para ensayos.'] }, { descriptionFrom: 'description' }).description, 'Párrafo sintético para ensayos.');
  assert.equal(describe({ summary: '', description: ['Párrafo sintético para ensayos.'] }, { descriptionFrom: 'summary' }).description, undefined);
  // Una abreviatura no termina la frase.
  assert.deepEqual(sentencesOf('Guante sintético No. 5 para ensayos. Otra frase sintética.').map(sentence => sentence.text), ['Guante sintético No. 5 para ensayos.', 'Otra frase sintética.']);
});

test('la descripción se detiene antes de la primera frase que no pasa, y nunca pega una frase posterior', () => {
  const rule = describe({ summary: 'Frase sintética buena para ensayos. Frase con calidad garantizada en todo. Frase sintética final para ensayos.' });
  assert.equal(rule.description, 'Frase sintética buena para ensayos.');
  assert.equal(dropped(rule.report).length, 1);
  assert.match(dropped(rule.report)[0], /^descripción · R-RULE-06, .* · 1$/);
  const english = describe({ summary: 'Frase sintética buena para ensayos. This synthetic glove is made for the tests and it is for your hands. Frase sintética final.' });
  assert.equal(english.description, 'Frase sintética buena para ensayos.');
  assert.deepEqual(dropped(english.report), ['descripción · en inglés · 1']);
  // La primera frase no pasa: no hay descripción.
  assert.equal(describe({ summary: 'Calidad garantizada en todo. Frase sintética para ensayos.' }).description, undefined);
});

test('la descripción cabe en 300 caracteres con frases enteras', () => {
  const a = `${words(29)} uno.`;
  assert.equal(a.length, 294);
  const b = 'Ocho.';
  const c = 'Nueve.';
  assert.equal(describe({ summary: `${a} ${b} ${c}` }).description, `${a} ${b}`);
  assert.equal(`${a} ${b}`.length, 300);
  const long = describe({ summary: `${words(30)} uno. Frase sintética corta.` });
  assert.equal(long.description, undefined);
  assert.deepEqual(dropped(long.report), ['descripción · frase de más de 300 caracteres · 1']);
});

test('un texto cortado por la tienda, de menos de tres palabras o sin terminar no es una descripción', () => {
  for (const summary of ['Frase sintética para ensayos que la tienda corta…', 'Frase sintética para ensayos que la tienda corta...', 'Guante sintético.', '#N/A']) {
    assert.equal(describe({ summary }).description, undefined, summary);
  }
  assert.deepEqual(dropped(describe({ summary: 'Frase sintética que la tienda corta…' }).report), ['descripción · texto cortado por la tienda («…» al final) · 1']);
  assert.deepEqual(dropped(describe({ summary: '#N/A' }).report), ['descripción · menos de tres palabras · 1']);
  // Una línea sin punto seguida de otra con mayúscula es un pedazo sin terminar: la descripción se detiene ahí.
  const heading = describe({ summary: 'Frase sintética uno para ensayos.\nCaracterísticas\nFrase sintética dos para ensayos.' });
  assert.equal(heading.description, 'Frase sintética uno para ensayos.');
  assert.deepEqual(dropped(heading.report), ['descripción · frase sin terminar · 1']);
  // Una línea que termina en una preposición sigue en la siguiente.
  assert.equal(describe({ summary: 'Una frase sintética partida en\ndos líneas por la página. Otra frase.' }).description, 'Una frase sintética partida en dos líneas por la página. Otra frase.');
  // Una línea que termina en otra palabra, sin signo final, sigue en la siguiente si esta empieza con minúscula: la
  // página partió la frase. Si la siguiente empieza con mayúscula, es un pedazo sin terminar y la descripción se detiene.
  assert.equal(describe({ summary: 'Una frase sintética partida\nen dos líneas por la página. Otra frase.' }).description, 'Una frase sintética partida en dos líneas por la página. Otra frase.');
  const listed = describe({ summary: 'Una frase sintética partida\nEn dos líneas por la página. Otra frase.' });
  assert.equal(listed.description, undefined);
  assert.deepEqual(dropped(listed.report), ['descripción · frase sin terminar · 1']);
  assert.equal(describe({ summary: 'Línea sintética sin punto final' }).description, undefined);
});

test('una descripción con caracteres rotos se repara y se anota; una que no se puede reparar no se usa', () => {
  const repaired = describe({ summary: 'Guante sintÃ©tico japonÃ©s para ensayos.' });
  assert.equal(repaired.description, 'Guante sintético japonés para ensayos.');
  assert.deepEqual(repaired.report.repairs, [{ field: 'descripción', title: 'Producto sintético', url: URL, before: 'Guante sintÃ©tico japonÃ©s para ensayos.', after: 'Guante sintético japonés para ensayos.' }]);
  const broken = describe({ summary: 'Guante sintético con comillas â€ sueltas para ensayos.' });
  assert.equal(broken.description, undefined);
  assert.deepEqual(dropped(broken.report), ['descripción · caracteres rotos que no se pueden reparar · 1']);
});

test('las características: las líneas que pasan, de 160 caracteres como máximo, sin repetir, las primeras 8', () => {
  const { report, context } = fresh();
  // Empieza con mayúscula: una línea que empieza con minúscula después de una que no termina una frase la sigue.
  const at160 = `Sintético ${words(14)} sí`.padEnd(160, '.');
  assert.equal(at160.length, 160);
  const features = ['• Línea sintética uno™', `${at160}x`, at160, 'Línea sintética uno', 'Frase sintética de la descripción.', 'Calidad garantizada', ...Array.from({ length: 8 }, (_, i) => `Línea sintética extra ${i + 1}`)];
  const result = characteristicsOf({ features }, {}, 'Frase sintética de la descripción. Otra.', context);
  assert.deepEqual(result, ['Línea sintética uno', at160, 'Línea sintética extra 1', 'Línea sintética extra 2', 'Línea sintética extra 3', 'Línea sintética extra 4', 'Línea sintética extra 5', 'Línea sintética extra 6']);
  const lines = dropped(report);
  assert.match(lines[2], /^característica · R-RULE-06, .* · 1$/);
  assert.deepEqual([...lines.slice(0, 2), ...lines.slice(3)], [
    'característica · más de 160 caracteres · 1',
    'característica · repite una frase de la descripción o una línea anterior · 2',
    'característica · más de 8 en la ficha · 2',
  ]);
  assert.equal(characteristicsOf({ features }, { features: false }, undefined, fresh().context), undefined);
  assert.equal(characteristicsOf({ features: [] }, {}, undefined, fresh().context), undefined);
});

test('las especificaciones: filas que pasan, en orden, dentro de los límites; las que nombra la configuración', () => {
  const { report, context } = fresh();
  const specs = [
    { name: 'Material', value: 'Fibra sintética' },
    { name: 'Norma', value: 'NORMA-SIN 1, NORMA-SIN 2' },
    { name: 'Nombre', value: 'Descripción' },
    { name: 'Talla', value: 'Chica, Mediana' },
    { name: 'Color', value: 'Gris' },
    { name: 'Otra fila', value: 'Fuera de la lista' },
    { name: 'Acabado', value: 'Elige una opción Gris Negro' },
    { name: 'material', value: 'Repetida' },
    { name: 'Peso', value: '' },
    { name: 'N'.repeat(60), value: 'Nombre de 60' },
    { name: 'N'.repeat(61), value: 'Nombre de 61' },
    { name: 'Valor', value: 'V'.repeat(200) },
    { name: 'Valor largo', value: 'V'.repeat(201) },
    { name: 'Resistencia', value: 'Calidad garantizada' },
  ];
  const settings = {
    normSpecs: ['Norma'], dropSpecs: ['Nombre'], variantSpecs: ['Talla', 'Color'], dropSpecValuesStartingWith: ['Elige una opción'],
    specNames: ['Material', 'Talla', 'Color', 'Acabado', 'material', 'Peso', 'N'.repeat(60), 'N'.repeat(61), 'Valor', 'Valor largo', 'Resistencia'],
  };
  const result = specificationsOf({ specs }, settings, new Set(['talla']), context);
  const ruleDrops = dropped(report).filter(line => line.includes('R-RULE-'));
  assert.equal(ruleDrops.length, 1);
  assert.match(ruleDrops[0], /^especificación · R-RULE-06, .* · 1$/);
  for (const key of [...report.dropped.keys()]) if (key.includes('R-RULE-')) report.dropped.delete(key);
  assert.deepEqual(result.norms, ['NORMA-SIN 1', 'NORMA-SIN 2']);
  assert.deepEqual(result.specifications, [
    { name: 'Material', value: 'Fibra sintética' }, { name: 'Color', value: 'Gris' },
    { name: 'N'.repeat(60), value: 'Nombre de 60' }, { name: 'Valor', value: 'V'.repeat(200) },
  ]);
  assert.deepEqual(dropped(report), [
    'especificación · va a las normas (fila de normas de la configuración) · 1',
    'especificación · fila que la configuración no muestra · 1',
    'especificación · la dicen las variantes · 1',
    'especificación · nombre de fila fuera de la lista de la marca · 1',
    'especificación · texto de un control del formulario · 1',
    'especificación · nombre de fila repetido · 1',
    'especificación · fila sin nombre o sin valor · 1',
    'especificación · nombre de más de 60 caracteres · 1',
    'especificación · valor de más de 200 caracteres · 1',
  ]);
});

test('las especificaciones: las primeras 24', () => {
  const { report, context } = fresh();
  const specs = Array.from({ length: 26 }, (_, i) => ({ name: `Fila sintética ${i + 1}`, value: `Valor ${i + 1}` }));
  const result = specificationsOf({ specs }, {}, new Set(), context);
  assert.equal(result.specifications.length, 24);
  assert.deepEqual(result.specifications.at(-1), { name: 'Fila sintética 24', value: 'Valor 24' });
  assert.deepEqual(dropped(report), ['especificación · más de 24 en la ficha · 2']);
  assert.equal(specificationsOf({ specs: [] }, {}, new Set(), fresh().context).specifications, undefined);
});

test('las normas: con una cifra, de 80 caracteres como máximo, que pasan, sin repetir, las primeras 12, con la página', () => {
  const { report, context } = fresh();
  const at80 = `NORMA-SIN ${'1'.repeat(70)}`;
  assert.equal(at80.length, 80);
  const norms = ['NORMA-SIN 1', 'NORMA', `${at80}1`, at80, 'norma-sin 1', 'NORMA-SIN 2 autorizada', ...Array.from({ length: 12 }, (_, i) => `NORMA-SIN ${i + 10}`)];
  const result = standardsOf({ norms }, ['NORMA-SIN 3'], URL, context);
  assert.equal(result.length, 12);
  assert.deepEqual(result.slice(0, 3), [{ text: 'NORMA-SIN 1', sourceUrl: URL }, { text: at80, sourceUrl: URL }, { text: 'NORMA-SIN 10', sourceUrl: URL }]);
  assert.deepEqual(dropped(report), [
    'norma · no lleva una cifra · 1',
    'norma · más de 80 caracteres · 1',
    'norma · norma repetida · 1',
    'norma · R-RULE-07, «oficial», «autorizado», distribuidor, sucursal o representante · 1',
    'norma · más de 12 en la ficha · 3',
  ]);
  // En una norma, una norma sí puede ir (R-RULE-04 no se aplica); en una característica no.
  assert.deepEqual(standardsOf({ norms: ['ANSI Z000.0-2099'] }, [], URL, fresh().context), [{ text: 'ANSI Z000.0-2099', sourceUrl: URL }]);
  const characteristic = fresh();
  assert.equal(characteristicsOf({ features: ['Cumple ANSI Z000.0-2099'] }, {}, undefined, characteristic.context), undefined);
  assert.match(dropped(characteristic.report)[0], /^característica · R-RULE-04/);
});

test('la ficha lleva sus bloques de texto en su orden, y el informe anota la reparación del título', async () => {
  const { transformRows } = await import('../scripts/importar/transformar.mjs');
  const catalog = await readJson('src/data/catalog.json');
  const result = transformRows({
    brand: { id: 'golden-eagle', name: 'Golden Eagle' }, registry, brands,
    rows: [{
      url: URL, fetchedAt: '2026-11-20T10:00:00Z', status: 200, title: 'Guante sintÃ©tico japonÃ©s', codes: [{ label: 'Código', value: 'SIN-1' }],
      categories: ['Guantes sintéticos'], summary: 'Frase sintética para ensayos.', features: ['Línea sintética'], specs: [{ name: 'Material', value: 'Fibra' }], norms: ['NORMA-SIN 1'],
    }],
    module: { settings: { approvedOn: '2026-11-23', modelLabels: ['Código'], categories: { 'Guantes sintéticos': { categoryIds: ['manos'] } } } },
    handWritten: { schemaVersion: 1, categories: catalog.categories, products: [] },
  });
  assert.deepEqual(result.stops, []);
  const [record] = result.records;
  assert.deepEqual(Object.keys(record), ['id', 'brandId', 'model', 'name', 'categoryIds', 'status', 'description', 'characteristics', 'specifications', 'standards', 'documents', 'source', 'approval']);
  assert.equal(record.name, 'Guante sintético japonés SIN-1');
  assert.deepEqual(result.report.repairs, [{ field: 'nombre', title: 'Guante sintético japonés', url: URL, before: 'Guante sintÃ©tico japonÃ©s', after: 'Guante sintético japonés' }]);
});

test('la voz del vendedor y las frases de venta se dejan fuera y se cuentan', () => {
  const { report, context } = fresh();
  const features = [
    'Nota: todos nuestros guantes sintéticos se usan en ensayos', 'Es el más vendido de la línea sintética', 'Visita la tienda en línea sintética',
    'Ofrecemos tallas sintéticas', 'El favorito de los ensayos sintéticos', 'Haz tu compra ahora mismo', 'Compra ya tu guante sintético',
    'Muy popular entre quienes hacen ensayos', '¿Busca los mejores guantes sintéticos? No busque más', 'Precio accesible para ensayos',
    // Lo que no es la voz del vendedor: palabras que terminan igual, disponibilidad y una línea con «en línea» de otro sentido.
    'Extremos reforzados de 150 gramos', 'Disponible en tallas sintéticas', 'Diseño para colocarse en línea', 'Mejor agarre en seco',
  ];
  const result = characteristicsOf({ features }, {}, undefined, context);
  assert.deepEqual(result, ['Extremos reforzados de 150 gramos', 'Disponible en tallas sintéticas', 'Diseño para colocarse en línea', 'Mejor agarre en seco']);
  assert.deepEqual(dropped(report), ['característica · voz del vendedor o frase de venta · 10']);
  // En la tabla y en la descripción, igual; la descripción se detiene antes de la frase.
  const table = fresh();
  assert.equal(specificationsOf({ specs: [{ name: 'Nota', value: 'Todos nuestros cinturones sintéticos son de prueba' }] }, {}, new Set(), table.context).specifications, undefined);
  assert.deepEqual(dropped(table.report), ['especificación · voz del vendedor o frase de venta · 1']);
  const text = describe({ summary: 'Guante sintético para ensayos. Es muy popular en nuestra tienda. Otra frase sintética.' });
  assert.equal(text.description, 'Guante sintético para ensayos.');
  assert.deepEqual(dropped(text.report), ['descripción · voz del vendedor o frase de venta · 1']);
});

test('las afirmaciones que no se pueden probar y lo que se pide aparte también son frases de venta', () => {
  const { report, context } = fresh();
  const features = [
    'El más rendidor de la línea sintética', 'Rendidor.', 'Rollo sintético de 50 m. Rendidor.', 'Guante sintético muy rendidor', 'Más medidas sintéticas sobre pedido', 'Forro sintético bajo pedido',
    'Único en el mercado con forro sintético', 'Es la única careta sintética del mercado con visor doble', 'Los guantes sintéticos más cómodos del mercado',
    'Líderes en protección sintética', 'Agarre sintético inigualable', 'Comodidad insuperable en ensayos', 'Un nivel incomparable de prueba',
    'Un diseño sintético revolucionario', 'Fibra sintética de excelente calidad', 'Calidad premium en la línea sintética', 'Lente sintético de máxima calidad',
    'Visor de la más alta calidad sintética', 'Armazón sintético con garantía de por vida', 'Garantía de 2 años en ensayos', 'Para quienes exigen lo mejor',
    'Número uno en ensayos sintéticos', 'Sellado sintético para garantía de hermeticidad',
    // Lo que no es una frase de venta: describir el rendimiento o el mercado.
    'Es cómodo y rendidor en ensayos', 'Excelente agarre en seco', 'Ideal para ensayos sintéticos', 'Producto sintético para el mercado industrial',
    'Disponible en tallas sintéticas',
  ];
  const result = characteristicsOf({ features }, {}, undefined, context);
  assert.deepEqual(result, ['Es cómodo y rendidor en ensayos', 'Excelente agarre en seco', 'Ideal para ensayos sintéticos', 'Producto sintético para el mercado industrial',
    'Disponible en tallas sintéticas']);
  // «Líderes en» y «Garantía de 2 años» los dejan fuera antes las reglas del sitio (R-RULE-06, R-RULE-26); las otras 21,
  // la voz del vendedor.
  assert.deepEqual(dropped(report).filter(line => line.includes('voz del vendedor')), ['característica · voz del vendedor o frase de venta · 21']);
  assert.equal(dropped(report).filter(line => /R-RULE-06|R-RULE-26/.test(line)).length, 2);
  const table = fresh();
  assert.equal(specificationsOf({ specs: [{ name: 'Nota', value: 'Más longitudes sintéticas sobre pedido' }] }, {}, new Set(), table.context).specifications, undefined);
  assert.deepEqual(dropped(table.report), ['especificación · voz del vendedor o frase de venta · 1']);
});

test('la calidad que no se puede probar, el más vendido, el preferido y cualquier garantía son frases de venta', () => {
  const { report, context } = fresh();
  const features = [
    'Guante sintético de primera calidad', 'Forro sintético de calidad superior', 'Número 1 en ventas sintéticas', 'Número uno de la línea sintética',
    'El preferido de los ensayos sintéticos', 'La preferida de quienes hacen ensayos', 'Con garantía contra defectos sintéticos', 'Tres años de garantía en ensayos',
    'Un año de garantía', 'Garantías sintéticas para ensayos', 'Cierre sintético para garantía hermética',
    // Lo que no es una frase de venta: una calidad que se describe, un número de serie, «preferidas» sin artículo delante.
    'Calidad de fibra sintética para ensayos', 'Número 1 de la serie sintética', 'Con las tallas preferidas de la línea sintética', 'Capa superior sintética',
  ];
  const result = characteristicsOf({ features }, {}, undefined, context);
  assert.deepEqual(result, ['Calidad de fibra sintética para ensayos', 'Número 1 de la serie sintética', 'Con las tallas preferidas de la línea sintética', 'Capa superior sintética']);
  assert.deepEqual(dropped(report), ['característica · voz del vendedor o frase de venta · 11']);
  // Una fila de la tabla que da una garantía, por su nombre o por su valor, también se deja fuera.
  const table = fresh();
  const rows = [{ name: 'Garantía', value: 'Dos años sintéticos' }, { name: 'Cobertura', value: 'Garantía sintética de dos años' }, { name: 'Peso', value: '200 g' }];
  assert.deepEqual(specificationsOf({ specs: rows }, {}, new Set(), table.context).specifications, [{ name: 'Peso', value: '200 g' }]);
  assert.deepEqual(dropped(table.report), ['especificación · voz del vendedor o frase de venta · 2']);
});

test('la alta calidad, el producto estrella, el top en ventas, el mejor precio, «pídelo ya», el producto más completo y lo que «garantiza» son frases de venta', () => {
  const { report, context } = fresh();
  const features = [
    'Fibra sintética de alta calidad', 'El producto estrella de la línea sintética', 'Productos estrella para ensayos', 'Top en ventas de la línea sintética',
    'Al mejor precio en ensayos', 'Los mejores precios sintéticos', '¡Pídelo ya para tus ensayos!', 'Pídela ya en talla sintética',
    'El producto más completo para ensayos', 'La careta más completa de la línea sintética', 'El forro sintético garantiza un ajuste firme',
    'Las costuras dobles garantizan hermeticidad sintética',
    // Lo que no es una frase de venta: una calidad que no se elogia, un juego completo, una palabra que solo empieza
    // igual. (Un precio, aunque no se elogie, se deja fuera: el sitio no habla de precios.)
    'Calidad del aire sintético en ensayos', 'Juego completo de piezas sintéticas', 'Más completo que el modelo sintético anterior',
    'Una estrella sintética en el visor', 'Talla grande para ensayos', 'Visor alto para la calidad del ensayo',
  ];
  const result = characteristicsOf({ features }, {}, undefined, context);
  assert.deepEqual(result, ['Calidad del aire sintético en ensayos', 'Juego completo de piezas sintéticas',
    'Más completo que el modelo sintético anterior', 'Una estrella sintética en el visor', 'Talla grande para ensayos', 'Visor alto para la calidad del ensayo']);
  assert.deepEqual(dropped(report), ['característica · voz del vendedor o frase de venta · 12']);
  for (const text of ['Garantiza un ajuste sintético', 'Lo garantizan las pruebas sintéticas', 'De ALTA CALIDAD sintética', 'PÍDELO YA', 'Precio unitario de la caja sintética']) assert.notEqual(sellerVoice(text), '', text);
});

test('un «<» o un «>» suelto al principio o al final de un texto es código de la página: el texto se deja fuera y se cuenta, sin recortarlo', () => {
  for (const code of ['> Guante sintético para ensayos', 'Guante sintético para ensayos>', '<Guante sintético', 'Guante sintético <', '<a', '>', 'Línea sintética >']) {
    assert.equal(hasPageCode(code), true, code);
  }
  // Una comparación con una cifra no es código: «>40 kN», «< 1 %», «< +15 %», «>± 2 mm»; ni un signo en medio del texto.
  for (const text of ['>40 kN sintéticos', '< 1 % sintético', '< +15 % en ensayos', '>± 2 mm sintéticos', 'Guante sintético 3 < 5 en ensayos', 'Rango sintético > 2 m en ensayos']) {
    assert.equal(hasPageCode(text), false, text);
  }
  const { report, context } = fresh();
  const result = characteristicsOf({ features: ['Línea sintética para ensayos>', '> Otra línea sintética', 'Línea sintética buena'] }, {}, undefined, context);
  assert.deepEqual(result, ['Línea sintética buena']);
  assert.deepEqual(dropped(report), ['característica · código de la página · 2']);
  const text = describe({ summary: '>Frase sintética para ensayos. Otra frase sintética para ensayos.' });
  assert.equal(text.description, undefined);
  assert.deepEqual(dropped(text.report), ['descripción · código de la página · 1']);
});

test('un texto que rompe dos reglas se cuenta una vez, bajo la primera, y las cuentas de cada campo suman', () => {
  const { report, context } = fresh();
  const at160 = `Sintético ${words(14)} sí`.padEnd(160, '.');
  const features = [
    'Línea sintética certificada ANSI de prueba', 'Línea sintética uno', `${at160}x`, 'Línea sintética uno', '', ...Array.from({ length: 9 }, (_, i) => `Línea sintética extra ${i + 1}`),
  ];
  const result = characteristicsOf({ features }, {}, undefined, context);
  assert.equal(result.length, 8);
  const lines = dropped(report);
  assert.equal(lines.length, 4, lines.join('\n'));
  assert.match(lines[0], /^característica · R-RULE-04, .* · 1$/);
  assert.deepEqual(lines.slice(1), [
    'característica · más de 160 caracteres · 1', 'característica · repite una frase de la descripción o una línea anterior · 1', 'característica · más de 8 en la ficha · 2',
  ]);
  // 13 líneas con texto (la vacía no cuenta): 8 escritas y 5 dejadas fuera.
  assert.deepEqual(report.tally.get('característica'), { read: 13, written: 8 });
  // Una fila de la tabla con caracteres rotos en el nombre y en el valor también cuenta una vez.
  const table = fresh();
  specificationsOf({ specs: [{ name: 'Material â€ roto', value: 'Fibra â€ rota' }, { name: 'Norma', value: 'NORMA-SIN 1, NORMA-SIN 1' }] }, { normSpecs: ['Norma'] }, new Set(), table.context);
  assert.deepEqual(dropped(table.report), ['especificación · caracteres rotos que no se pueden reparar · 1', 'especificación · va a las normas (fila de normas de la configuración) · 1']);
  assert.deepEqual(table.report.tally.get('especificación'), { read: 2, written: 0 });
  const norms = fresh();
  standardsOf({ norms: ['NORMA-SIN 1', 'norma-sin 1', 'NORMA'] }, ['NORMA-SIN 2'], URL, norms.context);
  assert.deepEqual(dropped(norms.report), ['norma · norma repetida · 1', 'norma · no lleva una cifra · 1']);
  assert.deepEqual(norms.report.tally.get('norma'), { read: 4, written: 2 });
});

test('la descripción no parte una frase después de una abreviatura, de unos puntos suspensivos ni de una pregunta que sigue', () => {
  // Una sola frase para el importador: no se corta en «No.», «p.», «...» ni «?».
  assert.deepEqual(sentencesOf('Use la careta sintética modelo No. 5 en ensayo. Segunda frase sintética.').map(sentence => sentence.text),
    ['Use la careta sintética modelo No. 5 en ensayo.', 'Segunda frase sintética.']);
  assert.deepEqual(sentencesOf('No apto p. Soldadura sintética. Otra frase.').map(sentence => sentence.text), ['No apto p. Soldadura sintética.', 'Otra frase.']);
  assert.deepEqual(sentencesOf('Apto para todo ensayo... Excepto la chispa. Otra frase.').map(sentence => sentence.text), ['Apto para todo ensayo... Excepto la chispa.', 'Otra frase.']);
  // «No.» está en la lista de las abreviaturas, y una pregunta seguida de una respuesta que niega no termina ahí.
  assert.deepEqual(sentencesOf('¿Apto para chispa sintética? No. Otra frase.').map(sentence => sentence.text), ['¿Apto para chispa sintética? No. Otra frase.']);
  assert.deepEqual(sentencesOf('¿Apto para chispa sintética? Nunca. Otra frase.').map(sentence => sentence.text), ['¿Apto para chispa sintética? Nunca.', 'Otra frase.']);
  // Una frase que la página partió en dos líneas sigue en la siguiente: después de una coma, de «:» o de «de», «y»…
  assert.deepEqual(sentencesOf('Soporta una carga sintética de\n3.5 toneladas de ensayo.\nOtra frase.').map(sentence => sentence.text),
    ['Soporta una carga sintética de 3.5 toneladas de ensayo.', 'Otra frase.']);
  assert.equal(describe({ summary: 'Fibra sintética de ensayo con 90% de lana y\n10% de nada. Otra frase sintética.' }).description, 'Fibra sintética de ensayo con 90% de lana y 10% de nada. Otra frase sintética.');
});

test('las líneas de las características que la página partió a media frase son una sola característica, leída una vez', () => {
  const { report, context } = fresh();
  const features = ['Guante sintético que no', 'es apto para soldadura sintética.', 'Línea sintética aparte', 'Soporta una carga de', '3.5 toneladas sintéticas', 'Otra línea sintética'];
  assert.deepEqual(characteristicsOf({ features }, {}, undefined, context),
    ['Guante sintético que no es apto para soldadura sintética.', 'Línea sintética aparte', 'Soporta una carga de 3.5 toneladas sintéticas', 'Otra línea sintética']);
  assert.deepEqual(report.tally.get('característica'), { read: 4, written: 4 });
  // Después de una palabra cualquiera, la línea que empieza con minúscula sigue la frase; la que empieza con mayúscula es
  // otra línea de la lista.
  const lower = fresh();
  assert.deepEqual(characteristicsOf({ features: ['Guante sintético que no es', 'apto para soldadura sintética.'] }, {}, undefined, lower.context),
    ['Guante sintético que no es apto para soldadura sintética.']);
  const limit = fresh();
  assert.deepEqual(characteristicsOf({ features: ['Guante sintético que no es', 'Apto para soldadura sintética.'] }, {}, undefined, limit.context),
    ['Guante sintético que no es', 'Apto para soldadura sintética.']);
  // Una línea vacía o una con caracteres rotos que no se reparan corta: lo de antes y lo de después no se unen.
  const cut = fresh();
  assert.deepEqual(characteristicsOf({ features: ['Guante sintético de', 'Comillas â€ sueltas', 'nitrilo sintético', 'Guante sintético de', '', 'nitrilo sintético'] }, {}, undefined, cut.context),
    ['Guante sintético de', 'nitrilo sintético']);
  assert.deepEqual(dropped(cut.report), ['característica · caracteres rotos que no se pueden reparar · 1', 'característica · repite una frase de la descripción o una línea anterior · 2']);
  assert.deepEqual(cut.report.tally.get('característica'), { read: 5, written: 2 });
  // Una característica que repite la descripción se reconoce también partida en una abreviatura.
  const repeated = fresh();
  assert.equal(characteristicsOf({ features: ['Fibra de pvc.', 'Sin partes sintéticas.'] }, {}, 'Fibra de pvc. Sin partes sintéticas.', repeated.context), undefined);
});

test('un texto que la configuración dice roto en la página (brokenTexts, por su huella) se deja fuera entero y se cuenta, solo en los productos que nombra', () => {
  const brokenLine = 'Chaleco sintético 2/ciere pegado.';
  const sha256 = createHash('sha256').update(brokenLine, 'utf8').digest('hex');
  const settings = { brokenTexts: [{ sha256, products: ['SIN-1', 'https://fabricante-sintetico.invalid/p/2'], reason: 'Una línea sintética con una palabra rota.' }] };
  assert.deepEqual([...brokenTextsFor(settings, 'SIN-1', 'https://fabricante-sintetico.invalid/p/1')], [sha256]);
  assert.deepEqual([...brokenTextsFor(settings, 'SIN-2', 'https://fabricante-sintetico.invalid/p/2')], [sha256]);
  assert.deepEqual([...brokenTextsFor(settings, 'SIN-3', 'https://fabricante-sintetico.invalid/p/3')], []);
  const row = { summary: `${brokenLine}\nSegunda frase sintética.`, features: [brokenLine, 'Línea sintética que sí va.'] };
  const run = brokenTexts => {
    const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
    const context = textContext({ report, leaks, title: 'Producto sintético', url: URL, brokenTexts });
    const description = descriptionOf(row, {}, context);
    return { description, characteristics: characteristicsOf(row, {}, description, context), report };
  };
  // Del producto que nombra: la descripción se detiene antes (no pega la frase de después) y la línea se deja fuera.
  const mine = run(brokenTextsFor(settings, 'SIN-1', 'https://fabricante-sintetico.invalid/p/1'));
  assert.equal(mine.description, undefined);
  assert.deepEqual(mine.characteristics, ['Línea sintética que sí va.']);
  assert.deepEqual(dropped(mine.report), ['descripción · texto roto en la página del fabricante (brokenTexts) · 1', 'característica · texto roto en la página del fabricante (brokenTexts) · 1']);
  // Otro producto con el mismo texto lo conserva.
  const other = run(brokenTextsFor(settings, 'SIN-3', 'https://fabricante-sintetico.invalid/p/3'));
  assert.equal(other.description, `${brokenLine} Segunda frase sintética.`);
  assert.deepEqual(dropped(other.report), ['característica · repite una frase de la descripción o una línea anterior · 1']);
  // La misma línea como valor de una fila de la tabla: también se deja fuera.
  const table = (() => {
    const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
    const context = textContext({ report, leaks, title: 'Producto sintético', url: URL, brokenTexts: brokenTextsFor(settings, 'SIN-1', URL) });
    return { result: specificationsOf({ specs: [{ name: 'Uso', value: brokenLine }, { name: 'Peso', value: '200 g' }] }, {}, new Set(), context), report };
  })();
  assert.deepEqual(table.result.specifications, [{ name: 'Peso', value: '200 g' }]);
  assert.deepEqual(dropped(table.report), ['especificación · texto roto en la página del fabricante (brokenTexts) · 1']);
});

test('«garantizado», «garantizada», «garantizados», «garantizadas» y «garantizar» son una garantía, como «garantiza»: el texto se deja fuera', () => {
  for (const text of ['Calidad sintética garantizada', 'Ajuste sintético garantizado', 'Ensayos sintéticos garantizados', 'Costuras sintéticas garantizadas',
    'Para garantizar el ajuste sintético', 'GARANTIZAR EL AJUSTE SINTÉTICO', 'Ajuste sintético GARANTIZADO']) {
    assert.notEqual(sellerVoice(text), '', text);
    const { report, context } = fresh();
    assert.equal(characteristicsOf({ features: [text] }, {}, undefined, context), undefined, text);
    assert.equal(dropped(report).length, 1, text);
  }
  // Una palabra que solo empieza igual no es una garantía.
  for (const text of ['Garantizadora sintética de ensayo', 'Garantizarla en ensayo']) assert.equal(sellerVoice(text), '', text);
});

test('un texto con «100 %» que no es la composición de la lista del escáner se deja fuera y se anota con el código del producto', () => {
  const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
  const context = textContext({ report, leaks, title: 'Guante sintético', url: URL, code: 'SIN-7' });
  const features = ['Guante sintético 100% hipoalergénico.', 'Guante sintético de 100% algodón.', 'Línea sintética sana.'];
  assert.deepEqual(characteristicsOf({ features }, {}, undefined, context), ['Guante sintético de 100% algodón.', 'Línea sintética sana.']);
  assert.deepEqual(report.composition, [{ code: 'SIN-7', title: 'Guante sintético', url: URL, field: 'característica', text: 'Guante sintético 100% hipoalergénico.' }]);
  // Una certificación sin «100 %» se deja fuera bajo la misma regla, pero no es una composición.
  const other = fresh();
  characteristicsOf({ features: ['Guante sintético certificado.'] }, {}, undefined, other.context);
  assert.equal(other.report.composition, undefined);
});

test('brokenTexts nombra un producto por su código sin distinguir mayúsculas ni acentos, como los demás ajustes', () => {
  const sha256 = createHash('sha256').update('Chaleco sintético 2/ciere pegado.', 'utf8').digest('hex');
  const settings = { brokenTexts: [{ sha256, products: ['sin-100'], reason: 'Una línea sintética con una palabra rota.' }] };
  assert.deepEqual([...brokenTextsFor(settings, 'SIN-100', 'https://fabricante-sintetico.invalid/p/100')], [sha256]);
  assert.deepEqual([...brokenTextsFor(settings, undefined, 'https://fabricante-sintetico.invalid/p/100')], []);
});

test('una línea que empieza con minúscula después de una que no termina su frase sigue esa frase: no es una característica sola', () => {
  assert.deepEqual(characteristicsOf({ features: ['Las perforaciones sintéticas no afectan su', 'flotabilidad sintética.', 'Puño tejido sintético'] }, {}, undefined, fresh().context),
    ['Las perforaciones sintéticas no afectan su flotabilidad sintética.', 'Puño tejido sintético']);
  assert.deepEqual(characteristicsOf({ features: ['Guante sintético resistente a la', 'Abrasión sintética', 'Puño tejido sintético'] }, {}, undefined, fresh().context),
    ['Guante sintético resistente a la Abrasión sintética', 'Puño tejido sintético']);
  assert.deepEqual(characteristicsOf({ features: ['Palma lisa sintética', 'Puño tejido sintético'] }, {}, undefined, fresh().context),
    ['Palma lisa sintética', 'Puño tejido sintético']);
  // Después de una frase terminada, una minúscula no une.
  assert.deepEqual(characteristicsOf({ features: ['Palma lisa sintética.', 'puño tejido sintético.'] }, {}, undefined, fresh().context),
    ['Palma lisa sintética.', 'puño tejido sintético.']);
});

test('las abreviaturas se leen como las escribe la página; una pregunta sigue solo en una respuesta que niega; una línea rota en medio de un grupo lo rompe entero', () => {
  // «Ref.» y «p.» están en la lista; «REF.» y «P.» no: antes de una mayúscula terminan la frase.
  assert.deepEqual(sentencesOf('Código sintético Ref. Otra parte sintética.').map(sentence => sentence.text), ['Código sintético Ref. Otra parte sintética.']);
  assert.deepEqual(sentencesOf('Código sintético REF. Otra frase sintética.').map(sentence => sentence.text), ['Código sintético REF.', 'Otra frase sintética.']);
  assert.deepEqual(sentencesOf('Guante sintético talla P. Otra frase sintética.').map(sentence => sentence.text), ['Guante sintético talla P.', 'Otra frase sintética.']);
  // Después de una línea que termina en «?», solo una respuesta que empieza con una negación sigue en ella.
  assert.equal(continuesLine('¿Apto para chispa sintética?', 'No.'), true);
  assert.equal(continuesLine('¿Apto para chispa sintética?', 'Guante sintético de ensayo.'), false);
  assert.equal(continuesLine('¿Apto para chispa sintética?', 'apto para ensayo.'), false);
  // lowercaseJoins: false quita solo la unión por la minúscula.
  assert.equal(continuesLine('Guante sintético gris', 'puño de ensayo'), true);
  assert.equal(continuesLine('Guante sintético gris', 'puño de ensayo', [], { lowercaseJoins: false }), false);
  assert.equal(continuesLine('Guante sintético de', 'puño de ensayo', [], { lowercaseJoins: false }), true);
  assert.deepEqual(sentencesOf('Frase sintética de ensayo\notra línea sintética.', undefined, { lowercaseJoins: false }).map(sentence => sentence.text), ['Frase sintética de ensayo', 'otra línea sintética.']);
  assert.deepEqual(sentencesOf('Frase sintética de ensayo\notra línea sintética.').map(sentence => sentence.text), ['Frase sintética de ensayo otra línea sintética.']);
  // Una línea rota unida como segunda línea de un grupo rompe el grupo entero.
  const broken = line => line === 'nitrilo sintético roto';
  assert.deepEqual(lineGroups(['Guante sintético de', 'nitrilo sintético roto', 'Otra línea sintética'], broken).map(group => [group.text, group.broken]),
    [['Guante sintético de nitrilo sintético roto', true], ['Otra línea sintética', false]]);
  assert.deepEqual(lineGroups(['Guante sintético partido', 'en la línea sintética rota'], line => line === 'en la línea sintética rota').map(group => group.broken), [true]);
});

test('con englishPages, en una página en inglés se dejan fuera también las líneas cortas; la norma y el nombre quedan', async () => {
  const { transformRows } = await import('../scripts/importar/transformar.mjs');
  const catalog = await readJson('src/data/catalog.json');
  // Dos páginas sintéticas con las mismas líneas cortas: una con el resumen en inglés y otra con el resumen en español.
  const shortLines = { features: ['Large synthetic frame', 'Synthetic side shields'], specs: [{ name: 'Frame Color', value: 'Gray' }], norms: ['NORMA-SIN 1'] };
  const row = (n, summary, description = []) => ({
    url: `https://www.goldeneagle.com.mx/producto-sintetico/?p=${n}`, fetchedAt: '2026-11-20T10:00:00Z', status: 200, title: `Lente sintético ${n}`,
    codes: [{ label: 'Código', value: `SIN-${n}` }], categories: ['Lentes sintéticos'], summary, description, ...shortLines,
  });
  const run = englishPages => transformRows({
    brand: { id: 'golden-eagle', name: 'Golden Eagle' }, registry, brands,
    rows: [
      row(1, 'A synthetic lens that is made for the lab and is worn with the frame on.'),
      row(2, 'Lente sintético para ensayos de laboratorio.'),
      // Sin resumen: lo dice el primer párrafo de la descripción.
      row(3, '', ['A synthetic lens that is made for the lab and is worn with the frame on.']),
    ],
    module: { settings: { approvedOn: '2026-11-23', modelLabels: ['Código'], categories: { 'Lentes sintéticos': { categoryIds: ['ojos-y-cara'] } }, ...(englishPages !== undefined && { englishPages }) } },
    handWritten: { schemaVersion: 1, categories: catalog.categories, products: [] },
  });
  const withSetting = run(true);
  assert.deepEqual(withSetting.stops, []);
  const [english, spanish, fromParagraph] = withSetting.records;
  assert.equal(fromParagraph.characteristics, undefined);
  assert.equal(english.name, 'Lente sintético 1 SIN-1');
  assert.equal(english.description, undefined);
  assert.equal(english.characteristics, undefined);
  assert.equal(english.specifications, undefined);
  assert.deepEqual(english.standards, [{ text: 'NORMA-SIN 1', sourceUrl: 'https://www.goldeneagle.com.mx/producto-sintetico/?p=1' }]);
  // En la página en español, las mismas líneas cortas quedan.
  assert.equal(spanish.description, 'Lente sintético para ensayos de laboratorio.');
  assert.deepEqual(spanish.characteristics, ['Large synthetic frame', 'Synthetic side shields']);
  assert.deepEqual(spanish.specifications, [{ name: 'Frame Color', value: 'Gray' }]);
  assert.deepEqual(dropped(withSetting.report).filter(line => line.includes('inglés')), [
    'descripción · en inglés (la página está en inglés) · 2',
    'característica · en inglés (la página está en inglés) · 4',
    'especificación · en inglés (la página está en inglés) · 2',
  ]);
  // Sin la clave, una línea corta no se puede decir en inglés y queda; el resumen largo se deja fuera como siempre.
  const without = run(undefined);
  assert.deepEqual(without.records[0].characteristics, ['Large synthetic frame', 'Synthetic side shields']);
  assert.equal(without.records[0].description, undefined);
  assert.deepEqual(dropped(without.report).filter(line => line.includes('inglés')), ['descripción · en inglés · 2']);
});

test('una línea rota (brokenTexts) después de donde se detiene la descripción se cuenta igual, una vez', () => {
  const brokenLine = 'Chaleco sintético 2/ciere pegado.';
  const brokenTexts = new Set([createHash('sha256').update(brokenLine, 'utf8').digest('hex')]);
  const run = summary => {
    const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
    const context = textContext({ report, leaks, title: 'Producto sintético', url: URL, brokenTexts });
    return { description: descriptionOf({ summary, description: [] }, {}, context), report };
  };
  // La descripción se detiene en la primera línea (la siguiente no sigue su frase): la línea rota de después se cuenta.
  const after = run(`Primera frase sintética.\n${brokenLine}\nTercera frase sintética.`);
  assert.equal(after.description, 'Primera frase sintética.');
  assert.deepEqual(dropped(after.report), ['descripción · texto roto en la página del fabricante (brokenTexts) · 1']);
  // Detenida antes por otra regla: esa frase se cuenta con su regla y la línea rota, con la suya.
  const otherRule = run(`Frase sintética sin terminar\n\n${brokenLine}`);
  assert.equal(otherRule.description, undefined);
  assert.deepEqual(dropped(otherRule.report), ['descripción · frase sin terminar · 1', 'descripción · texto roto en la página del fabricante (brokenTexts) · 1']);
  // Detenida en la línea rota misma: se cuenta una sola vez.
  const at = run(`${brokenLine}\nSegunda frase sintética.`);
  assert.equal(at.description, undefined);
  assert.deepEqual(dropped(at.report), ['descripción · texto roto en la página del fabricante (brokenTexts) · 1']);
});

test('«adquirir en línea», «comprar en línea» y «pedir en línea» son la voz de la tienda: el texto se deja fuera', () => {
  for (const text of ['Puedes adquirir en línea el guante sintético para ensayos.', 'Se puede comprar en linea el guante sintético.', 'Para pedir en línea el guante sintético.', 'ADQUIRIR EN LÍNEA EL GUANTE SINTÉTICO']) {
    assert.notEqual(sellerVoice(text), '', text);
  }
  // Lo que no es la voz de la tienda: «en línea» con otro sentido.
  for (const text of ['Costuras sintéticas en línea recta.', 'Adquiere rigidez en línea con el puño sintético.']) assert.equal(sellerVoice(text), '', text);
});

test('una descripción o una característica que nombra otro código de lo bajado de la marca se deja fuera entera', () => {
  const rows = [
    { codes: [{ label: 'Código', value: 'SIN-100' }], variants: [{ code: 'SIN-100-CH' }, { code: 'SIN-100-GR' }] },
    { codes: [{ label: 'Código', value: 'SIN-200' }] },
    { codes: [{ label: 'Código', value: 'AB12/CD' }, { label: 'Otro', value: '7788' }, { label: 'Nombre', value: 'Línea Sintética 4' }, { label: 'Corto', value: 'Z9' }] },
  ];
  const finder = otherModelsOf(rows);
  const mine = finder(rows[0], 'SIN-100');
  // El suyo y el de sus variantes no cuentan; el principio del suyo antes de un guion, tampoco.
  for (const text of ['Guante sintético SIN-100 para ensayos.', 'Talla chica: sin-100-ch.', 'Familia SIN de ensayo.', 'Guante sintético para ensayos.']) assert.equal(mine(text), '', text);
  assert.equal(finder({ codes: [{ value: 'SIN-200-XL' }] })('Familia SIN-200 de ensayo.'), '');
  // El de otro producto, como palabra entera, sin distinguir mayúsculas, también a un lado de «/».
  assert.equal(mine('Guante sintético, modelo SIN-200, para ensayos.'), 'SIN-200');
  assert.equal(mine('Repuesto sin-200 de ensayo'), 'SIN-200');
  assert.equal(mine('Lente sintético AB12/CD de ensayo'), 'AB12/CD');
  assert.equal(mine('Caja sintética de 7788 piezas'), '7788');
  // Lo que no es palabra entera, lo que no es un código que se pueda buscar (con espacios, sin cifra o de menos de tres
  // caracteres) y lo que no está en lo bajado no cuenta.
  for (const text of ['Guante SIN-2000 de ensayo', 'Guante XSIN-200 de ensayo', 'Guante SIN-200-B de ensayo', 'Línea Sintética 4 de ensayo', 'Talla Z9 de ensayo', 'Caja de 778 piezas', 'modelo SIN-300']) assert.equal(mine(text), '', text);
  // Con modelWords, el código que el texto presenta con esa palabra, aunque no esté en lo bajado.
  const words = otherModelsOf(rows, { modelWords: ['modelo'] })(rows[0], 'SIN-100');
  assert.equal(words('Guante sintético, modelo SIN-300, para ensayos.'), 'SIN-300');
  assert.equal(words('Guante sintético Modelo SIN-AB de ensayo.'), 'SIN-AB');
  for (const text of ['Guante sintético modelo SIN-100 de ensayo.', 'Guante sintético, modelo SIN, de ensayo.', 'Un modelo de ensayo sintético.', 'Un modelo Guante sintético.', 'Guante sintético SIN-300 de ensayo.']) assert.equal(words(text), '', text);

  // En la ficha: la descripción entera se deja fuera; de las características, solo la que lo nombra.
  const { report, context } = fresh();
  const withFinder = textContext({ report, leaks, title: 'Producto sintético', url: URL, otherModel: mine });
  const description = 'Guante sintético para ensayos de taller. Es como el modelo SIN-200 de la misma línea.';
  assert.equal(descriptionOf({ summary: description, description: [] }, {}, withFinder), undefined);
  assert.deepEqual(characteristicsOf({ features: ['Puño sintético tejido', 'Igual que SIN-200', 'Palma sintética lisa'] }, {}, undefined, withFinder), ['Puño sintético tejido', 'Palma sintética lisa']);
  assert.deepEqual(dropped(report), ['descripción · nombra otro modelo · 1', 'característica · nombra otro modelo · 1']);
  // Sin la función, el mismo texto pasa.
  assert.equal(descriptionOf({ summary: description, description: [] }, {}, context), description);
});

test('un texto que la configuración dice en inglés (englishTexts, por su huella) se deja fuera entero, en los productos que nombra o en todos', () => {
  const hash = text => createHash('sha256').update(text, 'utf8').digest('hex');
  const feature = 'Synthetic glove for the test bench';
  const value = 'Taller sintético; Synthetic bench';
  const settings = { englishTexts: [
    { sha256: hash(feature), reason: 'Una característica sintética en inglés.' },
    { sha256: hash(value), products: ['SIN-1', 'https://fabricante-sintetico.invalid/p/2'], reason: 'Un valor sintético con un elemento en inglés.' },
  ] };
  // Sin products, la entrada vale para todos los productos; con products, solo para los que nombra, por código o por página.
  assert.deepEqual([...englishTextsFor(settings, 'SIN-1', 'https://fabricante-sintetico.invalid/p/1')].sort(), [hash(feature), hash(value)].sort());
  assert.deepEqual([...englishTextsFor(settings, 'SIN-2', 'https://fabricante-sintetico.invalid/p/2')].sort(), [hash(feature), hash(value)].sort());
  assert.deepEqual([...englishTextsFor(settings, 'SIN-3', 'https://fabricante-sintetico.invalid/p/3')], [hash(feature)]);
  assert.deepEqual([...englishTextsFor({}, 'SIN-1', URL)], []);
  const run = englishTexts => {
    const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
    const context = textContext({ report, leaks, title: 'Producto sintético', url: URL, englishTexts });
    const row = { summary: 'Guante sintético para la prueba de banco.', features: [feature, 'Línea sintética que sí va.'], specs: [{ name: 'Uso', value }, { name: 'Peso', value: '200 g' }] };
    const description = descriptionOf(row, {}, context);
    return { description, characteristics: characteristicsOf(row, {}, description, context), specifications: specificationsOf(row, {}, new Set(), context).specifications, report };
  };
  const mine = run(englishTextsFor(settings, 'SIN-1', URL));
  assert.equal(mine.description, 'Guante sintético para la prueba de banco.');
  assert.deepEqual(mine.characteristics, ['Línea sintética que sí va.']);
  assert.deepEqual(mine.specifications, [{ name: 'Peso', value: '200 g' }]);
  assert.deepEqual(dropped(mine.report), ['característica · en inglés (englishTexts) · 1', 'especificación · en inglés (englishTexts) · 1']);
  // Se anota qué huellas dejaron fuera algo, una vez cada una.
  assert.deepEqual([...mine.report.englishTextsUsed].sort(), [hash(feature), hash(value)].sort());
  // Otro producto: la característica se deja fuera (la entrada no nombra productos), el valor queda.
  const other = run(englishTextsFor(settings, 'SIN-3', URL));
  assert.deepEqual(other.characteristics, ['Línea sintética que sí va.']);
  assert.deepEqual(other.specifications, [{ name: 'Uso', value }, { name: 'Peso', value: '200 g' }]);
  assert.deepEqual(other.report.englishTextsUsed, [hash(feature)]);
  // Sin la configuración, los dos textos se publican: la prueba común del inglés no los ve.
  const none = run(new Set());
  assert.deepEqual(none.characteristics, [feature, 'Línea sintética que sí va.']);
  assert.equal(none.report.englishTextsUsed, undefined);
});

test('una página es en inglés por su resumen o por el primer párrafo de su descripción; un párrafo de después no la vuelve inglesa', () => {
  const english = 'The synthetic glove is made for the bench and for the test of your hands.';
  const spanish = 'El guante sintético es para el banco de pruebas y para las manos del ensayo.';
  assert.equal(englishPage({ summary: english, description: [spanish] }), true);
  assert.equal(englishPage({ summary: '', description: [english, spanish] }), true);
  assert.equal(englishPage({ summary: '', description: english }), true);
  // El segundo párrafo en inglés no decide: la página no es en inglés.
  assert.equal(englishPage({ summary: spanish, description: [spanish, english] }), false);
  assert.equal(englishPage({ summary: '', description: [spanish, english, english] }), false);
});

test('con englishPages, la página en inglés se decide con lo bajado, no con la fila que devuelve el lector', async () => {
  const { transformRows } = await import('../scripts/importar/transformar.mjs');
  const catalog = await readJson('src/data/catalog.json');
  const page = {
    url: 'https://www.goldeneagle.com.mx/producto-sintetico/?p=1', fetchedAt: '2026-11-20T10:00:00Z', status: 200, title: 'Lente sintético 1',
    codes: [{ label: 'Código', value: 'SIN-1' }], categories: ['Lentes sintéticos'],
    summary: 'The synthetic lens is made for the bench and for the test of your eyes.', description: [], features: ['Armazón sintético gris'],
  };
  const run = reader => transformRows({
    brand: { id: 'golden-eagle', name: 'Golden Eagle' }, registry, brands, rows: [page],
    module: { settings: { approvedOn: '2026-11-23', modelLabels: ['Código'], categories: { 'Lentes sintéticos': { categoryIds: ['ojos-y-cara'] } }, englishPages: true }, ...(reader && { reader }) },
    handWritten: { schemaVersion: 1, categories: catalog.categories, products: [] },
  });
  // El lector quita el resumen en inglés: la página sigue siendo en inglés, y la línea corta se deja fuera.
  const withReader = run(row => ({ ...row, summary: '' }));
  assert.deepEqual(withReader.stops, []);
  assert.equal(withReader.records[0].characteristics, undefined);
  assert.deepEqual(dropped(withReader.report).filter(line => line.startsWith('característica')), ['característica · en inglés (la página está en inglés) · 1']);
});

test('después de donde se detiene la descripción, cada línea rota (brokenTexts) se cuenta, no solo la primera', () => {
  const lines = ['Chaleco sintético 2/ciere pegado.', 'Chaleco sintético 3/ciere pegado.'];
  const brokenTexts = new Set(lines.map(line => createHash('sha256').update(line, 'utf8').digest('hex')));
  const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
  const context = textContext({ report, leaks, title: 'Producto sintético', url: URL, brokenTexts });
  const description = descriptionOf({ summary: `Primera frase sintética.\n\n${lines[0]}\n\n${lines[1]}`, description: [] }, {}, context);
  assert.equal(description, 'Primera frase sintética.');
  assert.deepEqual(dropped(report), ['descripción · texto roto en la página del fabricante (brokenTexts) · 2']);
});

test('«nombra otro modelo»: cada lado de una palabra con «/» es un código que se busca, y el código de otro producto en uno de los lados la nombra', () => {
  const rows = [{ codes: [{ label: 'Código', value: 'SIN-100' }] }, { codes: [{ label: 'Código', value: 'SIN-200' }] }];
  const mine = otherModelsOf(rows)(rows[0], 'SIN-100');
  // La palabra entera («SIN-200/AZ», «XL/SIN-200») no es un código de lo bajado: lo es uno de sus lados.
  assert.equal(mine('Repuesto sintético SIN-200/AZ de ensayo.'), 'SIN-200');
  assert.equal(mine('Repuesto sintético XL/SIN-200 de ensayo.'), 'SIN-200');
  // El lado que es el suyo no cuenta; un lado que no es un código de lo bajado, tampoco.
  assert.equal(mine('Repuesto sintético SIN-100/AZ de ensayo.'), '');
  assert.equal(mine('Repuesto sintético SIN-300/AZ de ensayo.'), '');
});

test('«nombra otro modelo»: los códigos salen solo de los campos de código de lo bajado, nunca del texto libre de una fila', () => {
  // Una palabra con forma de código en el título, el resumen, la descripción, las características, la tabla, las normas,
  // las etiquetas de variante o los documentos de otro producto no es un código: solo `codes` y los códigos de las variantes.
  const free = 'SIN-777';
  const rows = [
    { codes: [{ label: 'Código', value: 'SIN-100' }] },
    {
      title: `Guante sintético ${free}`, codes: [{ label: 'Código', value: 'SIN-200' }], summary: `Resumen sintético ${free} de ensayo.`,
      description: [`Párrafo sintético ${free} de ensayo.`], features: [`Línea sintética ${free}`], specs: [{ name: 'Modelo', value: free }],
      norms: [`NORMA ${free}`], variants: [{ label: free, code: 'SIN-200-CH' }], documents: [{ label: free, url: 'https://fabricante-sintetico.invalid/f.pdf' }],
    },
  ];
  const mine = otherModelsOf(rows)(rows[0], 'SIN-100');
  assert.equal(mine(`Guante sintético compatible con ${free}.`), '');
  // Los de los campos de código de esa misma fila, sí.
  assert.equal(mine('Guante sintético compatible con SIN-200.'), 'SIN-200');
  assert.equal(mine('Talla sintética SIN-200-CH de ensayo.'), 'SIN-200-CH');
});

test('el dinero en la voz del vendedor: «precio», «costo», «presupuesto», «dinero» y «asequible», también en plural, dejan fuera el texto entero', () => {
  for (const text of ['Guante sintético con un precio que se adapta al ensayo.', 'Bajo COSTO de propiedad en la prueba sintética.', 'Menor costo de servicio sintético',
    'Los precios del ensayo sintético', 'Ideal para cualquier presupuesto sintético.', 'Sin presupuestos de prueba', 'No necesita gastar dinero en baterías sintéticas.',
    'Para ahorrar dinero en el ensayo sintético', 'Costos sintéticos bajos', 'Un PRECIO sintético',
    'Dinero sintético de utilería', 'Vale su DINERO en la prueba sintética', 'Dineros sintéticos de la utilería', 'Sin DINEROS de prueba', 'Una opción asequible para el ensayo sintético', 'Guantes sintéticos asequibles', 'Equipo sintético ASEQUIBLE']) {
    assert.notEqual(sellerVoice(text), '', text);
    const { report, context } = fresh();
    assert.equal(characteristicsOf({ features: [text] }, {}, undefined, context), undefined, text);
    assert.equal(dropped(report).length, 1, text);
  }
  // Como palabras: una palabra que solo empieza igual no cuenta. «Económico» tampoco: en estos catálogos nombra un peso o
  // un grado del producto. Ni lo que habla de ahorrar otra cosa que dinero.
  for (const text of ['Restricciones presupuestarias del ensayo sintético', 'Preciosa costura sintética', 'Costosa prueba sintética', 'Costeño sintético',
    'Gastar energía sintética', 'Preciso ajuste sintético', 'Dinerario sintético', 'Inasequibles pruebas sintéticas',
    'Peso económico del guante sintético', 'Grado ECONÓMICO sintético', 'Ahorra tiempo en el ensayo sintético']) assert.equal(sellerVoice(text), '', text);
});
