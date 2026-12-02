'use client';

import { useEffect, useRef, useState } from 'react';

export default function StopAutocomplete({
  label,
  placeholder,
  stops,
  valueId,
  onSelect,
  dotColor = 'bg-emerald-500',
}) {
  const selected = stops.find((s) => String(s.id) === String(valueId)) || null;
  const [text, setText] = useState(selected ? selected.name : '');
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    setText(selected ? selected.name : '');
  }, [selected?.id, selected?.name]);

  useEffect(() => {
    function handleOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
        setText(selected ? selected.name : '');
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [selected]);

  const query = text.trim().toLowerCase();
  const filtered = stops
    .filter((s) => {
      if (!query || (selected && text === selected.name)) return true;
      return (
        s.name.toLowerCase().includes(query) ||
        (s.code && s.code.toLowerCase().includes(query)) ||
        s.mode.toLowerCase().includes(query)
      );
    })
    .slice(0, 12);

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 transition focus-within:border-blue-600 focus-within:bg-white dark:border-slate-700 dark:bg-slate-900 dark:focus-within:bg-slate-950">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} aria-hidden="true" />
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-label={label}
          value={text}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            if (selected && text === selected.name) setText('');
          }}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
        />
        {selected && (
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
              selected.mode === 'krl'
                ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
            }`}
          >
            {selected.mode === 'krl' ? 'KRL' : 'TJ'}
          </span>
        )}
      </div>

      {open && (
        <ul className="absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-xs text-slate-500">Tidak ada stasiun/halte cocok.</li>
          ) : (
            filtered.map((stop) => (
              <li key={stop.id}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSelect(String(stop.id));
                    setText(stop.name);
                    setOpen(false);
                  }}
                  className="flex min-h-[40px] w-full items-center justify-between px-3 py-1.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                    {stop.name}
                  </span>
                  <span
                    className={`ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      stop.mode === 'krl'
                        ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                        : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                    }`}
                  >
                    {stop.mode === 'krl' ? `KRL ${stop.code || ''}` : `TJ ${stop.code || ''}`}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
