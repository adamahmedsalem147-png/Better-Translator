import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { LANGUAGES } from '../data/languages';

interface LanguageSelectorProps {
  id: string;
  label: string;
  value: string;
  onChange: (code: string) => void;
  includeAuto?: boolean;
  align?: 'left' | 'right';
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  id,
  label,
  value,
  onChange,
  includeAuto = false,
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => {
    if (value === 'auto') {
      return { code: 'auto', name: 'Auto-Detect', nativeName: 'Any language', region: 'Automatic' };
    }
    return LANGUAGES.find((l) => l.code === value) ?? LANGUAGES[0];
  }, [value]);

  const filteredLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = includeAuto
      ? [
          {
            code: 'auto',
            name: 'Auto-Detect',
            nativeName: 'Automatic detection',
            region: 'All languages',
            liveSupported: true,
          },
          ...LANGUAGES,
        ]
      : LANGUAGES;

    if (!q) return list;
    return list.filter(
      (lang) =>
        lang.name.toLowerCase().includes(q) ||
        lang.nativeName.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q) ||
        lang.region.toLowerCase().includes(q)
    );
  }, [includeAuto, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    setTimeout(() => searchRef.current?.focus(), 20);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${selected.name}`}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-left hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors"
      >
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-500 truncate">{label}</div>
          <div className="text-sm font-semibold text-slate-900 truncate flex items-center gap-1.5">
            <span className="truncate">{selected.name}</span>
            <span className="font-mono-tabular text-[11px] font-normal text-slate-400 uppercase shrink-0">
              {selected.code}
            </span>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-labelledby={id}
          className={`absolute z-50 mt-2 w-72 sm:w-80 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="p-2.5 border-b border-slate-100">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search 75+ languages..."
                aria-label="Search languages"
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              />
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-50">
            {filteredLanguages.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-slate-500">
                No languages match "{query}".
              </div>
            ) : (
              filteredLanguages.map((lang) => {
                const isSelected = lang.code === value;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(lang.code);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                      isSelected ? 'bg-blue-50/70 text-blue-700' : 'hover:bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">
                        {lang.name}
                        <span className="ml-1.5 text-xs font-normal text-slate-500">
                          {lang.nativeName}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {lang.region} · {lang.code.toUpperCase()}
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
