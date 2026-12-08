import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Search } from 'lucide-react';
import {
  belongsToReplacementCategory, replacementCategoryOptions, rankReplacementTitles,
  type ReplaceableCatalog,
} from '../../lib/replacementSelection';

interface Props {
  documents: ReplaceableCatalog[];
  categoryNames: string[];
  categoryFilter: string;
  targetId: string;
  onCategoryChange: (category: string) => void;
  onTargetChange: (id: string) => void;
  disabled?: boolean;
}

const control = 'min-h-11 w-full rounded-xl border border-white/15 bg-[#0B0F19] py-2 text-left text-white focus-visible:outline-2 focus-visible:outline-blue-400 disabled:opacity-50';

export default function ReplacementPicker({
  documents, categoryNames, categoryFilter, targetId, onCategoryChange, onTargetChange, disabled = false,
}: Props) {
  const categories = useMemo(() => replacementCategoryOptions(categoryNames, documents), [categoryNames, documents]);
  const options = useMemo(() => documents.filter(doc => belongsToReplacementCategory(doc.category, categoryFilter))
    .sort((a, b) => a.title.localeCompare(b.title, 'es', { sensitivity: 'base' }) || a.id.localeCompare(b.id)), [documents, categoryFilter]);
  const sameTitles = useMemo(() => {
    const counts = new Map<string, number>();
    for (const doc of options) counts.set(doc.title, (counts.get(doc.title) ?? 0) + 1);
    return counts;
  }, [options]);
  const selected = options.find(doc => doc.id === targetId) ?? null;
  const canonicalCategory = categories.find(name => belongsToReplacementCategory(name, categoryFilter)) ?? '';
  return (
    <>
      <label className="block min-w-0 text-xs text-gray-300">
        Categoría del catálogo
        <select className={control + ' mt-1.5 px-3 text-sm'} value={canonicalCategory} disabled={disabled}
          onChange={event => onCategoryChange(event.target.value)}>
          <option value="" disabled>Selecciona una categoría</option>
          {categories.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <div key={categoryFilter} className="min-w-0">
        <TitleSearch options={options} selected={selected} sameTitles={sameTitles}
          onChoose={onTargetChange} disabled={disabled || !canonicalCategory} hasCategory={Boolean(canonicalCategory)} />
      </div>
    </>
  );
}

function TitleSearch({ options, selected, sameTitles, onChoose, disabled, hasCategory }: {
  options: ReplaceableCatalog[]; selected: ReplaceableCatalog | null; sameTitles: Map<string, number>;
  onChoose: (id: string) => void; disabled: boolean; hasCategory: boolean;
}) {
  const id = useId();
  const listId = id + '-results';
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const results = useMemo(() => rankReplacementTitles(options, query ?? ''), [options, query]);
  const expanded = open && !disabled;
  const choose = (doc: ReplaceableCatalog) => {
    onChoose(doc.id);
    setQuery(null);
    setOpen(false);
    setActive(-1);
  };
  useEffect(() => {
    if (expanded && active >= 0) listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [expanded, active]);

  return <div onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); }
  }}>
    <label htmlFor={id} className="block text-xs font-semibold text-gray-300">Catálogo que se reemplazará</label>
    <div className="relative mt-1.5">
      <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
      <input id={id} type="text" role="combobox" aria-label="Buscar por nombre" aria-autocomplete="list"
        aria-expanded={expanded} aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && results[active] ? listId + '-' + active : undefined}
        autoComplete="off" placeholder="Buscar por título del PDF…" disabled={disabled}
        className={control + ' pl-10 pr-3 text-base sm:text-sm'}
        value={query ?? selected?.title ?? ''}
        onFocus={event => { setOpen(true); if (selected) event.currentTarget.select(); }}
        onClick={() => setOpen(true)}
        onChange={event => {
          setQuery(event.target.value); setActive(-1); setOpen(true);
          if (selected) onChoose('');
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape') { setOpen(false); setActive(-1); return; }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault(); setOpen(true);
            if (results.length) setActive(index => event.key === 'ArrowDown'
              ? Math.min(index + 1, results.length - 1) : index <= 0 ? results.length - 1 : index - 1);
          } else if (event.key === 'Enter' && expanded) {
            event.preventDefault(); if (results[active]) choose(results[active]);
          }
        }} />
    </div>
    {!hasCategory && <p className="mt-1 text-xs text-gray-400">Elige primero la categoría para buscar.</p>}
    {expanded && <>
      <ul id={listId} ref={listRef} role="listbox" aria-label="Títulos de catálogos" className="mt-1 max-h-56 overflow-y-auto overscroll-contain rounded-xl border border-white/15 bg-[#111827] text-white">
        {results.map((doc, index) => <li key={doc.id} id={listId + '-' + index} role="option" tabIndex={-1}
          aria-selected={doc.id === selected?.id} onMouseDown={event => event.preventDefault()}
          onClick={() => choose(doc)} className={'flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-blue-900 ' + (index === active ? 'bg-blue-900' : '')}>
          <span className="min-w-0 break-words">{doc.title}<small className="block text-gray-300">
            {doc.pageCount ? doc.pageCount + ' pág. · ' : ''}
            {doc.visibility === 'private' || doc.isActive === false ? 'Borrador' : 'Publicado'}
            {(sameTitles.get(doc.title) ?? 0) > 1 && ' · Ref. ' + doc.id}
          </small></span>
          {doc.id === selected?.id && <Check size={16} aria-hidden="true" />}
        </li>)}
      </ul>
      {!results.length && <p role="status" className="mt-1 text-sm text-gray-300">
        {options.length ? 'Ningún catálogo coincide con ese nombre.' : 'No hay catálogos en esta categoría.'}
      </p>}
    </>}
  </div>;
}
