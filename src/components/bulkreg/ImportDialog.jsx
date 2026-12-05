import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Download, Upload, FileSpreadsheet, ArrowRight, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  BULK_FIELDS, detectColumnMapping, parseSpreadsheetFile, downloadRegistrationTemplate, emptyBulkRow, normalizeBulkRow,
} from '@/lib/bulkPersonnel';

const STEPS = ['Template', 'Upload', 'Map Columns', 'Preview'];

export default function ImportDialog({ open, onOpenChange, refs, onImported }) {
  const [step, setStep] = useState(0);
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState([]);
  const [records, setRecords] = useState([]);
  const [mapping, setMapping] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reset = () => {
    setStep(0); setFileName(''); setHeaders([]); setRecords([]); setMapping({}); setError(''); setBusy(false);
  };

  const close = (next) => {
    onOpenChange(next);
    if (!next) setTimeout(reset, 200);
  };

  const handleFile = async (file) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (!parsed.headers.length || !parsed.records.length) {
        setError('No data rows were found in this file. Make sure the first row holds the column names.');
        setBusy(false);
        return;
      }
      setFileName(file.name);
      setHeaders(parsed.headers);
      setRecords(parsed.records);
      setMapping(detectColumnMapping(parsed.headers));
      setStep(2);
    } catch (e) {
      setError(e?.message || 'The file could not be read.');
    }
    setBusy(false);
  };

  const mappedFields = Object.values(mapping).filter(Boolean);
  const nameMapped = mappedFields.includes('name');
  const duplicateTargets = mappedFields.filter((f, i) => mappedFields.indexOf(f) !== i);

  const buildRows = () => records.map((record) => {
    const row = emptyBulkRow();
    Object.entries(mapping).forEach(([header, field]) => {
      if (field && field !== 'skip') row[field] = record[header] ?? '';
    });
    return normalizeBulkRow(row);
  });

  const preview = step === 3 ? buildRows().slice(0, 6) : [];

  const finish = () => {
    const rows = buildRows();
    onImported(rows, fileName);
    close(false);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-4xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-primary" /> Import Excel / CSV
          </DialogTitle>
          <DialogDescription className="text-xs">
            Upload your manpower list, check the column mapping, then correct anything in the grid before registering.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-1.5 text-[11px] mb-3">
          {STEPS.map((label, index) => (
            <React.Fragment key={label}>
              <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 ${index === step ? 'bg-primary text-primary-foreground font-semibold' : index < step ? 'bg-emerald-50 text-emerald-700' : 'bg-muted text-muted-foreground'}`}>
                {index < step ? <CheckCircle2 className="w-3 h-3" /> : <span className="text-[10px]">{index + 1}</span>}
                {label}
              </span>
              {index < STEPS.length - 1 && <ArrowRight className="w-3 h-3 text-muted-foreground" />}
            </React.Fragment>
          ))}
        </div>

        {error && (
          <div className="mb-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-[11px] text-red-700">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5" /> {error}
          </div>
        )}

        {step === 0 && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Start from the template so every column matches the personnel fields. It includes the personnel data
              sheet, field instructions, and the reference lists used by the dropdowns.
            </p>
            <div className="rounded-xl border bg-muted/20 p-4 space-y-2">
              <p className="text-xs font-semibold">Personnel Registration Template</p>
              <ul className="text-[11px] text-muted-foreground list-disc pl-4 space-y-0.5">
                <li>Personnel Data — one row per person</li>
                <li>Field Instructions — required fields, formats and examples</li>
                <li>Reference Lists — companies, departments, locations, designations, managers</li>
                <li>QID, PID, passport, staff and mobile columns are formatted as text so leading zeros survive</li>
              </ul>
              <Button size="sm" variant="outline" onClick={() => downloadRegistrationTemplate(refs)}>
                <Download className="w-3.5 h-3.5 mr-1" /> Download Template
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">Already have a manpower list? Continue and upload it — common column names are detected automatically.</p>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 cursor-pointer hover:bg-muted/20 transition-colors">
              {busy ? <Loader2 className="w-6 h-6 animate-spin text-primary" /> : <Upload className="w-6 h-6 text-muted-foreground" />}
              <span className="text-xs font-medium">{busy ? 'Reading file…' : 'Click to choose an .xlsx or .csv file'}</span>
              <span className="text-[10px] text-muted-foreground">First row must contain the column names</span>
              <Input
                type="file"
                accept=".xlsx,.csv"
                className="hidden"
                onChange={e => { handleFile(e.target.files?.[0]); e.target.value = ''; }}
              />
            </label>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs">
                <span className="font-semibold">{fileName}</span> — {records.length} row(s), {headers.length} column(s)
              </p>
              {nameMapped
                ? <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Full Name mapped</Badge>
                : <Badge className="bg-red-100 text-red-700 hover:bg-red-100">Map the Full Name column</Badge>}
            </div>
            {duplicateTargets.length > 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-800">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5" />
                Two columns point at the same field. Only the first one is used — correct the mapping below.
              </div>
            )}
            <div className="max-h-[46vh] overflow-y-auto rounded-lg border">
              <table className="w-full text-[11px]">
                <thead className="bg-muted/40 sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">File column</th>
                    <th className="text-left px-3 py-2 font-semibold">Sample</th>
                    <th className="text-left px-3 py-2 font-semibold w-64">Personnel field</th>
                  </tr>
                </thead>
                <tbody>
                  {headers.map(header => (
                    <tr key={header} className="border-t">
                      <td className="px-3 py-1.5 font-medium">{header}</td>
                      <td className="px-3 py-1.5 text-muted-foreground truncate max-w-[220px]">{String(records[0]?.[header] ?? '').slice(0, 40)}</td>
                      <td className="px-3 py-1.5">
                        <Select
                          value={mapping[header] || 'skip'}
                          onValueChange={(value) => setMapping(prev => ({ ...prev, [header]: value === 'skip' ? '' : value }))}
                        >
                          <SelectTrigger className="h-7 text-[11px]"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="skip">— Do not import —</SelectItem>
                            {BULK_FIELDS.map(field => (
                              <SelectItem key={field.key} value={field.key}>{field.label}{field.required ? ' *' : ''}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {records.length} personnel record(s) will be added to the grid. Nothing is saved yet — validate and correct the rows first.
            </p>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-[10.5px]">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="text-left px-2 py-1.5 font-semibold">Name</th>
                    <th className="text-left px-2 py-1.5 font-semibold">QID</th>
                    <th className="text-left px-2 py-1.5 font-semibold">Company</th>
                    <th className="text-left px-2 py-1.5 font-semibold">Designation</th>
                    <th className="text-left px-2 py-1.5 font-semibold">Location</th>
                    <th className="text-left px-2 py-1.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row, index) => (
                    <tr key={index} className="border-t">
                      <td className="px-2 py-1.5">{row.name || <span className="text-red-600">missing</span>}</td>
                      <td className="px-2 py-1.5">{row.qid_no}</td>
                      <td className="px-2 py-1.5">{row.company}</td>
                      <td className="px-2 py-1.5">{row.position_application}</td>
                      <td className="px-2 py-1.5">{row.current_location}</td>
                      <td className="px-2 py-1.5">{row.personnel_status || 'Onboarding'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {records.length > preview.length && (
              <p className="text-[11px] text-muted-foreground">Showing {preview.length} of {records.length} rows.</p>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => close(false)}>Cancel</Button>
          {step > 0 && step !== 1 && <Button variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
          {step === 0 && <Button onClick={() => setStep(1)}>Continue <ArrowRight className="w-3.5 h-3.5 ml-1" /></Button>}
          {step === 2 && (
            <Button onClick={() => setStep(3)} disabled={!nameMapped}>Preview <ArrowRight className="w-3.5 h-3.5 ml-1" /></Button>
          )}
          {step === 3 && (
            <Button onClick={finish} disabled={!nameMapped}>
              <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Add {records.length} Record(s) to Grid
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}