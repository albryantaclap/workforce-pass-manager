import React from 'react';
import { Button } from '@/components/ui/button';

export default function CampPopulationSummary({ summary, loading, error, onCard }) {
  const cards = [
    { id: 'attTotal', label: 'Total Camp Personnel', value: summary?.total },
    { id: 'attCheckedIn', label: 'Inside Camp', value: summary?.inside },
    { id: 'attNotCheckedIn', label: 'Not Checked In', value: summary?.notCheckedIn },
  ];
  const audit = summary?.reconciliation;
  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm space-y-3" aria-label="Current COMO Camp summary" aria-busy={loading}>
      <div>
        <h3 className="text-sm font-semibold">Current COMO Camp Personnel</h3>
        <p className="text-xs text-muted-foreground mt-1">Current filters, active roster and camp stays. Total = Inside Camp + Not Checked In. Checked-out and demobilized personnel are excluded.</p>
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">Camp totals could not be loaded. Refresh to try again.</p> : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {cards.map(card => (
            <Button key={card.id} variant="outline" disabled={loading || !summary} onClick={() => onCard(card.id)} className="h-auto justify-between p-3">
              <span className="text-xs">{card.label}</span>
              <strong className="text-xl tabular-nums">{loading ? '…' : card.value?.toLocaleString()}</strong>
            </Button>
          ))}
        </div>
      )}
      {!loading && audit && (audit.includedFromStays > 0 || audit.excludedDeparted > 0) && (
        <p className="text-xs text-muted-foreground">Recorded COMO Camp locations: {audit.storedLocation}. Add {audit.includedFromStays} personnel with current camp stays recorded elsewhere, exclude {audit.excludedDeparted} checked-out or demobilized personnel: {summary.total} current camp personnel. This summary does not change personnel records.</p>
      )}
      {!loading && audit?.conflictingStays > 0 && (
        <p role="status" className="text-xs text-destructive">Review needed: {audit.conflictingStays} camp histories contain an older open stay and a newer check-out. They remain counted inside while that stay is open.</p>
      )}
    </section>
  );
}