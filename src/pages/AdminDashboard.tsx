import React, { useEffect, useRef, useState } from 'react';
import { FileText, Search, Edit, Trash2, RefreshCw, CloudDownload, Star } from 'lucide-react';
import { useFeaturedCatalog } from '../hooks/useFeaturedCatalog';
import { useStore } from '../store/useStore';
import { useNavigate } from 'react-router-dom';
import { DocumentDef } from '../lib/mockData';
import AdminUploadQueue from '../components/admin/AdminUploadQueue';
import AdminLinkImport from '../components/admin/AdminLinkImport';
import AdminEditModal from '../components/admin/AdminEditModal';
import CategoryManager from '../components/admin/CategoryManager';
import PromotionalBannerManager from '../components/admin/PromotionalBannerManager';
import FirebaseUploadPanel from '../components/admin/FirebaseUploadPanel';
import DriveCatalogSyncPanel from '../components/admin/DriveCatalogSyncPanel';
import DistributorAccessSettings from '../components/admin/DistributorAccessSettings';
import { isFirebaseSite } from '../lib/runtimeConfig';
import { motion, AnimatePresence } from 'motion/react';
import { repairFirebaseDocumentFromDrive } from '../lib/firebaseCatalogPublication';
import { runFirebaseMaintenance } from '../lib/firebaseCatalog';

const DOCUMENTS_PER_PAGE = 25;

