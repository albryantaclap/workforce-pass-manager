import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/components/ui/use-toast';
import { usePermissions } from '@/lib/usePermissions';
import { useLookupOptions } from '@/hooks/useLookupOptions';
import BulkGrid from '@/components/bulkreg/BulkGrid';
import BulkToolbar from '@/components/bulkreg/BulkToolbar';
import CommonInfoPanel from '@/components/bulkreg/CommonInfoPanel';
import ImportDialog from '@/components/bulkreg/ImportDialog';
import RegistrationSummaryDialog from '@/components/bulkreg/RegistrationSummaryDialog';
import BulkBatchesPanel from '@/components/bulkreg/BulkBatchesPanel';
import DuplicateReviewDialog from '@/components/bulkreg/DuplicateReviewDialog';
import {
  BULK_FIELDS, emptyBulkRow, normalizeBulkRow, validateBulkRow, normalizeDateValue, normalizeDateTimeValue,
  chunkArray, downloadBatchResultReport, IDENTIFIER_LABELS,
} from '@/lib/bulkPersonnel';
import {
  ArrowLeft, Table2, History, ShieldCheck, CheckCircle2, AlertTriangle, XCircle, Copy,
  Download, FileSpreadsheet, UserPlus, RefreshCw, Loader2,
} from 'lucide-react';

const toArray = (res) => (Array.isArray(res) ? res : (res?.items || []));
const newRow = () => ({ ...emptyBulkRow(), id: crypto.randomUUID(), _status: 'Pending', _errors: [], _warnings: [], _duplicate: null });
const IDENTIFIER_KEYS = ['qid_no', 'staff_no', 'pid', 'pp_no'];
const ALL_KEYS = BULK_FIELDS.map(f => f.key);

const pickPayload = (row) => {
  const payload = {};
  ALL_KEYS.forEach((key) => { payload[key] = row[key] ?? ''; });
  return payload;
};

const recordToRow = (record) => ({
  ...emptyBulkRow(),
  ...(record.payload || {}),
  id: crypto.randomUUID(),
  _status: record.status || 'Pending',
  _errors: record.errors || [],
  _warnings: record.warnings || [],
  _duplicate: record.status === 'Duplicate'
    ? { employee_id: record.duplicate_of, employee_name: record.duplicate_name, field: record.duplicate_field, message: record.message }
    : null,
});

