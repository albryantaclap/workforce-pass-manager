import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import {
  Plus, Rows3, Copy, Trash2, ClipboardPaste, Eraser, Undo2, Redo2, Columns3, ChevronDown,
  Save, ShieldCheck, UserPlus, Upload, Replace, ArrowDownToLine, Scissors, Loader2, Check,
} from 'lucide-react';

export default function BulkToolbar({
  rowCount, selectedCount, canUndo, canRedo, busy, dirty,
  onAddRows, onDuplicate, onDeleteSelected, onPasteMatrix, onClearAll,
  onUndo, onRedo, onCustomizeColumns, onImport, onFindReplace, onFillDown,
  onTrimSpaces, onValidate, onRegister, onSaveDraft,
}) {
  const [customOpen, setCustomOpen] = useState(false);
  const [customCount, setCustomCount] = useState('25');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');

  const applyCustomRows = () => {
    const count = Math.max(1, Math.min(1000, Number(customCount) || 0));
    onAddRows(count);
    setCustomOpen(false);
  };

  const applyPaste = () => {
    const matrix = pasteText
      .replace(/\r/g, '')
      .split('\n')
      .filter((line, i, arr) => !(i === arr.length - 1 && line.trim() === ''))
      .map(line => line.split('\t'));
    if (matrix.length) onPasteMatrix(null, null, matrix);
    setPasteOpen(false);
    setPasteText('');
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border bg-card p-2">
      <Button size="sm" className="h-8 text-xs" onClick={() => onAddRows(1)}>
        <Plus className="w-3.5 h-3.5 mr-1" /> Add Row
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" className="h-8 text-xs">
            <Rows3 className="w-3.5 h-3.5 mr-1" /> Add Rows <ChevronDown className="w-3 h-3 ml-1" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-44">
          <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Add empty rows</DropdownMenuLabel>
          {[10, 50, 100].map(n => (
            <DropdownMenuItem key={n} onClick={() => onAddRows(n)}>Add {n} Rows</DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setCustomOpen(true)}>Custom Number…</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={onDuplicate} disabled={!selectedCount}>
        <Copy className="w-3.5 h-3.5 mr-1" /> Duplicate Row
      </Button>
      <Button size="sm" variant="outline" className="h-8 text-xs text-red-600 hover:text-red-700" onClick={onDeleteSelected} disabled={!selectedCount}>
        <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete Selected
      </Button>
      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setPasteOpen(true)}>
        <ClipboardPaste className="w-3.5 h-3.5 mr-1" /> Paste from Excel
      </Button>
      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={onClearAll} disabled={!rowCount}>
        <Eraser className="w-3.5 h-3.5 mr-1" /> Clear All
      </Button>

      <div className="mx-1 h-6 w-px bg-border" />

      <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)">
        <Undo2 className="w-4 h-4" />
      </Button>
      <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Y)">
        <Redo2 className="w-4 h-4" />
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" className="h-8 text-xs">
            <Columns3 className="w-3.5 h-3.5 mr-1" /> More <ChevronDown className="w-3 h-3 ml-1" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-52">
          <DropdownMenuItem onClick={onCustomizeColumns}><Columns3 className="w-3.5 h-3.5 mr-2" /> Customize Columns</DropdownMenuItem>
          <DropdownMenuItem onClick={() => setFindOpen(true)}><Replace className="w-3.5 h-3.5 mr-2" /> Find &amp; Replace</DropdownMenuItem>
          <DropdownMenuItem onClick={onFillDown}><ArrowDownToLine className="w-3.5 h-3.5 mr-2" /> Fill Down (Ctrl+D)</DropdownMenuItem>
          <DropdownMenuItem onClick={onTrimSpaces}><Scissors className="w-3.5 h-3.5 mr-2" /> Trim Extra Spaces</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onImport}><Upload className="w-3.5 h-3.5 mr-2" /> Import Excel / CSV</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={onSaveDraft} disabled={busy || !rowCount}>
          {busy ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />} Save Draft
        </Button>
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={onValidate} disabled={busy || !rowCount}>
          <ShieldCheck className="w-3.5 h-3.5 mr-1" /> Validate Records
        </Button>
        <Button size="sm" className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700" onClick={onRegister} disabled={busy || !rowCount}>
          {busy ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <UserPlus className="w-3.5 h-3.5 mr-1" />} Register Personnel
        </Button>
      </div>

      {/* Custom number of rows */}
      <Dialog open={customOpen} onOpenChange={setCustomOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle className="text-base">Custom number of rows</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <Label className="text-xs">How many rows do you want to add?</Label>
            <Input type="number" min="1" max="1000" value={customCount} onChange={e => setCustomCount(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCustomOpen(false)}>Cancel</Button>
            <Button onClick={applyCustomRows}>Add Rows</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Paste from Excel */}
      <Dialog open={pasteOpen} onOpenChange={setPasteOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle className="text-base">Paste from Excel</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Copy the rows in Excel, then paste below. Each line becomes one row, and the columns fill in grid order
              starting at Full Name. You can also paste directly into any grid cell.
            </p>
            <Textarea
              value={pasteText}
              onChange={e => setPasteText(e.target.value)}
              rows={10}
              placeholder="Paste Excel rows here (Tab separated)…"
              className="font-mono text-[11px]"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPasteOpen(false)}>Cancel</Button>
            <Button onClick={applyPaste} disabled={!pasteText.trim()}>Paste into Grid</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Find & replace */}
      <Dialog open={findOpen} onOpenChange={setFindOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="text-base">Find &amp; Replace</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Find</Label>
              <Input value={findText} onChange={e => setFindText(e.target.value)} placeholder="Text to find" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Replace with</Label>
              <Input value={replaceText} onChange={e => setReplaceText(e.target.value)} placeholder="Replacement (blank clears it)" />
            </div>
            <p className="text-[11px] text-muted-foreground">Runs on every cell of the grid. Matching ignores upper / lower case.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFindOpen(false)}>Cancel</Button>
            <Button
              onClick={() => { onFindReplace(findText, replaceText); setFindOpen(false); }}
              disabled={!findText.trim()}
            >
              <Check className="w-4 h-4 mr-1" /> Replace All
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}