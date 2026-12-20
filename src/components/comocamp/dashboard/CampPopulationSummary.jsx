import React from 'react';
import { Button } from '@/components/ui/button';

// Camp-wide summary of everyone currently accommodated in COMO Camp. It ignores
// the page filters, so the total stays the true current camp population.
export default function CampPopulationSummary({ summary, onCard }) {
  const cards = [
    { id: 'attTotal', label: 'Total Camp Personnel', value: summary?.total },
    { id: 'attCheckedIn', label: 'Inside Camp', value: summary?.inside },
    { id: 'attNotCheckedIn', label: 'Not Checked In', value: summary?.notCheckedIn },
  ];
  const audit = summary?.reconciliation;
  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm space-y-3" aria-label="Current COMO Camp summary">
      <div>
        <h3 className="text-sm font-semibold">Current COMO Camp Personnel</h3>
        <p className="text-xs text-muted-foreground mt-1">All active personnel accommodated in COMO Camp. Total = Inside Camp + Not Checked In. Checked-out and demobilized personnel are excluded.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {cards.map(card => (
          <Button key={card.id} variant="outline" onClick={() => onCard(card.id)} className="h-auto justify-between p-3">
            <span className="text-xs">{card.label}</span>
            <strong className="text-xl tabular-nums">{card.value?.toLocaleString()}</strong>
          </Button>
        ))}
      </div>
      {audit && (audit.includedFromStays > 0 || audit.excludedDeparted > 0) && (
        <p className="text-xs text-muted-foreground">Recorded COMO Camp locations: {audit.storedLocation}. Add {audit.includedFromStays} personnel with current camp stays recorded elsewhere, exclude {audit.excludedDeparted} checked-out or demobilized personnel: {summary.total} current camp personnel. This summary does not change personnel records.</p>
      )}
    </section>
  );
}