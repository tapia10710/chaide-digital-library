import { useEffect, useMemo, useState } from 'react';
import { isDistributorPasswordRequired } from '../lib/distributorAccess';
import { selectFeaturedCatalog } from '../lib/featuredCatalog';
import { isFirebaseSite, isStaticSite } from '../lib/runtimeConfig';
import type { DocumentDef } from '../lib/mockData';

export function useFeaturedCatalog(documents: DocumentDef[]) {
  const [preferredId, setPreferredId] = useState<string | null | undefined>(
    isStaticSite ? null : undefined,
  );
  const [readError, setReadError] = useState(false);
  const passwordRequired = isDistributorPasswordRequired();

  useEffect(() => {
    if (isStaticSite) return;
    let disposed = false;
    let stop: (() => void) | undefined;
    // Don't let a delayed settings read leave an otherwise loaded home page blank.
    const timeout = window.setTimeout(failed, 3000);
    function receive(id: string | null) {
      if (disposed) return;
      window.clearTimeout(timeout);
      setPreferredId(id);
      setReadError(false);
    }
    function failed() {
      if (disposed) return;
      window.clearTimeout(timeout);
      setPreferredId(id => id ?? null);
      setReadError(true);
    }

    if (isFirebaseSite) {
      void import('../lib/firebaseCatalog').then(({ subscribeFeaturedCatalog }) => {
        if (!disposed) stop = subscribeFeaturedCatalog(receive, failed);
      }).catch(failed);
    } else {
      void fetch('/api/featured-catalog').then(async response => {
        if (!response.ok) throw new Error();
        receive((await response.json()).documentId ?? null);
      }).catch(failed);
    }
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      stop?.();
    };
  }, []);

  async function setFeatured(documentId: string) {
    if (isStaticSite) throw new Error('No se puede cambiar la portada en esta versión.');
    if (isFirebaseSite) {
      const { setFirebaseFeaturedCatalog } = await import('../lib/firebaseCatalog');
      await setFirebaseFeaturedCatalog(documentId);
    } else {
      const response = await fetch('/api/featured-catalog', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId }),
      });
      if (!response.ok) throw new Error('No se pudo guardar la portada.');
    }
    setPreferredId(documentId);
    setReadError(false);
  }

  const featured = useMemo(
    () => preferredId === undefined ? undefined : selectFeaturedCatalog(documents, preferredId, passwordRequired),
    [documents, preferredId, passwordRequired],
  );
  return { featured, preferredId, setFeatured, readError, passwordRequired };
}
