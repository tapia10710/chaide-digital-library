import React from 'react';
import EditorialHero from '../components/library/EditorialHero';
import PromotionalBanner from '../components/library/PromotionalBanner';
import { useStore } from '../store/useStore';
import { useFeaturedCatalog } from '../hooks/useFeaturedCatalog';

export default function LibraryHome() {
  const documents = useStore(state => state.documents);
  const { featured } = useFeaturedCatalog(documents);
  return (
    <div className="library-home bg-[#f5f5f2]" style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", "Segoe UI", sans-serif' }}>
      {featured && <EditorialHero doc={featured} />}
      
      <div className="library-home-sections relative z-20">
        <PromotionalBanner />
      </div>
    </div>
  );
}
