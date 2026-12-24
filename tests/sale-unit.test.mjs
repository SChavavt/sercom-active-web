// La unidad que «Agregar a mi cotización» trae elegida cuando la ficha no tiene unidad de venta. Productos de prueba.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STANDARD_UNITS, unitOptions } from '../src/lib/quote-list.mjs';
import { suggestedUnit } from '../src/lib/sale-unit.mjs';

const product = (name, extra = {}) => ({ name, saleUnit: '', summary: '', characteristics: [], ...extra });

test('un guante o un calzado sin unidad de venta empieza en «par»', () => {
  for (const name of [
    'Guante anticorte de prueba 100', 'Guantes para mecánico 900', 'Gte. Japonés de prueba, L', 'Gte 70/30 alg/poli', 'GUANTE DE NITRILO 15 mil 5319',
    'Bota industrial de prueba', 'Botas de PVC', 'Borceguí con casquillo', 'Botín industrial', 'Zapato dieléctrico', 'Guante de carnaza de 14 pulgadas',
  ]) assert.equal(suggestedUnit(product(name)), 'par', name);
  // Es una de las unidades de siempre, ahora la primera: el visitante puede cambiarla.
  assert.deepEqual(unitOptions('par'), ['par', 'pieza', 'caja', 'paquete']);
  assert.ok(STANDARD_UNITS.includes('par'));
});

test('lo que no se pide por par se queda como estaba', () => {
  for (const name of [
    'Manga anticorte', 'Mangas 9318', 'Clip para guantes', 'Porta guantes', 'Cubrezapato desechable', 'Cubre botas', 'Cubierta para zapatos', 'Talonera antiestática',
    'Overol con cubrezapatos', 'Casco de prueba', 'Lentes de prueba', 'Guante desechable de nitrilo', 'Guantes de nitrilo de 5 mil', 'Guante 705BPF', 'Guante 904PF',
    'Guante de malla de acero (1 pieza)', 'Guante de malla rojo derecho', 'Guante para mano izquierda', 'Guante de nitrilo – caja (50 pares)', 'Botas (2 pzas)', 'Botiquín de prueba',
    'Guantera de prueba', '',
  ]) assert.equal(suggestedUnit(product(name)), '', name);
  // Un guante de un solo uso lo puede decir su resumen o una característica.
  for (const text of ['Guante desechable azul.', 'Hechos de nitrilo, puño enrollado.', '100% nitrilo, libre de látex y polvo.', 'Libres de polvo', 'AQL 1.5']) {
    assert.equal(suggestedUnit(product('Guante de prueba', { summary: text })), '', text);
    assert.equal(suggestedUnit(product('Guante de prueba', { characteristics: ['Otro dato', text] })), '', text);
  }
});

test('la unidad de venta de la ficha manda siempre', () => {
  for (const saleUnit of ['pieza', 'par', 'caja con 100 piezas']) assert.equal(suggestedUnit(product('Guante de prueba', { saleUnit })), '', saleUnit);
});
