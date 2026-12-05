import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/use-toast';
import { downloadBatchResultReport } from '@/lib/bulkPersonnel';
import {
  FileSpreadsheet, Download, Trash2, PencilLine, ChevronDown, ChevronRight, History, FolderOpen, Loader2,
} from 'lucide-react';

const STATUS_STYLE = {
  Draft: 'bg-slate-100 text-slate-700',
  Processing: 'bg-amber-100 text-amber-800',
  Completed: 'bg-emerald-100 text-emerald-800',
  'Partially Completed': 'bg-amber-100 text-amber-800',
  Failed: 'bg-red-100 text-red-800',
};

const formatWhen = (value) => (value ? new Date(value).toLocaleString() : '—');

export default function BulkBatchesPanel({ onContinue, refreshKey }) {
  const [tab, setTab] = useState('history');
  const [expanded, setExpanded] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: batches = [], isLoading } = useQuery({
    queryKey: ['bulk-batches', refreshKey],
    queryFn: async () => {
      const page = await base44.entities.BulkRegistrationBatch.filter({}, { sort: '-created_date', limit: 200 });
      return Array.isArray(page) ? page : (page.items || []);
    },
    staleTime: 30000,
  });

  const { data: expandedRows = [], isLoading: loadingRows } = useQuery({
    queryKey: ['bulk-batch-rows', expanded],
    enabled: !!expanded,
    queryFn: async () => {
      const page = await base44.entities.BulkRegistrationRow.filter({ batch_id: expanded }, { sort: 'row_index', limit: 2000 });
      return Array.isArray(page) ? page : (page.items || []);
    },
  });

  const drafts = batches.filter(b => b.status === 'Draft');
  const history = batches.filter(b => b.status !== 'Draft');
  const list = tab === 'drafts' ? drafts : history;

  const handleDelete = async (batch) => {
    setBusyId(batch.id);
    try {
      await base44.entities.BulkRegistrationRow.deleteMany({ batch_id: batch.id });
      await base44.entities.BulkRegistrationBatch.delete(batch.id);
      queryClient.invalidateQueries({ queryKey: ['bulk-batches'] });
      toast({ title: 'Draft deleted', description: `${batch.batch_ref} was removed. No personnel were affected.` });
    } catch (e) {
      toast({ title: 'Could not delete', description: e?.message, variant: 'destructive' });
    }
    setBusyId(null);
  };

  const handleDownload = async (batch) => {
    setBusyId(batch.id);
    try {
      const page = await base44.entities.BulkRegistrationRow.filter({ batch_id: batch.id }, { sort: 'row_index', limit: 5000 });
      const records = Array.isArray(page) ? page : (page.items || []);
      const rows = records.map((rec, index) => ({
        ...(rec.payload || {}),
        status: rec.status,
        errors: rec.errors || [],
        duplicate_name: rec.duplicate_name,
        message: rec.message,
        registered_personnel_id: rec.registered_personnel_id,
        row: index + 1,
      }));
      await downloadBatchResultReport(batch, rows);
    } catch (e) {
      toast({ title: 'Could not build the report', description: e?.message, variant: 'destructive' });
    }
    setBusyId(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant={tab === 'history' ? 'default' : 'outline'}
          className="h-8 text-xs"
          onClick={() => setTab('history')}
        >
          <History className="w-3.5 h-3.5 mr-1" /> Registration History
        </Button>
        <Button
          size="sm"
          variant={tab === 'drafts' ? 'default' : 'outline'}
          className="h-8 text-xs"
          onClick={() => setTab('drafts')}
        >
          <FolderOpen className="w-3.5 h-3.5 mr-1" /> Saved Drafts ({drafts.length})
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-2">
              {[0, 1, 2].map(i => <Skeleton key={i} className="h-10 w-full" />)}
            </div>
          ) : !list.length ? (
            <div className="py-12 text-center">
              <FileSpreadsheet className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm font-medium">{tab === 'drafts' ? 'No saved drafts' : 'No registration history yet'}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {tab === 'drafts'
                  ? 'Use Save Draft to keep an unfinished batch and continue later.'
                  : 'Completed bulk registrations appear here with their result report.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="w-8" />
                    <th className="text-left px-3 py-2 font-semibold">Batch Ref</th>
                    <th className="text-left px-3 py-2 font-semibold">Name</th>
                    <th className="text-left px-3 py-2 font-semibold">Date &amp; Time</th>
                    <th className="text-left px-3 py-2 font-semibold">Method</th>
                    <th className="text-left px-3 py-2 font-semibold">Registered By</th>
                    <th className="text-right px-3 py-2 font-semibold">Submitted</th>
                    <th className="text-right px-3 py-2 font-semibold">Registered</th>
                    <th className="text-right px-3 py-2 font-semibold">Failed</th>
                    <th className="text-right px-3 py-2 font-semibold">Skipped</th>
                    <th className="text-left px-3 py-2 font-semibold">Status</th>
                    <th className="text-right px-3 py-2 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((batch) => (
                    <React.Fragment key={batch.id}>
                      <tr className="border-t hover:bg-muted/20">
                        <td className="px-1 text-center">
                          <button onClick={() => setExpanded(expanded === batch.id ? null : batch.id)} className="text-muted-foreground hover:text-foreground">
                            {expanded === batch.id ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold">{batch.batch_ref}</td>
                        <td className="px-3 py-2">{batch.batch_name || '—'}</td>
                        <td className="px-3 py-2 text-muted-foreground">{formatWhen(batch.completed_at || batch.created_date)}</td>
                        <td className="px-3 py-2">{batch.method}</td>
                        <td className="px-3 py-2">{batch.registered_by_name || batch.registered_by || '—'}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{batch.total_records ?? 0}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-emerald-700 font-semibold">{batch.registered_count ?? 0}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-red-600">{(batch.failed_count ?? 0) + (batch.invalid_count ?? 0)}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{(batch.duplicate_count ?? 0) + (batch.skipped_count ?? 0)}</td>
                        <td className="px-3 py-2">
                          <Badge className={`${STATUS_STYLE[batch.status] || 'bg-slate-100 text-slate-700'} hover:bg-inherit`}>{batch.status}</Badge>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-end gap-1">
                            {batch.status === 'Draft' && (
                              <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => onContinue(batch.id)}>
                                <PencilLine className="w-3 h-3 mr-1" /> Continue
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px]" onClick={() => handleDownload(batch)} disabled={busyId === batch.id}>
                              {busyId === batch.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                            </Button>
                            <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px] text-red-600" onClick={() => handleDelete(batch)} disabled={busyId === batch.id}>
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                      {expanded === batch.id && (
                        <tr className="bg-muted/10 border-t">
                          <td colSpan={12} className="px-4 py-3">
                            {loadingRows ? (
                              <Skeleton className="h-16 w-full" />
                            ) : !expandedRows.length ? (
                              <p className="text-[11px] text-muted-foreground">No rows stored for this batch.</p>
                            ) : (
                              <div className="max-h-72 overflow-y-auto">
                                <table className="w-full text-[10.5px]">
                                  <thead>
                                    <tr className="text-muted-foreground">
                                      <th className="text-left py-1 pr-2 font-semibold">#</th>
                                      <th className="text-left py-1 pr-2 font-semibold">Name</th>
                                      <th className="text-left py-1 pr-2 font-semibold">QID</th>
                                      <th className="text-left py-1 pr-2 font-semibold">Company</th>
                                      <th className="text-left py-1 pr-2 font-semibold">Status</th>
                                      <th className="text-left py-1 font-semibold">Result</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {expandedRows.map((rec, index) => (
                                      <tr key={rec.id} className="border-t border-border/50">
                                        <td className="py-1 pr-2 text-muted-foreground">{index + 1}</td>
                                        <td className="py-1 pr-2">{rec.payload?.name || '—'}</td>
                                        <td className="py-1 pr-2 font-mono">{rec.payload?.qid_no || '—'}</td>
                                        <td className="py-1 pr-2">{rec.payload?.company || '—'}</td>
                                        <td className="py-1 pr-2">{rec.status}</td>
                                        <td className="py-1">
                                          {rec.registered_personnel_id ? (
                                            <Link to={`/employees/${rec.registered_personnel_id}`} className="text-primary hover:underline">
                                              Open personnel record
                                            </Link>
                                          ) : (
                                            <span className="text-muted-foreground">
                                              {rec.message || (rec.errors || []).map(e => e.message).join(', ') || '—'}
                                            </span>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}