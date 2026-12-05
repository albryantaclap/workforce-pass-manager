import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { UserPlus, Table2, FileSpreadsheet, ArrowRight } from 'lucide-react';

const OPTIONS = [
  {
    key: 'single',
    title: 'Add Single Personnel',
    description: 'Open the standard personnel registration form with all existing fields and validations.',
    icon: UserPlus,
    tone: 'border-primary/30 bg-primary/5 text-primary',
    to: '/employees/new',
  },
  {
    key: 'bulk',
    title: 'Bulk Add Personnel',
    description: 'Enter many personnel at once in a spreadsheet grid, or paste rows straight from Excel.',
    icon: Table2,
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    to: '/master-list/bulk-register',
  },
  {
    key: 'import',
    title: 'Import Excel / CSV',
    description: 'Download the registration template, upload your manpower list and map the columns before saving.',
    icon: FileSpreadsheet,
    tone: 'border-amber-200 bg-amber-50 text-amber-700',
    to: '/master-list/bulk-register?import=1',
  },
];

export default function AddPersonnelOptions({ open, onOpenChange }) {
  const navigate = useNavigate();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-base">Add Personnel</DialogTitle>
          <DialogDescription className="text-xs">
            Register one person, a whole crew, or an entire manpower file. Every option writes to the same Master List.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 md:grid-cols-3">
          {OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.key}
                onClick={() => { onOpenChange(false); navigate(option.to); }}
                className="group flex h-full flex-col items-start gap-2 rounded-xl border p-3 text-left transition-all hover:shadow-md hover:-translate-y-0.5"
              >
                <span className={`flex h-9 w-9 items-center justify-center rounded-lg border ${option.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-sm font-semibold leading-tight">{option.title}</span>
                <span className="text-[11px] leading-snug text-muted-foreground flex-1">{option.description}</span>
                <span className="flex items-center gap-1 text-[11px] font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
                  Continue <ArrowRight className="h-3 w-3" />
                </span>
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}