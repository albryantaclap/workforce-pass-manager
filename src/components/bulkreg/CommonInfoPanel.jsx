import React, { useRef, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Building2, Layers, Users, MapPin, BedDouble, Handshake, Globe2, ChevronDown, BadgeCheck, Briefcase } from 'lucide-react';
import CellPicker from '@/components/bulkreg/CellPicker';

const Field = ({ icon, label, children }) => (
  <div className="space-y-1 min-w-0">
    <Label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
      {icon}{label}
    </Label>
    {children}
  </div>
);

/** Searchable dropdown for the shared values. */
const OptionField = ({ value, onChange, options, placeholder }) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-8 w-full items-center justify-between gap-1 rounded-md border bg-background px-2 text-left text-xs hover:bg-muted/40"
      >
        <span className={`truncate ${value ? '' : 'text-muted-foreground'}`}>{value || `— ${placeholder} —`}</span>
        <ChevronDown className="h-3 w-3 shrink-0 opacity-50" />
      </button>
      {open && (
        <CellPicker
          anchorEl={triggerRef.current}
          options={options || []}
          value={value || ''}
          width={240}
          onSelect={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
};

/**
 * Shared information applied to many rows at once. It never writes to the
 * database — it only fills the draft rows currently in the grid.
 */
export default function CommonInfoPanel({ common, setCommon, options, onApply, selectedCount, rowCount }) {
  const patch = (key, value) => setCommon(prev => ({ ...prev, [key]: value }));

  return (
    <Card className="border-primary/20 bg-primary/[0.03]">
      <CardContent className="p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold">Common Information</p>
            <p className="text-[10px] text-muted-foreground">Fill shared values for many personnel at once. Individual cells stay editable afterwards.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => onApply('all')} disabled={!rowCount}>
              Apply to All Rows
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => onApply('selected')} disabled={!selectedCount}>
              Apply to Selected ({selectedCount})
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => onApply('empty')} disabled={!rowCount}>
              Empty Cells Only
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2">
          <Field icon={<Building2 className="w-3 h-3" />} label="Company">
            <OptionField value={common.company} onChange={v => patch('company', v)} options={options.companies} placeholder="Company" />
          </Field>
          <Field icon={<Briefcase className="w-3 h-3" />} label="Company Type">
            <OptionField value={common.company_type} onChange={v => patch('company_type', v)} options={options.companyTypes} placeholder="Company Type" />
          </Field>
          <Field icon={<Layers className="w-3 h-3" />} label="Department">
            <OptionField value={common.department} onChange={v => patch('department', v)} options={options.departments} placeholder="Department" />
          </Field>
          <Field icon={<BadgeCheck className="w-3 h-3" />} label="Position (Application)">
            <OptionField value={common.position_application} onChange={v => patch('position_application', v)} options={options.positions} placeholder="Position" />
          </Field>
          <Field icon={<Users className="w-3 h-3" />} label="Designation (Org Chart)">
            <OptionField value={common.designation_org_chart} onChange={v => patch('designation_org_chart', v)} options={options.positions} placeholder="Designation" />
          </Field>
          <Field icon={<MapPin className="w-3 h-3" />} label="Location">
            <OptionField value={common.current_location} onChange={v => patch('current_location', v)} options={options.locations} placeholder="Location" />
          </Field>
          <Field icon={<BedDouble className="w-3 h-3" />} label="Room Type">
            <OptionField value={common.como_room_type} onChange={v => patch('como_room_type', v)} options={options.roomTypes} placeholder="Room Type" />
          </Field>
          <Field icon={<Globe2 className="w-3 h-3" />} label="Nationality">
            <OptionField value={common.nationality} onChange={v => patch('nationality', v)} options={options.nationalities} placeholder="Nationality" />
          </Field>
          <Field icon={<Handshake className="w-3 h-3" />} label="Sponsor">
            <Input className="h-8 text-xs" value={common.sponsor || ''} onChange={e => patch('sponsor', e.target.value)} placeholder="Sponsor" />
          </Field>
        </div>
      </CardContent>
    </Card>
  );
}