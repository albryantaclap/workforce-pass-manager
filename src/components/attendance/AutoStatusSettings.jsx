import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/lib/AuthContext';
import { refreshPersonnelCaches } from '@/lib/autoActivation';
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, ShieldCheck, UserCheck } from 'lucide-react';

const COUNT_LABELS = [
  ['total_reviewed', 'Total Personnel Reviewed'],
  ['with_attendance', 'With Valid Attendance History'],
  ['already_active', 'Already Active on Site'],
  ['eligible', 'Eligible for Automatic Activation'],
  ['protected_personnel', 'Protected Personnel'],
  ['requiring_review', 'Requiring Review'],
  ['pending_updates', 'Total Pending Status Updates'],
];

/**
 * Attendance Settings → Automatic Personnel Status Update.
 *
 * Two switches control the live rule, and the reconciliation card reviews every
 * existing personnel record against its attendance history before anything is
 * written.
 */
export default function AutoStatusSettings({ settings, canEdit }) {
  const { toast } = useToast();
  const { user } = useAuth();
  const qc = useQueryClient();

  const [enabled, setEnabled] = useState(settings?.auto_activate_active_on_site !== false);
  const [includeManual, setIncludeManual] = useState(settings?.auto_activate_include_manual !== false);
  const [savingKey, setSavingKey] = useState('');
  const [busy, setBusy] = useState('');
  const [preview, setPreview] = useState(null);
  const [applied, setApplied] = useState(null);

  const saveSetting = async (key, value) => {
    if (!settings?.id || !canEdit) return;
    setSavingKey(key);
    try {
      await base44.entities.AttendanceSetting.update(settings.id, { [key]: value, updated_by: user?.email });
      qc.invalidateQueries({ queryKey: ['attendance-settings'] });
      toast({ title: 'Setting saved.' });
    } catch (error) {
      toast({ title: 'Update failed', description: error?.message, variant: 'destructive' });
    }
    setSavingKey('');
  };

  const runPreview = async () => {
    setBusy('preview');
    setApplied(null);
    try {
      const res = await base44.functions.invoke('autoActivatePersonnel', { action: 'preview' });
      setPreview(res.data);
      if (!res.data?.summary) toast({ title: 'Preview unavailable', description: res.data?.error, variant: 'destructive' });
    } catch (error) {
      toast({ title: 'Preview failed', description: error?.message, variant: 'destructive' });
    }
    setBusy('');
  };

  const runApply = async () => {
    if (!preview) return;
    const pending = preview.summary?.pending_updates ?? 0;
    if (!pending) {
      toast({ title: 'Nothing to synchronize', description: 'Every eligible person is already Active on Site.' });
      return;
    }
    if (!window.confirm(`Apply the synchronization? ${pending} personnel will be set to Active on Site. This never changes protected (Inactive / demobilized) personnel.`)) return;

    setBusy('apply');
    try {
      const res = await base44.functions.invoke('autoActivatePersonnel', { action: 'apply' });
      setApplied(res.data);
      setPreview(null);
      refreshPersonnelCaches();
      toast({
        title: 'Synchronization applied',
        description: `${res.data?.activated ?? 0} personnel set to Active on Site.`,
      });
    } catch (error) {
      toast({ title: 'Synchronization failed', description: error?.message, variant: 'destructive' });
    }
    setBusy('');
  };

  const summary = preview?.summary;

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-4">
        <div>
          <h3 className="flex items-center gap-2 font-semibold text-foreground">
            <UserCheck className="h-4 w-4 text-emerald-600" /> Automatic Personnel Status Update
          </h3>
          <p className="text-sm text-muted-foreground">
            Eligible personnel become <span className="font-medium text-foreground">Active on Site</span> after their
            first accepted clock-in. Clock-outs, absences, leave and holidays never remove this status, and protected
            personnel are never reactivated automatically.
          </p>
        </div>

        <div className="space-y-3">
          <label className="flex items-start justify-between gap-3 rounded-lg border p-3">
            <span>
              <span className="block text-sm font-medium text-foreground">Enable Automatic Active on Site</span>
              <span className="block text-[11px] text-muted-foreground">
                When disabled, future automatic updates stop. Existing personnel statuses stay unchanged.
              </span>
            </span>
            <Switch
              checked={enabled}
              disabled={!canEdit || savingKey === 'auto_activate_active_on_site'}
              onCheckedChange={(value) => {
                setEnabled(value);
                saveSetting('auto_activate_active_on_site', value);
              }}
            />
          </label>

          <label className="flex items-start justify-between gap-3 rounded-lg border p-3">
            <span>
              <span className="block text-sm font-medium text-foreground">Include Manual Attendance</span>
              <span className="block text-[11px] text-muted-foreground">
                Allow valid manual and bulk manual Clock In entries to trigger the automatic update.
              </span>
            </span>
            <Switch
              checked={includeManual}
              disabled={!canEdit || savingKey === 'auto_activate_include_manual'}
              onCheckedChange={(value) => {
                setIncludeManual(value);
                saveSetting('auto_activate_include_manual', value);
              }}
            />
          </label>
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" /> Historical Attendance Reconciliation
            </h3>
            <p className="text-sm text-muted-foreground">
              Reviews every personnel record against its full attendance history. Preview first — nothing is written
              until you apply, and applying repeatedly never creates duplicate updates.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={runPreview} disabled={!canEdit || busy === 'preview'}>
              {busy === 'preview' ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1 h-3.5 w-3.5" />}
              Preview Synchronization
            </Button>
            <Button onClick={runApply} disabled={!canEdit || !preview || busy === 'apply'}>
              {busy === 'apply' ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="mr-1 h-3.5 w-3.5" />}
              Apply Synchronization
            </Button>
          </div>
        </div>

        {summary && (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {COUNT_LABELS.map(([key, label]) => (
              <div key={key} className="rounded-lg border bg-muted/20 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
                <p className="text-lg font-bold tabular-nums text-foreground">{summary[key] ?? 0}</p>
              </div>
            ))}
          </div>
        )}

        {summary && summary.requiring_review > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {summary.requiring_review} personnel have a manually recorded mobilization date that differs from their
            first attendance date. The manual date is preserved and flagged for review.
          </div>
        )}

        {preview?.protected_sample?.length > 0 && (
          <div className="rounded-lg border p-2.5">
            <p className="text-[11px] font-semibold text-foreground">Protected personnel (never reactivated automatically)</p>
            <ul className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
              {preview.protected_sample.slice(0, 8).map((person) => (
                <li key={person.id}>{person.name} — {person.status} · first attendance {person.firstDate}</li>
              ))}
            </ul>
          </div>
        )}

        {applied?.summary && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-[11px] text-emerald-800">
            <p className="font-semibold">Synchronization complete · {applied.batch_ref}</p>
            <p className="mt-0.5">
              {applied.activated} personnel set to Active on Site · {applied.summary.already_active} already active ·{' '}
              {applied.summary.protected_personnel} protected · {applied.failed_count} failed
            </p>
          </div>
        )}
      </Card>
    </div>
  );
}