export default function BulkPersonnelRegister() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { canEdit } = usePermissions();
  const lookups = useLookupOptions();

  const [rows, setRows] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [activeCell, setActiveCell] = useState(null);
  const [range, setRange] = useState(null);
  const [common, setCommon] = useState({});
  const [batchId, setBatchId] = useState(null);
  const [batchRef, setBatchRef] = useState('');
  const [batchName, setBatchName] = useState('');
  const [method, setMethod] = useState('Manual Bulk Entry');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('grid');
  const [statusFilter, setStatusFilter] = useState('all');
  const [importOpen, setImportOpen] = useState(false);
  const [duplicatesOpen, setDuplicatesOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [resultBatch, setResultBatch] = useState(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [refreshKey, setRefreshKey] = useState(0);
  const [, setHistoryTick] = useState(0);

  const [visibleKeys, setVisibleKeys] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('bulkRegColumnsV2') || 'null');
      const kept = Array.isArray(saved) ? saved.filter(k => ALL_KEYS.includes(k)) : [];
      if (kept.length) return kept;
    } catch (e) { /* ignore */ }
    return ALL_KEYS;
  });

  const undoStack = useRef([]);
  const redoStack = useRef([]);
  const lastEditCell = useRef(null);

  useEffect(() => {
    localStorage.setItem('bulkRegColumnsV2', JSON.stringify(visibleKeys));
  }, [visibleKeys]);

  const { data: positionRows = [] } = useQuery({
    queryKey: ['bulk-positions'],
    queryFn: async () => toArray(await base44.entities.LookupPosition.filter({ is_active: true }, { limit: 2000 })),
    staleTime: 120000,
  });

  const positionOptions = useMemo(
    () => [...new Set(positionRows.map(p => p.name).filter(Boolean))].sort().map(name => ({ value: name, label: name })),
    [positionRows]
  );

  const optionMap = useMemo(() => ({
    company: lookups.companyOptions,
    company_type: lookups.companyTypeOptions,
    department: lookups.departmentOptions,
    location: lookups.locationOptions,
    nationality: lookups.nationalityOptions,
    position: positionOptions,
    room_type: lookups.roomTypeOptions,
    rlic_status: lookups.rlicStatusOptions,
    pid_status: lookups.pidStatusOptions,
    ftw_result: lookups.medicalResultOptions,
    training_status: lookups.trainingStatusOptions,
  }), [lookups, positionOptions]);

  const refs = useMemo(() => ({
    companies: lookups.companyOptions,
    companyTypes: lookups.companyTypeOptions,
    departments: lookups.departmentOptions,
    locations: lookups.locationOptions,
    nationalities: lookups.nationalityOptions,
    positions: positionOptions,
    roomTypes: lookups.roomTypeOptions,
    rlicStatuses: lookups.rlicStatusOptions,
    pidStatuses: lookups.pidStatusOptions,
    medicalResults: lookups.medicalResultOptions,
    trainingStatuses: lookups.trainingStatusOptions,
  }), [lookups, positionOptions]);

  const fields = useMemo(() => BULK_FIELDS.filter(f => visibleKeys.includes(f.key)), [visibleKeys]);

  /* ───────────────── Undo / redo ───────────────── */
  const pushHistory = useCallback((snapshot) => {
    undoStack.current.push(snapshot);
    if (undoStack.current.length > 40) undoStack.current.shift();
    redoStack.current = [];
    setHistoryTick(t => t + 1);
  }, []);

  const commit = useCallback((updater) => {
    setRows((prev) => {
      pushHistory(prev);
      const next = typeof updater === 'function' ? updater(prev) : updater;
      return next;
    });
    setDirty(true);
  }, [pushHistory]);

  const undo = () => {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current.push(rows);
    setRows(previous);
    setDirty(true);
    setHistoryTick(t => t + 1);
  };

  const redo = () => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(rows);
    setRows(next);
    setDirty(true);
    setHistoryTick(t => t + 1);
  };

  /* ───────────────── Row operations ───────────────── */
  const addRows = (count) => {
    commit(prev => [...prev, ...Array.from({ length: count }, newRow)]);
  };

  const duplicateSelected = () => {
    if (!selectedIds.size) return;
    commit((prev) => {
      const out = [];
      prev.forEach((row) => {
        out.push(row);
        if (selectedIds.has(row.id)) {
          const copy = { ...row, id: crypto.randomUUID(), _status: 'Pending', _errors: [], _warnings: [], _duplicate: null };
          if (copy.qid_no) copy.qid_no = '';
          out.push(copy);
        }
      });
      return out;
    });
  };

  const deleteSelected = () => {
    if (!selectedIds.size) return;
    commit(prev => prev.filter(row => !selectedIds.has(row.id)));
    setSelectedIds(new Set());
  };

  const clearAll = () => {
    if (!rows.length) return;
    if (!window.confirm('Clear every row in this draft? Nothing is saved until you register.')) return;
    commit([]);
    setSelectedIds(new Set());
  };

  const resetRowValidation = (row) => ({ ...row, _status: 'Pending', _errors: [], _warnings: [], _duplicate: null });

  const onCellChange = (rowId, key, value, field) => {
    const cellTag = `${rowId}:${key}`;
    if (lastEditCell.current !== cellTag) {
      pushHistory(rows);
      lastEditCell.current = cellTag;
    }
    setRows(prev => prev.map((row) => {
      if (row.id !== rowId) return row;
      const next = resetRowValidation({ ...row, [key]: value });
      if (field?.type === 'date') next[key] = normalizeDateValue(value);
      if (field?.type === 'datetime') next[key] = normalizeDateTimeValue(value);
      return next;
    }));
    setDirty(true);
  };

  const pasteMatrix = (startRowId, startFieldKey, matrix) => {
    if (!matrix?.length) return;
    commit((prev) => {
      const out = [...prev];
      let rowIndex = startRowId ? out.findIndex(r => r.id === startRowId) : 0;
      let colIndex = startFieldKey ? fields.findIndex(f => f.key === startFieldKey) : 0;
      if (rowIndex < 0) rowIndex = 0;
      if (colIndex < 0) colIndex = 0;
      while (out.length < rowIndex + matrix.length) out.push(newRow());

      matrix.forEach((cells, r) => {
        cells.forEach((cell, c) => {
          const field = fields[colIndex + c];
          if (!field) return;
          const raw = String(cell ?? '').trim();
          out[rowIndex + r] = resetRowValidation({
            ...out[rowIndex + r],
            [field.key]: field.type === 'date' ? normalizeDateValue(raw)
              : field.type === 'datetime' ? normalizeDateTimeValue(raw)
                : raw,
          });
        });
      });
      return out;
    });
  };

  const rangeBounds = useCallback(() => {
    if (!range) return null;
    const r1 = rows.findIndex(r => r.id === range.anchor.rowId);
    const r2 = rows.findIndex(r => r.id === range.focus.rowId);
    if (r1 < 0 || r2 < 0) return null;
    return {
      rMin: Math.min(r1, r2),
      rMax: Math.max(r1, r2),
      cMin: Math.min(range.anchor.colIndex, range.focus.colIndex),
      cMax: Math.max(range.anchor.colIndex, range.focus.colIndex),
    };
  }, [range, rows]);

  const clearRange = () => {
    const bounds = rangeBounds();
    if (!bounds) return;
    commit(prev => prev.map((row, index) => {
      if (index < bounds.rMin || index > bounds.rMax) return row;
      const next = resetRowValidation({ ...row });
      for (let c = bounds.cMin; c <= bounds.cMax; c += 1) {
        const field = fields[c];
        if (field) next[field.key] = '';
      }
      return next;
    }));
  };

  const copyRange = async () => {
    const bounds = rangeBounds();
    if (!bounds) return;
    const lines = [];
    for (let r = bounds.rMin; r <= bounds.rMax; r += 1) {
      const cells = [];
      for (let c = bounds.cMin; c <= bounds.cMax; c += 1) {
        const field = fields[c];
        cells.push(field ? String(rows[r][field.key] ?? '') : '');
      }
      lines.push(cells.join('\t'));
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast({ title: 'Copied', description: `${lines.length} row(s) copied from the grid.` });
    } catch (e) {
      toast({ title: 'Copy blocked by the browser', description: 'Use Ctrl+C on a single cell instead.', variant: 'destructive' });
    }
  };

  const fillDown = () => {
    const bounds = rangeBounds();
    if (!bounds || bounds.rMax === bounds.rMin) return;
    commit(prev => prev.map((row, index) => {
      if (index <= bounds.rMin || index > bounds.rMax) return row;
      const next = { ...row };
      for (let c = bounds.cMin; c <= bounds.cMax; c += 1) {
        const field = fields[c];
        if (field) next[field.key] = prev[bounds.rMin][field.key];
      }
      return resetRowValidation(next);
    }));
  };

  const trimSpaces = () => {
    commit(prev => prev.map(row => normalizeBulkRow(row)));
    toast({ title: 'Spaces trimmed', description: 'Extra spaces removed from every cell.' });
  };

  const findReplace = (find, replace) => {
    if (!find) return;
    const needle = find.toLowerCase();
    let hits = 0;
    commit(prev => prev.map((row) => {
      const next = { ...row };
      ALL_KEYS.forEach((key) => {
        const value = String(next[key] ?? '');
        if (value.toLowerCase().includes(needle)) {
          next[key] = value.replace(new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), replace);
          hits += 1;
        }
      });
      return hits ? resetRowValidation(next) : next;
    }));
    toast({ title: 'Replace complete', description: `${hits} cell(s) updated.` });
  };

  const applyCommon = (mode) => {
    const values = Object.fromEntries(
      Object.entries(common).filter(([, value]) => value !== '' && value !== undefined && value !== null)
    );
    if (!Object.keys(values).length) {
      toast({ title: 'Nothing to apply', description: 'Choose at least one common value first.' });
      return;
    }
    if (mode === 'all' && rows.some(row => Object.keys(values).some(key => String(row[key] || '').trim()))) {
      const confirmed = window.confirm('Some rows already have values in these fields. Overwrite them?');
      if (!confirmed) return;
    }
    commit(prev => prev.map((row) => {
      if (mode === 'selected' && !selectedIds.has(row.id)) return row;
      const next = { ...row };
      Object.entries(values).forEach(([key, value]) => {
        if (mode === 'empty' && String(next[key] || '').trim()) return;
        next[key] = value;
      });
      return resetRowValidation(next);
    }));
    toast({
      title: 'Common information applied',
      description: mode === 'selected' ? `Applied to ${selectedIds.size} selected row(s).` : mode === 'empty' ? 'Applied to empty cells only.' : 'Applied to all rows.',
    });
  };

  /* ───────────────── Validation ───────────────── */
  const runValidation = async () => {
    const local = rows.map((row) => {
      const { errors, warnings } = validateBulkRow(row, refs);
      return {
        ...row,
        _errors: errors,
        _warnings: warnings,
        _duplicate: null,
        _status: errors.length ? 'Error' : warnings.length ? 'Warning' : 'Valid',
      };
    });

    // Duplicates inside the batch itself
    const seen = new Map();
    const withBatchDuplicates = local.map((row, index) => {
      if (row._status === 'Error') return row;
      for (const key of IDENTIFIER_KEYS) {
        const value = String(row[key] || '').trim().toUpperCase();
        if (!value) continue;
        if (seen.has(value)) {
          return {
            ...row,
            _status: 'Duplicate',
            _duplicate: {
              within_batch: true,
              row_index: seen.get(value),
              field: IDENTIFIER_LABELS[key],
              message: `Duplicate of row ${seen.get(value) + 1} in this batch (${IDENTIFIER_LABELS[key]})`,
            },
          };
        }
      }
      IDENTIFIER_KEYS.forEach((key) => {
        const value = String(row[key] || '').trim().toUpperCase();
        if (value) seen.set(value, index);
      });
      return row;
    });

    // Duplicates against existing personnel — enforced by the backend
    const checked = [...withBatchDuplicates];
    const payloads = checked.map((row, index) => ({ index, payload: pickPayload(row) }));
    for (const part of chunkArray(payloads, 400)) {
      const response = await base44.functions.invoke('bulkPersonnel', {
        action: 'validate',
        rows: part.map(p => p.payload),
      });
      const results = response.data?.results || [];
      results.forEach((result, position) => {
        const target = part[position];
        if (!target) return;
        const duplicate = result.duplicate;
        if (!duplicate || checked[target.index]._status === 'Error') return;
        checked[target.index] = {
          ...checked[target.index],
          _status: 'Duplicate',
          _duplicate: {
            ...duplicate,
            message: duplicate.within_batch
              ? `Duplicate of row ${(duplicate.row_index ?? 0) + 1} in this batch (${duplicate.field})`
              : `Already in the Master List: ${duplicate.employee_name || 'existing personnel'} (${duplicate.field})`,
          },
        };
      });
    }

    setRows(checked);
    setDirty(true);
    return checked;
  };

  const counts = useMemo(() => {
    const summary = { total: rows.length, valid: 0, warnings: 0, errors: 0, duplicates: 0, registered: 0, pending: 0 };
    rows.forEach((row) => {
      switch (row._status) {
        case 'Valid': summary.valid += 1; break;
        case 'Warning': summary.warnings += 1; break;
        case 'Error': summary.errors += 1; break;
        case 'Duplicate': summary.duplicates += 1; break;
        case 'Registered': summary.registered += 1; break;
        default: summary.pending += 1;
      }
    });
    summary.registrable = summary.valid + summary.warnings;
    return summary;
  }, [rows]);

  const isRegistrable = (row) => ['Valid', 'Warning'].includes(row._status) && !row._duplicate;

  const filteredRows = useMemo(() => {
    if (statusFilter === 'all') return rows;
    if (statusFilter === 'valid') return rows.filter(r => r._status === 'Valid' || r._status === 'Warning');
    if (statusFilter === 'warning') return rows.filter(r => r._status === 'Warning');
    if (statusFilter === 'error') return rows.filter(r => r._status === 'Error');
    if (statusFilter === 'duplicate') return rows.filter(r => r._status === 'Duplicate');
    return rows;
  }, [rows, statusFilter]);

  const validateNow = async () => {
    if (!rows.length) return;
    setBusy(true);
    try {
      const checked = await runValidation();
      const valid = checked.filter(r => r._status === 'Valid' || r._status === 'Warning').length;
      const errors = checked.filter(r => r._status === 'Error').length;
      const duplicates = checked.filter(r => r._status === 'Duplicate').length;
      toast({
        title: 'Validation complete',
        description: `${valid} ready · ${errors} invalid · ${duplicates} duplicate`,
      });
    } catch (e) {
      toast({ title: 'Validation failed', description: e?.message || 'Could not validate the batch.', variant: 'destructive' });
    }
    setBusy(false);
  };

  /* ───────────────── Batch persistence ───────────────── */
  const ensureBatch = async (status = 'Draft', rowCount = 0) => {
    if (batchId) return batchId;
    const reference = `BR-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
    const created = await base44.entities.BulkRegistrationBatch.create({
      batch_ref: reference,
      batch_name: batchName || `Bulk Registration ${new Date().toLocaleDateString()}`,
      status,
      method,
      total_records: rowCount,
      validation_status: 'Not Validated',
    });
    setBatchId(created.id);
    setBatchRef(reference);
    return created.id;
  };

  const persistRows = async (id, rowsToSave) => {
    await base44.entities.BulkRegistrationRow.deleteMany({ batch_id: id, status: { $ne: 'Registered' } });
    const payloads = rowsToSave.map((row, index) => ({
      batch_id: id,
      row_index: index,
      payload: pickPayload(row),
      status: row._status && row._status !== 'Registered' ? row._status : 'Pending',
      errors: row._errors || [],
      warnings: row._warnings || [],
      duplicate_of: row._duplicate?.employee_id || '',
      duplicate_name: row._duplicate?.employee_name || '',
      duplicate_field: row._duplicate?.field || '',
      message: row._duplicate?.message || '',
    }));
    if (!payloads.length) return [];
    const saved = toArray(await base44.entities.BulkRegistrationRow.bulkCreate(payloads));
    return saved.sort((a, b) => (a.row_index || 0) - (b.row_index || 0));
  };

  const saveDraft = async () => {
    if (!rows.length) return;
    setBusy(true);
    try {
      const id = await ensureBatch('Draft', rows.length);
      await persistRows(id, rows);
      await base44.entities.BulkRegistrationBatch.update(id, {
        status: 'Draft',
        total_records: rows.length,
        invalid_count: counts.errors,
        duplicate_count: counts.duplicates,
        warning_count: counts.warnings,
        validation_status: counts.errors || counts.duplicates ? 'Errors' : counts.warnings ? 'Warnings' : counts.valid ? 'Valid' : 'Not Validated',
        batch_name: batchName || undefined,
      });
      setDirty(false);
      setRefreshKey(k => k + 1);
      toast({ title: 'Draft saved', description: `${rows.length} row(s) kept. Nothing has been added to the Master List yet.` });
    } catch (e) {
      toast({ title: 'Could not save the draft', description: e?.message, variant: 'destructive' });
    }
    setBusy(false);
  };

  const loadBatch = async (id) => {
    setBusy(true);
    try {
      const batch = await base44.entities.BulkRegistrationBatch.get(id);
      const page = await base44.entities.BulkRegistrationRow.filter({ batch_id: id }, { sort: 'row_index', limit: 5000 });
      const records = toArray(page).filter(rec => rec.status !== 'Registered');
      setRows(records.map(recordToRow));
      setBatchId(id);
      setBatchRef(batch.batch_ref || '');
      setBatchName(batch.batch_name || '');
      setMethod(batch.method || 'Manual Bulk Entry');
      setDirty(false);
      setTab('grid');
      toast({ title: 'Draft loaded', description: `${records.length} row(s) ready to continue.` });
    } catch (e) {
      toast({ title: 'Could not open the draft', description: e?.message, variant: 'destructive' });
    }
    setBusy(false);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const batchParam = params.get('batch');
    if (batchParam) loadBatch(batchParam);
    if (params.get('import') === '1') setImportOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ───────────────── Registration ───────────────── */
  const openSummary = async () => {
    if (!rows.length) return;
    setBusy(true);
    try {
      const checked = await runValidation();
      const valid = checked.filter(r => r._status === 'Valid').length;
      const warnings = checked.filter(r => r._status === 'Warning').length;
      const errors = checked.filter(r => r._status === 'Error').length;
      const duplicates = checked.filter(r => r._status === 'Duplicate').length;
      setProgress({ done: 0, total: valid + warnings });
      setSummaryOpen(true);
      setResultBatch({ total: checked.length, valid, warnings, errors, duplicates, registrable: valid + warnings });
    } catch (e) {
      toast({ title: 'Could not validate', description: e?.message, variant: 'destructive' });
    }
    setBusy(false);
  };

  const register = async (validOnly) => {
    setSummaryOpen(false);
    setBusy(true);
    setProgress({ done: 0, total: 0 });
    try {
      const checked = await runValidation();
      const targets = checked.filter(isRegistrable);
      if (!targets.length) {
        toast({ title: 'Nothing to register', description: 'No row passed validation. Fix the highlighted cells first.', variant: 'destructive' });
        setBusy(false);
        return;
      }
      if (!validOnly && targets.length !== checked.length) {
        toast({ title: 'Some rows are not valid', description: 'Use “Register Valid Records Only”, then correct the remaining rows.', variant: 'destructive' });
        setBusy(false);
        return;
      }

      const id = await ensureBatch('Processing', checked.length);
      const saved = await persistRows(id, checked);
      const byIndex = new Map(saved.map(rec => [rec.row_index, rec.id]));

      const jobs = [];
      checked.forEach((row, index) => {
        if (!isRegistrable(row)) return;
        const recordId = byIndex.get(index);
        if (recordId) jobs.push(recordId);
      });

      // Only rows that passed validation are ever sent; failed rows stay in the grid untouched.
      setProgress({ done: 0, total: jobs.length });
      const results = [];
      for (const part of chunkArray(jobs, 50)) {
        const response = await base44.functions.invoke('bulkPersonnel', {
          action: 'register',
          batch_id: id,
          row_ids: part,
        });
        results.push(...(response.data?.results || []));
        setProgress(prev => ({ ...prev, done: prev.done + part.length }));
      }

      const finalize = await base44.functions.invoke('bulkPersonnel', { action: 'finalize', batch_id: id });
      const batchSummary = finalize.data?.batch || {};

      const page = await base44.entities.BulkRegistrationRow.filter({ batch_id: id }, { sort: 'row_index', limit: 5000 });
      const remaining = toArray(page).filter(rec => rec.status !== 'Registered');
      setRows(remaining.map(recordToRow));
      setDirty(false);
      setRefreshKey(k => k + 1);
      setResultBatch({ ...batchSummary, registeredNow: results.filter(r => r.status === 'Registered').length });
      setResultOpen(true);

      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['employees-active'] });
      queryClient.invalidateQueries({ queryKey: ['employees-inactive'] });
      queryClient.invalidateQueries({ queryKey: ['projection'] });
      queryClient.invalidateQueries({ queryKey: ['bulk-batches'] });
    } catch (e) {
      toast({ title: 'Registration interrupted', description: e?.message || 'Some personnel may not have been saved. Run Register again — already registered rows are skipped.', variant: 'destructive' });
    }
    setBusy(false);
  };

  const startNewBatch = () => {
    if (rows.length && !window.confirm('Start a new batch? The current rows stay in their saved draft.')) return;
    setRows([]);
    setBatchId(null);
    setBatchRef('');
    setBatchName('');
    setMethod('Manual Bulk Entry');
    setSelectedIds(new Set());
    setDirty(false);
  };

  const statusPills = [
    { key: 'all', label: 'All Records', count: counts.total },
    { key: 'valid', label: 'Valid', count: counts.valid + counts.warnings },
    { key: 'warning', label: 'Warnings', count: counts.warnings },
    { key: 'error', label: 'Errors', count: counts.errors },
    { key: 'duplicate', label: 'Duplicates', count: counts.duplicates },
  ];

  if (!canEdit) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border bg-card p-8 text-center">
          <p className="text-sm font-semibold">Bulk registration is restricted</p>
          <p className="text-xs text-muted-foreground mt-1">Your account does not have permission to add personnel.</p>
          <Link to="/master-list"><Button variant="outline" size="sm" className="mt-4">Back to Master List</Button></Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="sm" className="mt-0.5 h-8 w-8 p-0" onClick={() => navigate('/master-list')}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Bulk Add Personnel</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Enter many personnel at once, paste from Excel, or import a file. Nothing reaches the Master List until you register.
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              {batchRef && <Badge variant="outline" className="font-mono text-[10px]">{batchRef}</Badge>}
              <Badge className="bg-muted text-muted-foreground hover:bg-muted text-[10px]">{method}</Badge>
              {dirty && <span className="text-[10px] text-amber-600 font-medium">Unsaved changes</span>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <FileSpreadsheet className="w-4 h-4 mr-1.5" /> Import Excel / CSV
          </Button>
          <Button variant="outline" size="sm" onClick={startNewBatch}>
            <RefreshCw className="w-4 h-4 mr-1.5" /> New Batch
          </Button>
          <Link to="/employees/new"><Button variant="outline" size="sm"><UserPlus className="w-4 h-4 mr-1.5" /> Single Personnel</Button></Link>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" variant={tab === 'grid' ? 'default' : 'outline'} className="h-8 text-xs" onClick={() => setTab('grid')}>
          <Table2 className="w-3.5 h-3.5 mr-1" /> Registration Grid
        </Button>
        <Button size="sm" variant={tab === 'batches' ? 'default' : 'outline'} className="h-8 text-xs" onClick={() => setTab('batches')}>
          <History className="w-3.5 h-3.5 mr-1" /> Drafts &amp; History
        </Button>
      </div>

      {tab === 'batches' ? (
        <BulkBatchesPanel onContinue={loadBatch} refreshKey={refreshKey} />
      ) : (
        <div className="space-y-3">
          <CommonInfoPanel
            common={common}
            setCommon={setCommon}
            options={refs}
            onApply={applyCommon}
            selectedCount={selectedIds.size}
            rowCount={rows.length}
          />

          <BulkToolbar
            rowCount={rows.length}
            selectedCount={selectedIds.size}
            canUndo={undoStack.current.length > 0}
            canRedo={redoStack.current.length > 0}
            busy={busy}
            dirty={dirty}
            onAddRows={addRows}
            onDuplicate={duplicateSelected}
            onDeleteSelected={deleteSelected}
            onPasteMatrix={pasteMatrix}
            onClearAll={clearAll}
            onUndo={undo}
            onRedo={redo}
            onCustomizeColumns={() => setColumnsOpen(true)}
            onImport={() => setImportOpen(true)}
            onFindReplace={findReplace}
            onFillDown={fillDown}
            onTrimSpaces={trimSpaces}
            onValidate={validateNow}
            onRegister={openSummary}
            onSaveDraft={saveDraft}
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {statusPills.map(pill => (
                <button
                  key={pill.key}
                  onClick={() => setStatusFilter(pill.key)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    statusFilter === pill.key ? 'bg-primary text-primary-foreground border-primary' : 'bg-card hover:bg-muted/50'
                  }`}
                >
                  {pill.label} <span className="opacity-70">({pill.count})</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-emerald-600" />{counts.valid + counts.warnings} ready</span>
              <span className="flex items-center gap-1"><AlertTriangle className="w-3 h-3 text-amber-500" />{counts.warnings} warning</span>
              <span className="flex items-center gap-1"><XCircle className="w-3 h-3 text-red-500" />{counts.errors} invalid</span>
              <span className="flex items-center gap-1"><Copy className="w-3 h-3 text-orange-500" />{counts.duplicates} duplicate</span>
              <span className="font-semibold text-foreground">{rows.length} row(s)</span>
            </div>
          </div>

          {busy && progress.total > 0 && (
            <div className="flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
              <span className="text-[11px] font-medium">Registering personnel…</span>
              <Progress value={progress.total ? (progress.done / progress.total) * 100 : 0} className="h-1.5 flex-1" />
              <span className="text-[11px] tabular-nums text-muted-foreground">{progress.done} / {progress.total}</span>
            </div>
          )}

          {counts.duplicates > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2">
              <p className="text-[11px] text-orange-800">
                <span className="font-semibold">{counts.duplicates} row(s)</span> match personnel already in the Master List.
                They are skipped during registration — nothing is overwritten.
              </p>
              <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setDuplicatesOpen(true)}>
                Review Duplicates
              </Button>
            </div>
          )}

          <BulkGrid
            rows={filteredRows}
            fields={fields}
            optionMap={optionMap}
            activeCell={activeCell}
            setActiveCell={setActiveCell}
            range={range}
            setRange={setRange}
            selectedIds={selectedIds}
            setSelectedIds={setSelectedIds}
            onCellChange={onCellChange}
            onPasteMatrix={pasteMatrix}
            onClearRange={clearRange}
            onCopyRange={copyRange}
          />

          <p className="text-[11px] text-muted-foreground">
            Tip: copy rows in Excel and paste straight into a cell. Tab / Enter / arrow keys move between cells, Ctrl+D fills down,
            Ctrl+C copies a selection and Delete clears it.
          </p>
        </div>
      )}

      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        refs={refs}
        onImported={(imported) => {
          setMethod('Excel / CSV Import');
          commit(prev => [...prev, ...imported.map(row => ({ ...row, id: crypto.randomUUID(), _status: 'Pending', _errors: [], _warnings: [], _duplicate: null }))]);
          setTab('grid');
          toast({ title: 'Records added', description: `${imported.length} row(s) added to the grid. Validate before registering.` });
        }}
      />

      <DuplicateReviewDialog
        open={duplicatesOpen}
        onOpenChange={setDuplicatesOpen}
        rows={rows
          .map((row, index) => ({ ...row, _rowNumber: index + 1 }))
          .filter(row => row._status === 'Duplicate')}
        onCorrect={(rowId) => {
          setStatusFilter('all');
          setActiveCell({ rowId, fieldKey: 'name', colIndex: 0 });
          setTimeout(() => {
            const node = document.querySelector(`[data-cell="${rowId}:name"]`);
            if (node) { node.focus(); if (node.select) node.select(); }
          }, 80);
        }}
      />

      <Dialog open={columnsOpen} onOpenChange={setColumnsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Customize Columns</DialogTitle>
            <DialogDescription className="text-xs">Required columns always stay visible.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-1.5 max-h-[55vh] overflow-y-auto">
            {BULK_FIELDS.map(field => (
              <label key={field.key} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-[11px] cursor-pointer hover:bg-muted/40">
                <Checkbox
                  checked={visibleKeys.includes(field.key)}
                  disabled={field.required}
                  onCheckedChange={(checked) => {
                    setVisibleKeys(prev => checked
                      ? ALL_KEYS.filter(k => prev.includes(k) || k === field.key)
                      : prev.filter(k => k !== field.key));
                  }}
                />
                <span className="truncate">{field.label}{field.required && <span className="text-red-500">*</span>}</span>
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVisibleKeys(ALL_KEYS)}>Show All</Button>
            <Button onClick={() => setColumnsOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RegistrationSummaryDialog
        open={summaryOpen}
        onOpenChange={setSummaryOpen}
        summary={resultBatch || { total: 0, valid: 0, warnings: 0, errors: 0, duplicates: 0, registrable: 0 }}
        onRegisterAll={() => register(false)}
        onRegisterValidOnly={() => register(true)}
        busy={busy}
        progress={progress}
      />

      <Dialog open={resultOpen} onOpenChange={setResultOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> Registration Result
            </DialogTitle>
            <DialogDescription className="text-xs">
              Personnel were created through the normal Master List service. Rows that failed stay in the grid for correction.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {[
              ['Registered', resultBatch?.registered_count ?? resultBatch?.registeredNow ?? 0, 'text-emerald-700 bg-emerald-50 border-emerald-200'],
              ['Duplicates', resultBatch?.duplicate_count ?? 0, 'text-orange-700 bg-orange-50 border-orange-200'],
              ['Invalid', resultBatch?.invalid_count ?? 0, 'text-red-700 bg-red-50 border-red-200'],
              ['Failed', resultBatch?.failed_count ?? 0, 'text-red-700 bg-red-50 border-red-200'],
            ].map(([label, value, tone]) => (
              <div key={label} className={`rounded-lg border p-2 ${tone}`}>
                <p className="text-[10px] font-semibold uppercase tracking-wide opacity-80">{label}</p>
                <p className="text-lg font-bold">{value}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {rows.length} row(s) remain in the grid. Batch status: <span className="font-semibold text-foreground">{resultBatch?.status || 'Processing'}</span>
          </p>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={async () => {
                if (!batchId) return;
                const batch = await base44.entities.BulkRegistrationBatch.get(batchId);
                const page = await base44.entities.BulkRegistrationRow.filter({ batch_id: batchId }, { sort: 'row_index', limit: 5000 });
                const records = toArray(page);
                await downloadBatchResultReport(batch, records.map((rec, index) => ({
                  ...(rec.payload || {}), status: rec.status, errors: rec.errors || [], duplicate_name: rec.duplicate_name,
                  message: rec.message, registered_personnel_id: rec.registered_personnel_id, row: index + 1,
                })));
              }}
            >
              <Download className="w-3.5 h-3.5 mr-1" /> Download Result Report
            </Button>
            <Button onClick={() => { setResultOpen(false); setTab('batches'); }}>View Batch History</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}