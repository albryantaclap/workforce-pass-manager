import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Building2, Layers, Users, UserCog, MapPin, ArrowLeftRight, Handshake, Globe2, BadgeCheck } from 'lucide-react';
import { PERSONNEL_STATUSES } from '@/lib/personnelStatus';

const Field = ({ icon, label, children }) => (
  <div className="space-y-1 min-w-0">
    <Label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
      {icon}{label}
    </Label>
    {children}
  </div>
);

const OptionSelect = ({ value, onChange, options, placeholder }) => (
  <Select value={value || 'none'} onValueChange={(v) => onChange(v === 'none' ? '' : v)}>
    <SelectTrigger className="h-8 text-xs">
      <SelectValue placeholder={placeholder} />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="none">— {placeholder} —</SelectItem>
      {options.map(o => (
        <SelectItem key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</SelectItem>
      ))}
    </SelectContent>
  </Select>
);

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
            <OptionSelect value={common.company} onChange={v => patch('company', v)} options={options.companies} placeholder="Company" />
          </Field>
          <Field icon={<Layers className="w-3 h-3" />} label="Department">
            <OptionSelect value={common.department} onChange={v => patch('department', v)} options={options.departments} placeholder="Department" />
          </Field>
          <Field icon={<BadgeCheck className="w-3 h-3" />} label="Designation / Position">
            <OptionSelect value={common.position_application} onChange={v => patch('position_application', v)} options={options.positions} placeholder="Designation" />
          </Field>
          <Field icon={<UserCog className="w-3 h-3" />} label="Manager">
            <OptionSelect
              value={common.assigned_manager_name}
              onChange={(v) => {
                const manager = (options.managers || []).find(m => m.value === v);
                setCommon(prev => ({ ...prev, assigned_manager_name: v, assigned_manager_id: manager?.id || '' }));
              }}
              options={options.managers}
              placeholder="Manager"
            />
          </Field>
          <Field icon={<MapPin className="w-3 h-3" />} label="Branch / Location">
            <OptionSelect value={common.current_location} onChange={v => patch('current_location', v)} options={options.locations} placeholder="Location" />
          </Field>
          <Field icon={<ArrowLeftRight className="w-3 h-3" />} label="DIR / INDIR">
            <OptionSelect value={common.dir_indir} onChange={v => patch('dir_indir', v)} options={[{ value: 'DIR', label: 'DIR' }, { value: 'INDIR', label: 'INDIR' }]} placeholder="DIR / INDIR" />
          </Field>
          <Field icon={<Handshake className="w-3 h-3" />} label="Sponsorship">
            <Input className="h-8 text-xs" value={common.sponsor || ''} onChange={e => patch('sponsor', e.target.value)} placeholder="Sponsor" />
          </Field>
          <Field icon={<Globe2 className="w-3 h-3" />} label="Nationality">
            <OptionSelect value={common.nationality} onChange={v => patch('nationality', v)} options={options.nationalities} placeholder="Nationality" />
          </Field>
          <Field icon={<Users className="w-3 h-3" />} label="Personnel Status">
            <OptionSelect
              value={common.personnel_status}
              onChange={v => patch('personnel_status', v)}
              options={PERSONNEL_STATUSES.map(s => ({ value: s, label: s }))}
              placeholder="Onboarding"
            />
          </Field>
        </div>
      </CardContent>
    </Card>
  );
}