import React, { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { AlertTriangle, Copy as CopyIcon, CheckCircle2, XCircle, Users, ChevronDown } from 'lucide-react';
import CellPicker from '@/components/bulkreg/CellPicker';

const ROW_H = 34;
const ROWNUM_W = 44;
const HEADER_H = 40;

const STATUS_STYLE = {
  Valid: 'bg-emerald-50',
  Warning: 'bg-amber-50',
  Error: 'bg-red-50',
  Duplicate: 'bg-orange-50',
  Registered: 'bg-emerald-50',
  Failed: 'bg-red-50',
  Skipped: 'bg-slate-100',
  Pending: 'bg-white',
};

const STATUS_BAR = {
  Valid: 'bg-emerald-500',
  Warning: 'bg-amber-500',
  Error: 'bg-red-500',
  Duplicate: 'bg-orange-500',
  Registered: 'bg-emerald-600',
  Failed: 'bg-red-600',
  Skipped: 'bg-slate-400',
  Pending: 'bg-transparent',
};

export default function BulkGrid({
  rows,
  fields,
  optionMap,
  activeCell,
  setActiveCell,
  range,
  setRange,
  selectedIds,
  setSelectedIds,
  onCellChange,
  onPasteMatrix,
  onClearRange,
  onCopyRange,
}) {
  const scrollRef = useRef(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(560);
  const dragAnchor = useRef(null);
  const [picker, setPicker] = useState(null);

  const openPicker = (rowId, field, anchorEl) => setPicker({ rowId, fieldKey: field.key, anchorEl });

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setViewportH(el.clientHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const indexById = useMemo(() => {
    const map = new Map();
    rows.forEach((row, index) => map.set(row.id, index));
    return map;
  }, [rows]);

  const start = Math.max(0, Math.floor(scrollTop / ROW_H) - 5);
  const end = Math.min(rows.length, start + Math.ceil(viewportH / ROW_H) + 10);
  const visible = rows.slice(start, end);

  const totalWidth = ROWNUM_W + fields.reduce((sum, f) => sum + f.width, 0);

  const isInRange = (rowId, colIndex) => {
    if (!range) return false;
    const r1 = indexById.get(range.anchor.rowId);
    const r2 = indexById.get(range.focus.rowId);
    if (r1 === undefined || r2 === undefined) return false;
    const [rMin, rMax] = r1 <= r2 ? [r1, r2] : [r2, r1];
    const [cMin, cMax] = range.anchor.colIndex <= range.focus.colIndex
      ? [range.anchor.colIndex, range.focus.colIndex]
      : [range.focus.colIndex, range.anchor.colIndex];
    if (rMin === rMax && cMin === cMax) return false;
    const rowIndex = indexById.get(rowId);
    return rowIndex >= rMin && rowIndex <= rMax && colIndex >= cMin && colIndex <= cMax;
  };

  const moveActive = (rowId, fieldKey, direction) => {
    const rowIndex = indexById.get(rowId);
    let colIndex = fields.findIndex((f) => f.key === fieldKey);
    if (rowIndex === undefined || colIndex < 0) return;

    if (direction === 'down') rowIndex + 1 < rows.length && (rowIndex += 1);
    else if (direction === 'up') rowIndex > 0 && (rowIndex -= 1);
    else if (direction === 'next') {
      if (colIndex + 1 < fields.length) colIndex += 1;
      else if (rowIndex + 1 < rows.length) { colIndex = 0; rowIndex += 1; }
    } else if (direction === 'prev') {
      if (colIndex > 0) colIndex -= 1;
      else if (rowIndex > 0) { colIndex = fields.length - 1; rowIndex -= 1; }
    }

    const target = rows[rowIndex];
    if (!target) return;
    const cell = { rowId: target.id, fieldKey: fields[colIndex].key, colIndex };
    setActiveCell(cell);
    setRange({ anchor: { rowId: cell.rowId, colIndex }, focus: { rowId: cell.rowId, colIndex } });

    const node = document.querySelector(`[data-cell="${target.id}:${fields[colIndex].key}"]`);
    if (node) {
      node.focus();
      if (typeof node.select === 'function' && node.tagName === 'INPUT') node.select();
      const rowEl = node.closest('tr');
      if (rowEl && scrollRef.current) {
        const container = scrollRef.current;
        const top = rowEl.offsetTop;
        if (top < container.scrollTop + HEADER_H) container.scrollTop = top - HEADER_H;
        else if (top + ROW_H > container.scrollTop + container.clientHeight) {
          container.scrollTop = top + ROW_H - container.clientHeight;
        }
      }
    }
  };

  const handleKeyDown = (e, row, field, colIndex) => {
    const tag = e.target.tagName;
    if (tag === 'SELECT') {
      if (e.key === 'Tab') return;
      if (e.key === 'Enter') { e.preventDefault(); moveActive(row.id, field.key, 'down'); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(row.id, field.key, 'down'); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(row.id, field.key, 'up'); }
    else if (e.key === 'Enter') { e.preventDefault(); moveActive(row.id, field.key, 'down'); }
    else if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      moveActive(row.id, field.key, 'next');
    } else if (e.key === 'Tab' && e.shiftKey) {
      e.preventDefault();
      moveActive(row.id, field.key, 'prev');
    } else if (e.key === 'Escape') {
      setRange(null);
    }
  };

  const handleContainerKeyDown = (e) => {
    const multi = range && (range.anchor.rowId !== range.focus.rowId || range.anchor.colIndex !== range.focus.colIndex);
    if (!multi) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onClearRange();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      onCopyRange();
    }
  };

  const handlePaste = (e) => {
    if (!activeCell) return;
    const text = e.clipboardData?.getData('text/plain') || '';
    if (!text.includes('\t') && !text.includes('\n')) return;
    e.preventDefault();
    const matrix = text
      .replace(/\r/g, '')
      .split('\n')
      .filter((line, i, arr) => !(i === arr.length - 1 && line.trim() === ''))
      .map((line) => line.split('\t'));
    onPasteMatrix(activeCell.rowId, activeCell.fieldKey, matrix);
  };

  const startRange = (row, field, colIndex, e) => {
    if (e.shiftKey && activeCell) {
      setRange({ anchor: { rowId: activeCell.rowId, colIndex: activeCell.colIndex ?? 0 }, focus: { rowId: row.id, colIndex } });
      return;
    }
    dragAnchor.current = { rowId: row.id, colIndex };
    setRange({ anchor: { rowId: row.id, colIndex }, focus: { rowId: row.id, colIndex } });
  };

  const extendRange = (row, colIndex) => {
    if (!dragAnchor.current) return;
    setRange({ anchor: dragAnchor.current, focus: { rowId: row.id, colIndex } });
  };

  useEffect(() => {
    const stop = () => { dragAnchor.current = null; };
    window.addEventListener('mouseup', stop);
    return () => window.removeEventListener('mouseup', stop);
  }, []);

  const renderEditor = (row, field, colIndex) => {
    const value = row[field.key] ?? '';
    const common = {
      'data-cell': `${row.id}:${field.key}`,
      onFocus: () => {
        setActiveCell({ rowId: row.id, fieldKey: field.key, colIndex });
        if (!dragAnchor.current) setRange({ anchor: { rowId: row.id, colIndex }, focus: { rowId: row.id, colIndex } });
      },
      onKeyDown: (e) => handleKeyDown(e, row, field, colIndex),
      className: 'w-full h-full bg-transparent px-1.5 text-[11px] outline-none focus:bg-primary/5',
    };

    if (field.type === 'date') {
      return (
        <input
          {...common}
          type="date"
          value={value}
          onChange={(e) => onCellChange(row.id, field.key, e.target.value)}
        />
      );
    }

    if (field.type === 'datetime') {
      return (
        <input
          {...common}
          type="datetime-local"
          value={String(value).slice(0, 16)}
          onChange={(e) => onCellChange(row.id, field.key, e.target.value, field)}
        />
      );
    }

    if (field.type === 'number') {
      return (
        <input
          {...common}
          type="number"
          value={value}
          onChange={(e) => onCellChange(row.id, field.key, e.target.value, field)}
        />
      );
    }

    if (field.type === 'enum' || field.type === 'lookup') {
      const isOpen = picker?.rowId === row.id && picker?.fieldKey === field.key;
      return (
        <div
          {...common}
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            if (isOpen) setPicker(null);
            else openPicker(row.id, field, e.currentTarget);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === ' ') {
              e.preventDefault();
              openPicker(row.id, field, e.currentTarget);
              return;
            }
            handleKeyDown(e, row, field, colIndex);
          }}
          className={cn(
            common.className,
            'flex cursor-pointer items-center justify-between gap-1 pr-1',
            !value && 'text-muted-foreground',
            isOpen && 'ring-1 ring-inset ring-primary'
          )}
        >
          <span className="truncate">{value || '—'}</span>
          <ChevronDown className="h-2.5 w-2.5 shrink-0 opacity-40" />
        </div>
      );
    }

    return (
      <input
        {...common}
        value={value}
        onChange={(e) => onCellChange(row.id, field.key, e.target.value)}
      />
    );
  };

  if (!rows.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center border rounded-xl bg-muted/10">
        <Users className="w-8 h-8 text-muted-foreground mb-3" />
        <p className="text-sm font-medium">No rows yet</p>
        <p className="text-xs text-muted-foreground mt-1">Add rows, paste from Excel, or import a file to begin.</p>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      onScroll={(e) => {
        setScrollTop(e.currentTarget.scrollTop);
        if (picker) setPicker(null);
      }}
      onPaste={handlePaste}
      onKeyDown={handleContainerKeyDown}
      className="doc-lines-scroll rounded-xl border bg-card"
      style={{ maxHeight: 'calc(100vh - 330px)', minHeight: 380 }}
    >
      <table className="border-separate border-spacing-0" style={{ width: totalWidth }}>
        <colgroup>
          <col style={{ width: ROWNUM_W }} />
          {fields.map(f => <col key={f.key} style={{ width: f.width }} />)}
        </colgroup>
        <thead>
          <tr>
            <th
              className="sticky left-0 top-0 z-40 border-b border-r bg-slate-100 px-1 text-[10px] font-semibold text-slate-600"
              style={{ height: HEADER_H }}
            >
              #
            </th>
            {fields.map((f, i) => (
              <th
                key={f.key}
                className={cn(
                  'sticky top-0 z-30 border-b border-r bg-slate-100 px-2 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-600',
                  i === 0 && 'sticky left-0 z-40'
                )}
                style={{ height: HEADER_H, left: i === 0 ? ROWNUM_W : undefined }}
                title={f.label}
              >
                <span className="truncate block">
                  {f.label}
                  {f.required && <span className="text-red-500 ml-0.5">*</span>}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {start > 0 && (
            <tr style={{ height: start * ROW_H }}>
              <td colSpan={fields.length + 1} className="p-0" />
            </tr>
          )}
          {visible.map((row) => {
            const rowIndex = indexById.get(row.id);
            const status = row._status || 'Pending';
            const isSelected = selectedIds.has(row.id);
            const duplicate = row._duplicate;
            return (
              <tr
                key={row.id}
                className={cn('group', STATUS_STYLE[status] || 'bg-white', isSelected && 'ring-1 ring-inset ring-primary/30')}
                style={{ height: ROW_H }}
              >
                <td
                  className="sticky left-0 z-20 border-b border-r bg-inherit p-0 text-center align-middle"
                  style={{ height: ROW_H }}
                >
                  <div className="flex h-full items-center justify-center gap-1">
                    <span className={cn('h-full w-[3px]', STATUS_BAR[status])} />
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={(e) => {
                        const next = new Set(selectedIds);
                        if (e.target.checked) next.add(row.id); else next.delete(row.id);
                        setSelectedIds(next);
                      }}
                      className="h-3 w-3 cursor-pointer accent-primary"
                    />
                    <span className="text-[10px] text-muted-foreground tabular-nums w-4">{rowIndex + 1}</span>
                  </div>
                </td>
                {fields.map((field, colIndex) => {
                  const isActive = activeCell?.rowId === row.id && activeCell?.fieldKey === field.key;
                  const error = (row._errors || []).find(e => e.field === field.key);
                  const warning = (row._warnings || []).find(w => w.field === field.key);
                  const inRange = isInRange(row.id, colIndex);
                  return (
                    <td
                      key={field.key}
                      onMouseDown={(e) => startRange(row, field, colIndex, e)}
                      onMouseEnter={() => extendRange(row, colIndex)}
                      title={error?.message || warning?.message || duplicate?.message || ''}
                      className={cn(
                        'border-b border-r p-0 align-middle',
                        colIndex === 0 && 'sticky z-20 bg-inherit',
                        inRange && 'bg-primary/10',
                        isActive && 'outline outline-2 -outline-offset-2 outline-primary'
                      )}
                      style={{ height: ROW_H, left: colIndex === 0 ? ROWNUM_W : undefined }}
                    >
                      <div className="relative h-full w-full">
                        {renderEditor(row, field, colIndex)}
                        {error && <span className="pointer-events-none absolute right-0.5 top-1 h-1.5 w-1.5 rounded-full bg-red-500" />}
                        {!error && warning && <span className="pointer-events-none absolute right-0.5 top-1 h-1.5 w-1.5 rounded-full bg-amber-500" />}
                      </div>
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {end < rows.length && (
            <tr style={{ height: (rows.length - end) * ROW_H }}>
              <td colSpan={fields.length + 1} className="p-0" />
            </tr>
          )}
        </tbody>
      </table>

      {picker && (() => {
        const pickedRow = rows.find(r => r.id === picker.rowId);
        const pickedField = fields.find(f => f.key === picker.fieldKey);
        if (!pickedRow || !pickedField) return null;
        const options = pickedField.type === 'enum' ? pickedField.options : (optionMap[pickedField.lookup] || []);
        return (
          <CellPicker
            anchorEl={picker.anchorEl}
            options={options}
            value={pickedRow[pickedField.key] || ''}
            width={Math.max(220, pickedField.width)}
            onSelect={(next) => onCellChange(pickedRow.id, pickedField.key, next, pickedField)}
            onClose={() => setPicker(null)}
          />
        );
      })()}

      <div className="pointer-events-none sticky bottom-0 left-0 z-30 flex flex-wrap items-center gap-3 border-t bg-background/95 px-3 py-1.5 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3 text-emerald-600" /> Valid</span>
        <span className="flex items-center gap-1"><AlertTriangle className="h-3 w-3 text-amber-500" /> Warning</span>
        <span className="flex items-center gap-1"><XCircle className="h-3 w-3 text-red-500" /> Invalid</span>
        <span className="flex items-center gap-1"><CopyIcon className="h-3 w-3 text-orange-500" /> Duplicate</span>
        <span className="ml-auto">Hover a cell marker to read the message</span>
      </div>
    </div>
  );
}