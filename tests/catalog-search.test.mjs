import test from 'node:test';
import assert from 'node:assert/strict';
import { displayQuery, isActiveQuery, matchesSearchText, MAX_QUERY_LENGTH, queryTokens, resultSummary, resultSummaryParts, seeResultsLabel } from '../src/lib/search.mjs';
import { cleanQuery } from '../src/lib/text.mjs';

test('resultSummary sin búsqueda: conteo de productos con el plural correcto', () => {
  assert.equal(resultSummary(10), '10 productos');
  assert.equal(resultSummary(1), '1 producto');
  assert.equal(resultSummary(0), '0 productos');
  assert.equal(resultSummary(2, ''), '2 productos');
});

test('seeResultsLabel: el botón que lleva de los filtros a los resultados, con el plural y la coma de los miles', () => {
  assert.equal(seeResultsLabel(154), 'Ver 154 resultados');
  assert.equal(seeResultsLabel(1), 'Ver 1 resultado');
  assert.equal(seeResultsLabel(0), 'Ver 0 resultados');
  assert.equal(seeResultsLabel(1234), 'Ver 1,234 resultados');
});

test('resultSummary y resultSummaryParts: desde 1,000 el número lleva la coma de los miles, en cada frase', () => {
  assert.equal(resultSummary(999), '999 productos');
  assert.equal(resultSummary(1000), '1,000 productos');
  assert.equal(resultSummary(1996), '1,996 productos');
  assert.equal(resultSummary(1996, '', { filtered: true }), '1,996 productos con filtros');
  assert.equal(resultSummary(1234, 'guante'), '1,234 resultados para “guante”');
  assert.equal(resultSummary(12000, 'guante', { filtered: true }), '12,000 resultados para “guante” con filtros');
  assert.deepEqual(resultSummaryParts(1996, 'casco'), { lead: '1,996 resultados para “', term: 'casco', end: '”' });
  assert.deepEqual(resultSummaryParts(1001), { lead: '1,001 productos', term: '', end: '' });
});

test('resultSummary con búsqueda: resultados y consulta entre comillas tipográficas', () => {
  assert.equal(resultSummary(3, 'guante'), '3 resultados para “guante”');
  assert.equal(resultSummary(1, 'guante'), '1 resultado para “guante”');
  assert.equal(resultSummary(0, 'zzz'), '0 resultados para “zzz”');
});

test('resultSummary muestra la consulta tal como se escribió, con los espacios limpios', () => {
  assert.equal(resultSummary(2, '  Protección   de  MANOS '), '2 resultados para “Protección de MANOS”');
  assert.equal(resultSummary(0, '<img src=x onerror=alert(1)>'), '0 resultados para “<img src=x onerror=alert(1)>”');
  assert.equal(resultSummary(0, '"comillas" & más'), '0 resultados para “"comillas" & más”');
});

test('resultSummary trata una consulta sin letras ni números como si no hubiera búsqueda', () => {
  assert.equal(resultSummary(10, '   '), '10 productos');
  assert.equal(resultSummary(10, '- / .'), '10 productos');
  assert.equal(resultSummary(10, null), '10 productos');
});

test('resultSummary no imprime cantidades inválidas', () => {
  assert.equal(resultSummary(-3), '0 productos');
  assert.equal(resultSummary(Number.NaN, 'a'), '0 resultados para “a”');
  assert.equal(resultSummary(2.7), '2 productos');
});

test('isActiveQuery y displayQuery', () => {
  assert.equal(isActiveQuery('guante'), true);
  assert.equal(isActiveQuery('EJ-1'), true);
  assert.equal(isActiveQuery(''), false);
  assert.equal(isActiveQuery('  -  '), false);
  assert.equal(isActiveQuery(undefined), false);
  assert.equal(displayQuery('  a \t b\n'), 'a b');
  assert.equal(displayQuery(undefined), '');
});

test('una búsqueda se recorta a MAX_QUERY_LENGTH caracteres completos, y lo que se muestra es lo que se busca', () => {
  assert.equal(MAX_QUERY_LENGTH, 200);
  assert.equal(displayQuery('x'.repeat(200)), 'x'.repeat(200));
  assert.equal(displayQuery('x'.repeat(500)), 'x'.repeat(200));
  // Caracteres completos (puntos de código): un emoji de dos unidades no se parte, y 150 de ellos caben enteros.
  const hats = displayQuery('👷'.repeat(250));
  assert.equal(Array.from(hats).length, 200);
  assert.ok(hats.endsWith('👷'));
  assert.doesNotThrow(() => encodeURIComponent(hats));
  assert.equal(displayQuery('👷'.repeat(150)), '👷'.repeat(150));
  // El corte no deja un espacio al final, y volver a leer lo recortado no lo cambia (la dirección canónica es estable).
  assert.equal(displayQuery(`${'x'.repeat(199)} guante`), 'x'.repeat(199));
  const long = `${'guante '.repeat(40)}casco`;
  assert.equal(displayQuery(long).length, 200);
  assert.equal(displayQuery(displayQuery(long)), displayQuery(long));
  // Lo que pasa del límite no se busca: «casco» quedó fuera y no filtra.
  assert.deepEqual(queryTokens(long), queryTokens(displayQuery(long)));
  assert.equal(queryTokens(long).includes('casco'), false);
  assert.equal(matchesSearchText('guante de nitrilo', long), true);
  assert.equal(matchesSearchText('guante de nitrilo', `casco ${long}`), false);
  assert.equal(resultSummary(1, long), `1 resultado para “${displayQuery(long)}”`);
  assert.equal(isActiveQuery(`${' '.repeat(300)}guante`), true);
});

