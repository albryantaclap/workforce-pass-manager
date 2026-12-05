import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import AnchoredDropdown from '@/components/common/AnchoredDropdown';

/**
 * Searchable dropdown used by the bulk registration grid.
 *
 * The panel is anchored to the cell that opened it, so it follows the table
 * while scrolling and is never clipped by the grid's overflow. Typing filters
 * the list; a value that is not in the list can still be used, so legacy
 * spellings are never lost.
 */
export default function CellPicker({ anchorEl, options, value, onSelect, onClose, width = 240 }) {
  const anchorRef = useMemo(() => ({ current: anchorEl }), [anchorEl]);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);

  const list = useMemo(
    () => (options || []).map((o) => (o && typeof o === 'object'
      ? { value: String(o.value ?? ''), label: String(o.label ?? o.value ?? '') }
      : { value: String(o ?? ''), label: String(o ?? '') })),
    [options]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(o => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q));
  }, [list, query]);

  useEffect(() => { setHighlight(0); }, [query]);

  const typed = query.trim();
  const exact = filtered.some(o => o.value.toLowerCase() === typed.toLowerCase());

  const choose = (next) => {
    onSelect(next);
    onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight(h => Math.min(h + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight(h => Math.max(h - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[highlight]) choose(filtered[highlight].value);
      else if (typed) choose(typed);
    } else if (e.key === 'Tab') {
      onClose();
    }
    e.stopPropagation();
  };

  return (
    <AnchoredDropdown anchorRef={anchorRef} open onClose={onClose} width={width} maxHeight={280}>
      <div className="border-b p-1.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-1.5 top-1.5 h-3 w-3 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search…"
            className="h-7 w-full rounded border bg-background pl-6 pr-2 text-[11px] outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        <button
          type="button"
          onClick={() => choose('')}
          className="flex w-full items-center px-2 py-1 text-left text-[11px] text-muted-foreground hover:bg-muted"
        >
          — Clear
        </button>
        {filtered.map((o, index) => (
          <button
            key={`${o.value}-${index}`}
            type="button"
            onMouseEnter={() => setHighlight(index)}
            onClick={() => choose(o.value)}
            className={cn(
              'flex w-full items-center gap-1 px-2 py-1 text-left text-[11px] hover:bg-muted',
              index === highlight && 'bg-primary/10',
              o.value === value && 'font-semibold text-primary'
            )}
          >
            <span className="truncate">{o.label}</span>
            {o.value === value && <Check className="ml-auto h-3 w-3 shrink-0" />}
          </button>
        ))}
        {typed && !exact && (
          <button
            type="button"
            onClick={() => choose(typed)}
            className="flex w-full items-center gap-1 px-2 py-1 text-left text-[11px] text-primary hover:bg-primary/5"
          >
            <span className="truncate">Use “{typed}”</span>
          </button>
        )}
        {!filtered.length && !typed && (
          <p className="px-2 py-2 text-[11px] text-muted-foreground">No options yet — add them in the Admin Panel.</p>
        )}
      </div>
    </AnchoredDropdown>
  );
}