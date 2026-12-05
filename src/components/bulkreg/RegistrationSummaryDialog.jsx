import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { CheckCircle2, XCircle, Copy, AlertTriangle, Users, Loader2, UserPlus } from 'lucide-react';

const Stat = ({ icon, label, value, tone }) => (
  <div className={`rounded-lg border p-2.5 ${tone}`}>
    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide opacity-80">
      {icon}{label}
    </div>
    <p className="text-lg font-bold leading-tight mt-0.5">{value}</p>
  </div>
);

export default function RegistrationSummaryDialog({ open, onOpenChange, summary, onRegisterAll, onRegisterValidOnly, busy, progress }) {
  const allValid = summary.total > 0 && summary.valid + summary.warnings === summary.total && summary.duplicates === 0;
  const canRegisterValid = summary.registrable > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-base flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-emerald-600" /> Registration Summary
          </DialogTitle>
          <DialogDescription className="text-xs">
            Review the batch before writing personnel to the Master List. Invalid and duplicate rows stay in the grid for correction.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          <Stat icon={<Users className="w-3 h-3" />} label="Total Entered" value={summary.total} tone="bg-slate-50 border-slate-200" />
          <Stat icon={<CheckCircle2 className="w-3 h-3" />} label="Valid Records" value={summary.valid} tone="bg-emerald-50 border-emerald-200 text-emerald-800" />
          <Stat icon={<AlertTriangle className="w-3 h-3" />} label="Warnings" value={summary.warnings} tone="bg-amber-50 border-amber-200 text-amber-800" />
          <Stat icon={<XCircle className="w-3 h-3" />} label="Invalid Records" value={summary.errors} tone="bg-red-50 border-red-200 text-red-800" />
          <Stat icon={<Copy className="w-3 h-3" />} label="Duplicates" value={summary.duplicates} tone="bg-orange-50 border-orange-200 text-orange-800" />
          <Stat icon={<UserPlus className="w-3 h-3" />} label="Ready to Register" value={summary.registrable} tone="bg-primary/5 border-primary/30 text-primary" />
        </div>

        {busy && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" /> Registering personnel…</span>
              <span>{progress.done} / {progress.total}</span>
            </div>
            <Progress value={progress.total ? (progress.done / progress.total) * 100 : 0} className="h-2" />
          </div>
        )}

        {!allValid && !busy && (
          <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
            Some rows are invalid or duplicate. Register the valid records only, then correct the remaining rows and register them in a second pass.
          </p>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button variant="outline" onClick={onRegisterValidOnly} disabled={busy || !canRegisterValid}>
            Register Valid Records Only ({summary.registrable})
          </Button>
          <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={onRegisterAll} disabled={busy || !allValid}>
            Register All ({summary.total})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}