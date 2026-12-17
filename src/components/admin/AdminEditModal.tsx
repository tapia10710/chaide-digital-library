import React, { useState, useRef } from 'react';
import { X, Upload, FileText, Image as ImageIcon, Star } from 'lucide-react';
import { canFeatureCatalog } from '../../lib/featuredCatalog';
import { DocumentDef } from '../../lib/mockData';
import { useStore } from '../../store/useStore';
import { supportsHighQuality } from '../../lib/catalogQuality';
import { parsePublicationOrder } from '../../lib/catalogOrder';

interface AdminEditModalProps {
  document: DocumentDef;
  isFeatured: boolean;
  isPinned: boolean;
  passwordRequired: boolean;
  onFeature: (documentId: string) => Promise<void>;
  onClose: () => void;
}

export default function AdminEditModal({
  document, isFeatured, isPinned, passwordRequired, onFeature, onClose,
}: AdminEditModalProps) {
  const [title, setTitle] = useState(document.title);
  const [description, setDescription] = useState(document.description || '');
  const [category, setCategory] = useState(document.category || '');
  const [highQuality, setHighQuality] = useState(document.highQuality === true);
  const [pageCount, setPageCount] = useState(document.pageCount.toString());
  const [visibility, setVisibility] = useState(document.visibility || 'public');
  const [fileUrl, setFileUrl] = useState(document.fileUrl || '');
  const [externalUrl, setExternalUrl] = useState(document.externalUrl || '');
  const [priority, setPriority] = useState((document.priority ?? 5).toString());
  const [publicationOrder, setPublicationOrder] = useState(String(document.publicationOrder || ''));
  const [isActive, setIsActive] = useState(document.isActive !== false);

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string>(document.coverUrl);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pinning, setPinning] = useState(false);
  const [delayed, setDelayed] = useState(false);
  const [pinError, setPinError] = useState('');
  const eligible = canFeatureCatalog(document, passwordRequired) &&
    canFeatureCatalog({ ...document, category, visibility, isActive }, passwordRequired);
  const pinned = isPinned && isFeatured;
  const { categories, updateDocument } = useStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFeature() {
    if (!eligible || pinned || pinning || isSubmitting) return;
    setPinning(true);
    setDelayed(false);
    setPinError('');
    const timer = window.setTimeout(() => setDelayed(true), 10000);
    try {
      await onFeature(document.id);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      setPinError(code === 'resource-exhausted'
        ? 'Firebase alcanzó un límite de uso. No se confirmó el cambio. Inténtalo más tarde.'
        : code === 'permission-denied'
          ? 'No tienes permiso para cambiar el catálogo principal. Vuelve a iniciar sesión.'
          : error instanceof Error && !code ? error.message : 'No se pudo confirmar el cambio. Inténtalo de nuevo.');
    } finally {
      window.clearTimeout(timer);
      setPinning(false);
    }
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setCoverFile(file);
      setCoverPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinning || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('publicationOrder', String(parsePublicationOrder(publicationOrder)));
      formData.append('highQuality', String(highQuality && supportsHighQuality(category)));
      if (title !== document.title) formData.append('title', title);
      formData.append('description', description);
      if (category !== document.category) formData.append('category', category);
      if (pageCount !== document.pageCount.toString()) formData.append('pageCount', pageCount);
      if (visibility !== document.visibility) formData.append('visibility', visibility);
      formData.append('fileUrl', fileUrl);
      formData.append('externalUrl', externalUrl);
      
      const priorityVal = parseInt(priority, 10);
      if (priorityVal !== document.priority) formData.append('priority', priorityVal.toString());
      if (isActive !== document.isActive) formData.append('isActive', isActive.toString());
      
      if (coverFile) formData.append('cover', coverFile);

      await updateDocument(document.id, formData);
      onClose();
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : 'No se pudo guardar el documento.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div 
        className="bg-[#111827] border border-white/10 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl relative"
        role="dialog"
        aria-modal="true"
      >
        <button 
          onClick={onClose}
          disabled={pinning && !delayed}
          aria-label="Cerrar edición"
          className="absolute top-4 right-4 p-2 text-gray-400 hover:text-white hover:bg-white/10 rounded-full transition-colors z-10"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6">
          <h2 className="text-xl font-bold flex items-center gap-2 mb-6 text-white">
            <FileText className="w-5 h-5 text-blue-400" />
            Editar Documento
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4 text-sm max-h-[70vh] overflow-y-auto custom-scrollbar pr-2">
            <div>
              <button
                type="button"
                onClick={handleFeature}
                disabled={pinning || pinned || isSubmitting || !eligible}
                aria-describedby="feature-hint"
                className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 font-medium transition-colors disabled:cursor-default ${pinned
                  ? 'border-amber-300/30 bg-amber-300/10 text-amber-200'
                  : 'border-blue-400/40 bg-blue-500/10 text-blue-200 enabled:hover:bg-blue-500/20 disabled:opacity-60'}`}
              >
                <Star aria-hidden="true" className={`h-4 w-4 shrink-0 ${pinned ? 'fill-current' : ''}`} />
                {pinning ? 'Guardando…' : pinned ? 'Catálogo principal' : 'Definir como catálogo principal'}
              </button>
              <p id="feature-hint" role="status" className="mt-1.5 text-xs text-gray-400">
                {!eligible ? 'Solo puedes fijar documentos publicados, activos y sin clave.'
                  : pinning && delayed ? 'Todavía no hay confirmación. Puedes cerrar esta ventana y comprobar la estrella en la lista cuando se restablezca la conexión.'
                  : pinning ? 'Confirmando el cambio de portada…'
                  : pinned ? 'Este catálogo está fijado en el inicio. Para cambiarlo, elige otro desde Editar.'
                  : isFeatured ? 'Aparece en el inicio automáticamente. Fíjalo para conservarlo al subir otros catálogos.'
                  : 'Cambia el inicio de inmediato, sin modificar el PDF ni guardar otros campos.'}
              </p>
              {pinError && <p role="alert" className="mt-1.5 text-xs text-red-300">{pinError}</p>}
            </div>
            {/* Portada / Cover Upload */}
            <div>
              <label className="block text-gray-400 font-medium mb-2">Portada del Documento</label>
              <div className="flex items-center gap-4">
                <div className="w-24 h-32 bg-[#0B0F19] rounded-lg border border-white/10 overflow-hidden flex-shrink-0 relative group">
                  <img src={coverPreview} alt="Cover Preview" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <ImageIcon className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="flex-1">
                  <p className="text-gray-400 text-xs mb-3">
                    Sube una imagen personalizada para la portada. Se recomienda formato vertical (aspect ratio 3:4).
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-2 px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-white font-medium transition-colors"
                  >
                    <Upload className="w-4 h-4" />
                    Cambiar Portada
                  </button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageChange}
                    accept="image/*"
                    className="hidden"
                  />
                </div>
              </div>
            </div>

            {/* Title */}
            {supportsHighQuality(category) && (
              <label className="flex items-center gap-3 rounded-xl border border-white/20 p-3 text-white">
                <input type="checkbox" checked={highQuality} disabled={isSubmitting} onChange={event => setHighQuality(event.target.checked)} />
                <span>Cargar en alta calidad<br /><small>Usa el PDF original. Guardar puede tardar mientras se recupera de Drive.</small></span>
              </label>
            )}
            <div>
              <label className="block text-gray-400 font-medium mb-1.5">Nombre del Documento</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-[#0B0F19] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-gray-400 font-medium mb-1.5">Descripción</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="w-full bg-[#0B0F19] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500 resize-none"
                placeholder="Escribe una breve descripción del documento..."
              />
            </div>

            {/* Embed / File Link */}
            <div>
              <label className="block text-gray-400 font-medium mb-1.5">Código de Inserción / Link Directo (fileUrl)</label>
              <input
                type="text"
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                placeholder="Pegar código <iframe> o link directo aquí"
                className="w-full bg-[#0B0F19] border border-white/10 rounded-lg px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-blue-500"
              />
              <p className="text-[10px] text-gray-500 mt-1">Este campo es el que se usa primordialmente en el visor integrado.</p>
            </div>

            {/* Google Drive URL */}
            <div>
              <label className="block text-gray-400 font-medium mb-1.5">Link de Google Drive / URL Externa</label>
              <input
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                className="w-full bg-[#0B0F19] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Priority & IsActive */}
            <label className="block text-gray-300">
              Orden en la categoría publicada
              <input type="number" min="0" step="1" value={publicationOrder}
                disabled={isSubmitting} onChange={event => setPublicationOrder(event.target.value)}
                placeholder="Automático por fecha"
                className="mt-2 w-full bg-[#0B0F19] border border-white/10 rounded-lg px-3 py-2 text-white" />
              <span className="block mt-2 text-xs text-gray-400">1 primero, 2 segundo, 3 tercero… Vacío o 0: por fecha de subida, más recientes primero, después de los numerados. Si repites un número, se ordenan por fecha.</span>
            </label>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-gray-400 font-medium mb-1.5">Prioridad de Carga (1 es max)</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="w-full bg-[#0B0F19] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex items-center pt-6">
                <label className="flex items-center gap-2 cursor-pointer text-gray-300 font-medium">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-600 bg-[#0B0F19] text-blue-500 focus:ring-blue-500"
                  />
                  Documento Activo
                </label>
              </div>
            </div>

            <div>
              <label className="block text-gray-400 font-medium mb-1.5">Visibilidad</label>
              <select
                value={visibility}
                onChange={(e) => {
                  const nextVisibility = e.target.value;
                  setVisibility(nextVisibility);
                  setIsActive(nextVisibility === 'public');
                }}
                className="w-full bg-[#0B0F19] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
              >
                <option value="private">Borrador privado</option>
                <option value="public">Público</option>
              </select>
              <p className="text-[10px] text-gray-500 mt-1">
                Al publicar se activa el documento; al volverlo privado se retira de la biblioteca y del buscador.
              </p>
            </div>

            {/* Category & Page Count */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-gray-400 font-medium mb-1.5">Categoría</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full bg-[#0B0F19] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">Selecciona una categoría</option>
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.name}>{cat.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-gray-400 font-medium mb-1.5">Número de Páginas</label>
                <input
                  type="number"
                  min="1"
                  value={pageCount}
                  onChange={(e) => setPageCount(e.target.value)}
                  className="w-full bg-[#0B0F19] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500"
                  required
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-6 border-t border-white/10 mt-6 sticky bottom-0 bg-[#111827]">
              <button
                type="button"
                onClick={onClose}
                disabled={pinning && !delayed}
                className="px-4 py-2 rounded-lg text-gray-300 hover:text-white hover:bg-white/5 transition-colors font-medium text-sm"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting || pinning}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors text-sm"
              >
                {isSubmitting ? 'Guardando...' : 'Guardar Cambios'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
