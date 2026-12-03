'use client';

import { useEffect, useId, useRef, useState } from 'react';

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
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef(null);
  const listboxId = useId();

  useEffect(() => {
    setText(selected ? selected.name : '');
  }, [selected?.id, selected?.name]);

  useEffect(() => {
    function handleOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
        setActiveIndex(-1);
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

  function selectStop(stop) {
    onSelect(String(stop.id));
    setText(stop.name);
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(e) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      setActiveIndex(0);
      e.preventDefault();
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length === 0 ? -1 : (prev + 1) % filtered.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length === 0 ? -1 : (prev - 1 + filtered.length) % filtered.length
      );
    } else if (e.key === 'Enter' && activeIndex >= 0 && filtered[activeIndex]) {
      e.preventDefault();
      selectStop(filtered[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
      setText(selected ? selected.name : '');
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-transparent bg-[#f6f6f7] px-3 transition-colors focus-within:border-zinc-900 focus-within:bg-white">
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
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={
            open && activeIndex >= 0 && filtered[activeIndex]
              ? `${listboxId}-opt-${filtered[activeIndex].id}`
              : undefined
          }
          aria-label={label}
          value={text}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(-1);
            if (selected && text === selected.name) setText('');
          }}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="w-full bg-transparent text-[13.5px] font-medium text-zinc-900 outline-none placeholder:font-normal placeholder:text-zinc-500 focus-visible:outline-none"
        />
        {selected && (
          <span className="shrink-0 rounded-md bg-zinc-200 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-zinc-800">
            {selected.mode === 'transjakarta' ? 'TJ' : selected.mode.toUpperCase()}
          </span>
        )}
      </div>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={`Pilihan ${label}`}
          className="tc-scroll absolute left-0 right-0 z-40 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-1 shadow-[0_14px_36px_-10px_rgba(0,0,0,0.16)]"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-zinc-600">Tidak ada stasiun/halte cocok.</li>
          ) : (
            filtered.map((stop, idx) => {
              const isHighlighted = idx === activeIndex;
              const isSelected = selected && Number(selected.id) === Number(stop.id);
              return (
                <li
                  key={stop.id}
                  id={`${listboxId}-opt-${stop.id}`}
                  role="option"
                  aria-selected={Boolean(isSelected)}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectStop(stop);
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                      isHighlighted ? 'bg-zinc-200/80' : 'hover:bg-[#f6f6f7]'
                    }`}
                  >
                    <span className="truncate font-medium text-zinc-900">{stop.name}</span>
                    <span
                      className={`ml-2 shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold uppercase ${
                        stop.mode === 'krl'
                          ? 'bg-zinc-900 text-white'
                          : stop.mode === 'mrt'
                            ? 'bg-[#0D9488] text-white'
                            : stop.mode === 'lrt'
                              ? 'bg-[#EA580C] text-white'
                              : 'bg-[#e9d5ff] text-purple-950'
                      }`}
                    >
                      {stop.mode === 'transjakarta'
                        ? `TJ ${stop.code || ''}`
                        : `${stop.mode.toUpperCase()} ${stop.code || ''}`}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
