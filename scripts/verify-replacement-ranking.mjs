import assert from 'node:assert/strict';
import { rankReplacementTitles } from '../src/lib/replacementSelection.ts';

const docs = [
  ['a', 'Edredónes Zafiro'], ['b', 'Zafiro'], ['c', 'Zafiro Premium'], ['d', 'Zafira'],
  ['e', 'Precios Espumas 2025'], ['f', 'Precios Espumas 2026'], ['g', 'Exterior'],
  ['h', 'Edredones Zafiro'], ['i', 'Catálogo de Productos'], ['j', 'Manual'],
].map(([id, title]) => ({ id, title, category: 'Preventa', description: 'Cabecero Montecarlo', tags: ['distribuidores'] }));
const ids = (q) => rankReplacementTitles(docs, q).map(doc => doc.id);

assert.deepEqual(ids('zafiro'), ['b','c','a','h','d']);
assert.deepEqual(ids('edREDONes  zAfiro').slice(0, 2), ['a','h']);
assert.deepEqual(ids('EDRED ZAF'), ['a','h']);
for (const q of ['zafrio', 'zafirro', 'zafro', 'ZAFÍRO extra']) assert.ok(ids(q).includes('b'), q);
assert.ok(ids('z').includes('b'));
assert.ok(ids('precios espumsa 2026').includes('f'));
assert.ok(!ids('precios espumsa 2026').includes('e'));
assert.deepEqual(ids('2027'), []);
for (const q of ['Montecarlo','Preventa','distribuidores','zzzzzz','catálogo ajenísimo']) assert.deepEqual(ids(q), [], q);
assert.deepEqual(ids('   '), docs.map(d => d.id));
console.log('PASS: relevance order, typo tolerance, title-only search, partial words, years, and duplicate titles');