test('displayQuery quita el carácter de reemplazo de una secuencia % mal formada (?q=%E0%A4%A)', () => {
  // URLSearchParams decodifica «%E0%A4%A» como «�%A»: la página no debe mostrar «�».
  const malformed = new URLSearchParams('q=%E0%A4%A').get('q');
  assert.equal(malformed, '�%A');
  assert.equal(displayQuery(malformed), '%A');
  assert.equal(displayQuery('guan�te'), 'guan te');
  assert.equal(displayQuery(' � guante � '), 'guante');
  assert.equal(resultSummary(10, malformed), '10 resultados para “%A”');
  // Una consulta que no es más que caracteres de reemplazo cuenta como vacía.
  assert.equal(displayQuery('��'), '');
  assert.equal(isActiveQuery('�'), false);
  assert.equal(resultSummary(10, '� �'), '10 productos');
});

test('displayQuery quita los controles de dirección, los de Cc y los invisibles (A-04)', () => {
  // U+202E invierte las palabras del sitio que siguen al término: nunca se muestra.
  assert.equal(displayQuery('guante ‮otreibua'), 'guante otreibua');
  assert.equal(resultSummary(0, 'guante ‮otreibua'), '0 resultados para “guante otreibua”');
  assert.equal(displayQuery('‮guante\u0000 ⁦bota⁩​'), 'guante bota');
  assert.equal(displayQuery('guan\uD83Ete'), 'guan te');
  // Es la misma función que limpia la descripción de los borradores.
  for (const query of ['guante ‮otreibua', '\u0000‮', 'قفاز حماية', '👷🏽‍♀️', ' a ﻿ b ']) assert.equal(displayQuery(query), cleanQuery(query), query);
});

test('una consulta hecha solo de caracteres quitados es una consulta vacía', () => {
  for (const query of ['‮', '\u0000\u0007', '​⁠﻿', '⁦⁩', '\uD83E', '‮ \u0000 �']) {
    assert.equal(displayQuery(query), '', JSON.stringify(query));
    assert.equal(isActiveQuery(query), false, JSON.stringify(query));
    assert.equal(resultSummary(10, query), '10 productos', JSON.stringify(query));
  }
});

test('el árabe, el hebreo y los emojis se muestran como se escribieron', () => {
  assert.equal(resultSummary(0, 'قفاز حماية'), '0 resultados para “قفاز حماية”');
  assert.equal(resultSummary(0, 'כפפה מגן'), '0 resultados para “כפפה מגן”');
  assert.equal(resultSummary(1, '👷🏽‍♀️ guante'), '1 resultado para “👷🏽‍♀️ guante”');
  assert.equal(isActiveQuery('قفاز'), true);
});

test('resultSummaryParts separa el término de la frase y une exactamente resultSummary', () => {
  assert.deepEqual(resultSummaryParts(3, 'guante'), { lead: '3 resultados para “', term: 'guante', end: '”' });
  assert.deepEqual(resultSummaryParts(1, '  guante  '), { lead: '1 resultado para “', term: 'guante', end: '”' });
  assert.deepEqual(resultSummaryParts(10), { lead: '10 productos', term: '', end: '' });
  assert.deepEqual(resultSummaryParts(10, '‮'), { lead: '10 productos', term: '', end: '' });
  assert.deepEqual(resultSummaryParts(0, 'guante ‮otreibua'), { lead: '0 resultados para “', term: 'guante otreibua', end: '”' });
  for (const [count, query] of [[10, undefined], [1, ''], [0, 'zzz'], [2, '  Protección   de  MANOS '], [-3, 'a'], [Number.NaN, 'a'], [2.7, null], [5, '- / .'],
    [0, '<img src=x onerror=alert(1)>'], [4, 'قفاز حماية'], [0, '�%A'], [1, 'x'.repeat(500)]]) {
    const { lead, term, end } = resultSummaryParts(count, query);
    assert.equal(`${lead}${term}${end}`, resultSummary(count, query), `${count} ${query}`);
  }
});

test('una búsqueda que no muestra nada es la misma en el catálogo y en la solicitud especial: vacía', () => {
  for (const query of ['‍', '‌', '­', '️', '\u{E0041}', '͏', '‍‍ ­']) {
    assert.equal(displayQuery(query), '', JSON.stringify(query));
    assert.equal(isActiveQuery(query), false, JSON.stringify(query));
    assert.deepEqual(resultSummaryParts(10, query), { lead: '10 productos', term: '', end: '' });
  }
});

test('un relleno del hangul pegado a una palabra no se muestra: la línea de resultados dice la palabra que se buscó', () => {
  for (const filler of ['ᅟ', 'ᅠ', 'ㅤ', 'ﾠ']) {
    const code = `U+${filler.codePointAt(0).toString(16).toUpperCase()}`;
    for (const query of [`cas${filler}co`, `${filler}casco`, `casco${filler}`]) {
      assert.equal(displayQuery(query), 'casco', `${code} ${JSON.stringify(query)}`);
      assert.equal(isActiveQuery(query), true, code);
      assert.deepEqual(resultSummaryParts(1, query), { lead: '1 resultado para “', term: 'casco', end: '”' }, code);
      assert.equal(resultSummary(1, query), '1 resultado para “casco”', code);
    }
    // Solo no es una búsqueda.
    assert.equal(displayQuery(filler), '', code);
    assert.equal(isActiveQuery(filler), false, code);
    assert.equal(resultSummary(10, filler), '10 productos', code);
  }
});