function DeleteButton({ onDelete, docTitle }: { onDelete: () => void, docTitle: string }) {
  const [confirming, setConfirming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirm = async () => {
    setIsDeleting(true);
    try {
      await onDelete();
    } catch (e) {
      console.error(e);
    } finally {
      setIsDeleting(false);
      setConfirming(false);
    }
  };

  if (isDeleting) {
    return (
      <div className="flex items-center gap-2 px-2 py-1 bg-red-500/10 rounded">
        <div className="w-3 h-3 border-2 border-red-400 border-t-transparent rounded-full animate-spin"></div>
        <span className="text-[10px] font-bold text-red-100 uppercase">Borrando...</span>
      </div>
    );
  }

  if (confirming) {
    return (
      <div className="flex items-center gap-1 bg-red-600 rounded overflow-hidden p-0.5 shadow-lg border border-red-400">
        <button 
          onClick={handleConfirm}
          className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white hover:bg-white/10"
        >
          Borrar Sí
        </button>
        <div className="w-[1px] h-4 bg-white/20"></div>
        <button 
          onClick={() => setConfirming(false)}
          className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/70 hover:bg-white/10"
        >
          No
        </button>
      </div>
    );
  }

  return (
    <button 
      onClick={() => setConfirming(true)}
      title={`Eliminar ${docTitle}`}
      className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors"
    >
      <Trash2 className="w-4 h-4" />
    </button>
  );
}

export default function AdminDashboard() {
  const {
    documents,
    isLoadingDocs,
    hasLoadedDocs,
    documentsSyncStatus,
    removeDocument,
    fetchDocuments,
    fetchCategories,
    fetchPromotionalBanner,
    role,
  } = useStore();
  const [editingDoc, setEditingDoc] = useState<DocumentDef | null>(null);
  const { featured, preferredId, setFeatured, readError, passwordRequired } = useFeaturedCatalog(documents);
  const [replaceDocId, setReplaceDocId] = useState<string | undefined>(undefined);
  const [searchTerm, setSearchTerm] = useState('');
  const [documentPage, setDocumentPage] = useState(1);
  const navigate = useNavigate();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [repairingId, setRepairingId] = useState('');
  const [repairMessage, setRepairMessage] = useState('');
  const didInitialLoadRef = useRef(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      if (isFirebaseSite) await runFirebaseMaintenance();
      await Promise.all([fetchDocuments(true), fetchCategories(true), fetchPromotionalBanner()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleRepair = async (document: DocumentDef) => {
    setRepairingId(document.id);
    setRepairMessage(`Preparando reparación de ${document.title}…`);
    try {
      await repairFirebaseDocumentFromDrive(document, (stage, progress) => {
        setRepairMessage(`${stage}${progress === undefined ? '' : ` · ${progress}%`}`);
      });
      await fetchDocuments(true);
      setRepairMessage(`${document.title}: PDF e índice restaurados desde Drive.`);
    } catch (error) {
      setRepairMessage(
        error instanceof Error ? error.message : 'No se pudo reparar el catálogo.',
      );
    } finally {
      setRepairingId('');
    }
  };

  useEffect(() => {
    if (role !== 'admin') {
      navigate('/');
      return;
    }

    if (didInitialLoadRef.current) return;
    didInitialLoadRef.current = true;

    void (async () => {
      if (isFirebaseSite) await runFirebaseMaintenance().catch(() => undefined);
      await Promise.all([
        fetchDocuments(true),
        fetchCategories(true),
        fetchPromotionalBanner(),
      ]);
    })();
  }, [fetchDocuments, fetchCategories, fetchPromotionalBanner, role, navigate]);

  const filteredDocuments = documents.filter(doc => 
    doc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    doc.description?.toLowerCase().includes(searchTerm.toLowerCase())
  );
  const documentPageCount = Math.max(1, Math.ceil(filteredDocuments.length / DOCUMENTS_PER_PAGE));
  const visibleDocuments = filteredDocuments.slice(
    (documentPage - 1) * DOCUMENTS_PER_PAGE,
    documentPage * DOCUMENTS_PER_PAGE,
  );

  useEffect(() => {
    setDocumentPage(1);
  }, [searchTerm]);

  useEffect(() => {
    setDocumentPage((current) => Math.min(current, documentPageCount));
  }, [documentPageCount]);

  const traducirSource = (source?: string) => {
    if (source === 'upload') return 'Local';
    if (source === 'url') return 'URL/Drive';
    if (source === 'embed') return 'Embed';
    return 'Local';
  };

  return (
    <div className="p-6 lg:p-10 max-w-7xl mx-auto">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Panel Administrador</h1>
          <p className="text-gray-400 mt-1">Gestiona la biblioteca digital, sube PDFs y ajusta configuraciones.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isFirebaseSite && <DriveCatalogSyncPanel />}
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-2 bg-white/5 hover:bg-white/10 text-white px-4 py-2 rounded-xl text-sm font-medium transition-all disabled:opacity-50"
          >
            <div className={isRefreshing ? "animate-spin" : ""}>
              <Search className="w-4 h-4 translate-x-[-1px] rotate-90" />
            </div>
            {isRefreshing ? 'Sincronizando...' : 'Refrescar Biblioteca'}
          </button>
        </div>
      </div>

      {(!hasLoadedDocs || documentsSyncStatus === 'error') && (
        <div
          className={`mb-5 rounded-xl border px-4 py-3 text-sm ${
            documentsSyncStatus === 'error'
              ? 'border-red-400/25 bg-red-500/10 text-red-100'
              : 'border-blue-400/20 bg-blue-500/10 text-blue-100'
          }`}
          role="status"
        >
          {documentsSyncStatus === 'error'
            ? 'No se pudo actualizar la biblioteca. Usa “Refrescar Biblioteca” para volver a intentarlo.'
            : 'Sincronizando catálogos, categorías y configuración administrativa…'}
        </div>
      )}

      {isFirebaseSite
        ? <FirebaseUploadPanel initialReplaceDocId={replaceDocId} />
        : <AdminUploadQueue initialReplaceDocId={replaceDocId} />}
      {repairMessage && (
        <div className="mt-4 rounded-xl border border-blue-400/20 bg-blue-500/10 px-4 py-3 text-sm text-blue-100">
          {repairMessage}
        </div>
      )}
      {!isFirebaseSite && <AdminLinkImport />}
      {isFirebaseSite && <DistributorAccessSettings />}
      <PromotionalBannerManager />
      <CategoryManager />

      <div className="bg-[#111827] border border-white/10 rounded-2xl overflow-hidden mt-8">
        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#161B22]">
          <h2 className="font-semibold flex items-center gap-2">
            <FileText className="w-5 h-5 text-gray-400" />
            Documentos en Biblioteca
          </h2>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input 
              type="text" 
              placeholder="Buscar..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-[#0B0F19] border border-white/10 rounded-lg py-1.5 pl-9 pr-3 text-sm focus:outline-none focus:border-blue-500 w-full lg:w-64"
            />
          </div>
        </div>

        {readError && <p role="alert" className="px-6 py-3 text-sm text-amber-200">
          No se pudo comprobar el catálogo principal guardado. Actualiza la página para volver a consultarlo.
        </p>}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-gray-300">
            <thead className="text-xs text-gray-500 uppercase bg-[#0B0F19]">
              <tr>
                <th className="px-6 py-4 font-medium">Documento</th>
                <th className="px-6 py-4 font-medium">Fuente</th>
                <th className="px-6 py-4 font-medium">Páginas</th>
                <th className="px-6 py-4 font-medium">Estado</th>
                <th className="px-6 py-4 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              <AnimatePresence mode="popLayout">
                {!hasLoadedDocs && (
                  <motion.tr initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <td colSpan={5} className="px-6 py-10 text-center text-gray-400">
                      {isLoadingDocs ? 'Cargando documentos de la biblioteca…' : 'Preparando la biblioteca…'}
                    </td>
                  </motion.tr>
                )}
                {hasLoadedDocs && filteredDocuments.length === 0 && (
                  <motion.tr initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <td colSpan={5} className="px-6 py-10 text-center text-gray-400">
                      {searchTerm ? 'No hay documentos que coincidan con la búsqueda.' : 'No hay documentos registrados.'}
                    </td>
                  </motion.tr>
                )}
                {visibleDocuments.map((doc) => (
                  <motion.tr 
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, x: -20 }}
                    key={doc.id} 
                    className="hover:bg-white/[0.02] transition-colors"
                  >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <img src={doc.coverUrl} alt={doc.title} className="w-10 h-14 object-cover rounded shadow-sm" />
                      <div>
                        <div className="font-medium text-white">{doc.title}</div>
                        {!readError && featured?.id === doc.id && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-300/10 px-2 py-1 text-xs font-medium text-amber-200">
                            <Star aria-hidden="true" className="h-3.5 w-3.5 fill-current" />
                            {preferredId === doc.id ? 'Catálogo principal' : 'Principal automático'}
                          </span>
                        )}
                        <div className="text-xs text-blue-300 mt-1">{doc.category} · {doc.publicationOrder && doc.publicationOrder > 0 ? `Orden publicado: ${doc.publicationOrder}` : 'Orden automático por fecha'}</div>
                        <div className="text-xs text-gray-500 mt-0.5 truncate max-w-xs">{doc.description}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="bg-white/10 px-2 py-1 rounded-md text-xs">{traducirSource(doc.sourceType)}</span>
                  </td>
                  <td className="px-6 py-4">{doc.pageCount}
                    {doc.highQuality === true && doc.category.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() === 'catalogo de distribuidores' &&
                      <span className="mt-1 block text-xs font-semibold text-blue-400">Alta calidad</span>}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`flex items-center gap-1.5 text-xs font-medium ${doc.visibility === 'private' || doc.isActive === false ? 'text-amber-400' : doc.status === 'ready' ? 'text-emerald-400' : 'text-blue-400'}`}>
                      <span className={`w-2 h-2 rounded-full ${doc.visibility === 'private' || doc.isActive === false ? 'bg-amber-400' : doc.status === 'ready' ? 'bg-emerald-400' : 'bg-blue-400'} ${doc.status === 'ready' ? '' : 'animate-pulse'}`}></span>
                      {doc.visibility === 'private' || doc.isActive === false
                        ? 'Borrador privado'
                        : doc.status === 'ready' ? 'Publicado' : 'Procesando / No publicado'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                       {isFirebaseSite && doc.driveFileId && (
                         <button
                           onClick={() => handleRepair(doc)}
                           disabled={Boolean(repairingId)}
                           title={`Validar y reparar ${doc.title} desde Drive`}
                           className="p-1.5 text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10 rounded transition-colors disabled:opacity-40"
                         >
                           <CloudDownload className={`w-4 h-4 ${repairingId === doc.id ? 'animate-pulse' : ''}`} />
                         </button>
                       )}
                       <button 
                         onClick={() => {
                           setReplaceDocId(undefined);
                           window.setTimeout(() => {
                             setReplaceDocId(doc.id);
                             window.requestAnimationFrame(() => {
                               document
                                 .getElementById('admin-pdf-operation-panel')
                                 ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                             });
                           }, 10);
                         }}
                         title={`Reemplazar PDF de ${doc.title}`}
                         aria-label={`Reemplazar PDF de ${doc.title}`}
                         className="p-1.5 text-gray-400 hover:text-blue-400 hover:bg-blue-500/10 rounded transition-colors"
                       >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                       <button 
                         onClick={() => setEditingDoc(doc)}
                         title="Editar documento"
                         aria-label={`Editar ${doc.title}`}
                         className="p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded"
                       >
                        <Edit className="w-4 h-4" />
                      </button>
                      <DeleteButton 
                        onDelete={() => removeDocument(doc.id)} 
                        docTitle={doc.title}
                      />
                    </div>
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
          </tbody>
        </table>
      </div>
      {hasLoadedDocs && filteredDocuments.length > DOCUMENTS_PER_PAGE && (
        <nav
          className="flex flex-col gap-3 border-t border-white/10 bg-[#0B0F19] px-4 py-3 text-xs text-gray-400 sm:flex-row sm:items-center sm:justify-between"
          aria-label="Paginación de documentos administrativos"
        >
          <span>
            Mostrando {(documentPage - 1) * DOCUMENTS_PER_PAGE + 1}–{Math.min(documentPage * DOCUMENTS_PER_PAGE, filteredDocuments.length)} de {filteredDocuments.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDocumentPage((current) => Math.max(1, current - 1))}
              disabled={documentPage === 1}
              className="rounded-lg border border-white/10 px-3 py-1.5 font-semibold text-gray-200 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Anterior
            </button>
            <span className="min-w-16 text-center font-semibold tabular-nums text-gray-300">
              {documentPage} / {documentPageCount}
            </span>
            <button
              type="button"
              onClick={() => setDocumentPage((current) => Math.min(documentPageCount, current + 1))}
              disabled={documentPage === documentPageCount}
              className="rounded-lg border border-white/10 px-3 py-1.5 font-semibold text-gray-200 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Siguiente
            </button>
          </div>
        </nav>
      )}
      </div>

      {editingDoc && (
        <AdminEditModal 
          document={editingDoc}
          isFeatured={featured?.id === editingDoc.id && !readError}
          isPinned={preferredId === editingDoc.id && !readError}
          passwordRequired={passwordRequired}
          onFeature={setFeatured}
          onClose={() => setEditingDoc(null)} 
        />
      )}
    </div>
  );
}
