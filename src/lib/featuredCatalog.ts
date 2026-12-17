import { normalizeCatalogText } from './catalogCategories';
import { isDistributorDocument } from './distributorAccess';
import type { DocumentDef } from './mockData';

export function canFeatureCatalog(document: DocumentDef, passwordRequired: boolean) {
  return document.status === 'ready' &&
    document.isActive !== false &&
    (document.visibility ?? 'public') === 'public' &&
    !(passwordRequired && isDistributorDocument(document));
}

function technicalEdition(document: DocumentDef) {
  const title = normalizeCatalogText(document.title || '').trim();
  if (!/^catalogo\s+tecnico\b/.test(title)) return 0;
  return Number(title.match(/\b20\d{2}\b/)?.[0] ?? 1);
}

export function selectFeaturedCatalog(
  documents: DocumentDef[],
  preferredId: string | null,
  passwordRequired: boolean,
): DocumentDef | undefined {
  const eligible = documents.filter(item => canFeatureCatalog(item, passwordRequired));
  const selected = eligible.find(item => item.id === preferredId);
  if (selected) return selected;

  // No manual choice yet, or the selected document is no longer public.
  // An upload's storage location and ID prefix do not indicate its edition.
  return eligible.sort((a, b) =>
    technicalEdition(b) - technicalEdition(a) ||
    Number(!!b.isFeatured) - Number(!!a.isFeatured) ||
    (a.priority ?? 999) - (b.priority ?? 999) ||
    (a.order ?? 999) - (b.order ?? 999) ||
    a.id.localeCompare(b.id)
  )[0];
}
