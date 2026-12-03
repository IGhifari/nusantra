'use client';

import { useEffect, useRef, useState } from 'react';

export default function StopAutocomplete({
  label,
  placeholder,
  stops,
  valueId,
  onSelect,
  markerVariant = 'solid', // 'solid' | 'ring'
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
      <div className="flex min-h-[42px] items-center gap-2.5 rounded-xl border border-transparent bg-[#f6f6f7] px-3 transition focus-within:border-zinc-900 focus-within:bg-white">
        <span
          aria-hidden="true"
          className={
            markerVariant === 'ring'
              ? 'h-2.5 w-2.5 shrink-0 rounded-full border-2 border-zinc-900 bg-white'
              : 'h-2.5 w-2.5 shrink-0 rounded-full bg-zinc-900'
          }
        />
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
          className="w-full bg-transparent text-[13px] font-medium text-zinc-900 outline-none placeholder:font-normal placeholder:text-zinc-400"
        />
        {selected && (
          <span className="shrink-0 rounded-md bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-zinc-700">
            {selected.mode === 'krl' ? 'KRL' : 'TJ'}
          </span>
        )}
      </div>

      {open && (
        <ul className="tc-scroll absolute left-0 right-0 z-40 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-1 shadow-[0_14px_36px_-10px_rgba(0,0,0,0.16)]">
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-xs text-zinc-500">Tidak ada stasiun/halte cocok.</li>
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
                  className="flex min-h-[38px] w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-[13px] transition hover:bg-[#f6f6f7]"
                >
                  <span className="truncate font-medium text-zinc-900">{stop.name}</span>
                  <span
                    className={`ml-2 shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      stop.mode === 'krl'
                        ? 'bg-zinc-900 text-white'
                        : 'bg-[#e9d5ff] text-purple-950'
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
