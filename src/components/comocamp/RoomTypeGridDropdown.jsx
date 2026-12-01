import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Check, ChevronDown, Search, BedDouble } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Searchable single-select Room Type dropdown for the COMO Camp Edit Grid.
 *
 * Options come from Admin Panel → Lookups → COMO Room Types (active only),
 * passed in through `options` (from useLookupOptions → roomTypeOptions).
 * The value written is the same `como_room_type` field the Personnel Form uses,
 * so a change here is reflected on the form and vice versa.
 */
export default function RoomTypeGridDropdown({
  value,
  onChange,
  options = [],
  placeholder = 'Room type…',
  className,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const valueUpper = (value || '').trim().toUpperCase();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(o =>
      (o.label || '').toLowerCase().includes(q) || (o.value || '').toLowerCase().includes(q)
    );
  }, [options, search]);

  useEffect(() => {
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false); setSearch('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  const handleSelect = (val) => {
    onChange(val);
    setOpen(false);
    setSearch('');
  };

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          'flex w-full items-center justify-between gap-1 rounded border border-input bg-background px-1.5 py-1 text-xs',
          'focus:outline-none focus:ring-1 focus:ring-primary',
          !value && 'text-muted-foreground'
        )}
      >
        <span className="flex items-center gap-1 truncate min-w-0">
          <BedDouble className="w-3 h-3 text-indigo-500 shrink-0" />
          <span className="truncate uppercase">{value || placeholder}</span>
        </span>
        <ChevronDown className={cn('w-3 h-3 opacity-60 shrink-0 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-48 rounded-md border bg-popover shadow-md">
          <div className="flex items-center border-b px-2">
            <Search className="w-3 h-3 text-muted-foreground shrink-0" />
            <input
              ref={inputRef}
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); setSearch(''); } }}
              placeholder="Search…"
              className="flex-1 h-8 px-2 text-xs bg-transparent border-0 outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="max-h-52 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="py-6 px-2 text-center text-xs text-muted-foreground">
                No room types. Add them in Admin Panel → Lookups → COMO Room Types.
              </div>
            ) : (
              filtered.map(opt => {
                const selected = (opt.value || '').toUpperCase() === valueUpper;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelect(opt.value)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs',
                      selected ? 'bg-accent text-accent-foreground' : 'hover:bg-accent'
                    )}
                  >
                    <span
                      className={cn(
                        'w-3.5 h-3.5 rounded-sm border flex items-center justify-center shrink-0',
                        selected ? 'bg-primary border-primary' : 'border-input'
                      )}
                    >
                      {selected && <Check className="w-2.5 h-2.5 text-primary-foreground" />}
                    </span>
                    <span className="truncate uppercase">{opt.label}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}