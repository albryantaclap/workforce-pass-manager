import React from 'react';
import { Link } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Copy, ExternalLink, PencilLine } from 'lucide-react';

/**
 * Duplicate review — shows every row that matches existing personnel.
 * Duplicates are never registered automatically and never overwrite the
 * existing record; the user decides to correct the row or open the person.
 */
export default function DuplicateReviewDialog({ open, onOpenChange, rows, onCorrect }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-base flex items-center gap-2">
            <Copy className="w-4 h-4 text-orange-500" /> Duplicate Personnel ({rows.length})
          </DialogTitle>
          <DialogDescription className="text-xs">
            These rows match personnel already in the Master List. They are skipped during registration — nothing is
            overwritten and no inactive person is reactivated. Correct the identifiers, or open the existing record.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[55vh] overflow-y-auto rounded-lg border">
          <table className="w-full text-[11px]">
            <thead className="bg-muted/40 sticky top-0">
              <tr>
                <th className="text-left px-2 py-2 font-semibold">Row</th>
                <th className="text-left px-2 py-2 font-semibold">Entered Name</th>
                <th className="text-left px-2 py-2 font-semibold">Identifier</th>
                <th className="text-left px-2 py-2 font-semibold">Matched</th>
                <th className="text-left px-2 py-2 font-semibold">Existing Personnel</th>
                <th className="text-right px-2 py-2 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const duplicate = row._duplicate || {};
                return (
                  <tr key={row.id} className="border-t">
                    <td className="px-2 py-1.5 text-muted-foreground">#{row._rowNumber}</td>
                    <td className="px-2 py-1.5 font-medium">{row.name || '—'}</td>
                    <td className="px-2 py-1.5 font-mono text-[10px]">
                      {row.qid_no || row.staff_no || row.pid || row.pp_no || '—'}
                    </td>
                    <td className="px-2 py-1.5">{duplicate.field || '—'}</td>
                    <td className="px-2 py-1.5">
                      {duplicate.employee_id ? (
                        <Link to={`/employees/${duplicate.employee_id}`} className="text-primary hover:underline inline-flex items-center gap-1">
                          {duplicate.employee_name || 'Existing record'} <ExternalLink className="w-3 h-3" />
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">{duplicate.message || 'Another row in this batch'}</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-[10px]"
                        onClick={() => { onCorrect(row.id); onOpenChange(false); }}
                      >
                        <PencilLine className="w-3 h-3 mr-1" /> Correct Row
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}