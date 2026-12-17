import assert from 'node:assert/strict';
import { tsImport } from 'tsx/esm/api';

const { canFeatureCatalog, selectFeaturedCatalog } = await tsImport('../src/lib/featuredCatalog.ts', import.meta.url);
const catalog = (id, title, fields = {}) => ({
  id, title, category: 'Catálogo de Productos', status: 'ready', isActive: true,
  visibility: 'public', fileUrl: '/test.pdf', ...fields,
});
const old = catalog('upload-old', 'Catálogo Técnico 2025', { isFeatured: true });
const foams = catalog('upload-foams', 'Catálogo de Espumas', { priority: 1 });
const current = catalog('doc-current', 'CATALOGO TÉCNICO 2026');
const library = [foams, old, current];

assert.equal(selectFeaturedCatalog([], null, true), undefined);
assert.equal(selectFeaturedCatalog(library, null, true)?.id, current.id);
assert.equal(selectFeaturedCatalog(library, 'deleted', true)?.id, current.id);
assert.equal(selectFeaturedCatalog(library, foams.id, true)?.id, foams.id);
const replacement = { ...foams, title: 'Nueva edición', fileUrl: '/replacement.pdf' };
const updated = [catalog('doc-new', 'Catálogo Técnico 2027'), current, old, replacement];
assert.equal(selectFeaturedCatalog(updated, foams.id, true)?.fileUrl, replacement.fileUrl);

for (const fields of [{ visibility: 'private' }, { isActive: false }, { status: 'processing' }, { status: 'error' }]) {
  const hidden = { ...current, ...fields };
  assert.equal(canFeatureCatalog(hidden, false), false);
  assert.equal(selectFeaturedCatalog([hidden, foams], hidden.id, false)?.id, foams.id);
  assert.equal(selectFeaturedCatalog([hidden], null, false), undefined);
}
const restricted = catalog('doc-restricted', 'Precios', { category: 'Catálogo de Distribuidores' });
assert.equal(canFeatureCatalog(restricted, true), false);
assert.equal(canFeatureCatalog(restricted, false), true);
assert.equal(selectFeaturedCatalog([restricted, current], restricted.id, true)?.id, current.id);
assert.equal(selectFeaturedCatalog([restricted, current], restricted.id, false)?.id, restricted.id);
console.log('PASS: technical edition, manual choice, replacement, fallback and public access.');
