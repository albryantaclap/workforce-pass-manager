import React, { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import MultiSelect from '@/components/common/MultiSelect';
import { Search, SlidersHorizontal, ChevronDown, X } from 'lucide-react';
import { CAMP_STATUS_FILTER_OPTIONS } from '@/lib/masterListFilters';
import { DatePickerPill } from '@/components/common/FilterToolbar';

/**
 * The ONE Search & Filter section of the Master List.
 *
 * It is rendered once, above the tabs, and serves All Personnel, Active on Site,
 * Onboarding and Inactive alike: same controls, same order, same styling, same
 * behaviour. It is fully controlled — the host page owns the filter state, so
 * switching tabs keeps every selection and only changes the dataset the filters
 * are applied to.
 */
export default function MasterListFilters({
  filters, onChange, options,
  searchValue, onSearchChange,
  hasActiveFilters, onClear,
}) {
  const [open, setOpen] = useState(true);
  const set = (patch) => onChange(patch);

  const { companyOptions = [], positionOptions = [], departmentOptions = [], locationOptions = [],
    rlicStatusOptions = [], pidStatusOptions = [], medicalResultOptions = [], trainingStatusOptions = [],
    roomTypeOptions = [], managers = [] } = options || {};

  const managerOptions = managers.map(m => ({ value: m.id, label: m.label }));
  const medicalOptions = [{ value: 'NEW', label: 'New' }, ...medicalResultOptions];

  return (
    <Card className="p-4">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider hover:text-foreground transition-colors"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        Filters
        {hasActiveFilters && (
          <span className="bg-primary text-primary-foreground text-[10px] font-bold px-2 py-0.5 rounded-full leading-none">Active</span>
        )}
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>

      <div className={`mt-3 ${open ? '' : 'hidden'}`}>
        {/* Row 1 — search, company, position, department, RLIC */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 mb-3">
          <div className="relative col-span-2 xl:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Name, QID, PP, PID..."
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-9"
            />
          </div>
          <MultiSelect options={companyOptions} value={filters.companies} onChange={v => set({ companies: v })} placeholder="All Companies" className="dropdown-company" />
          <MultiSelect options={positionOptions} value={filters.positions} onChange={v => set({ positions: v })} placeholder="Filter by position" className="dropdown-position" />
          <MultiSelect options={departmentOptions} value={filters.departments} onChange={v => set({ departments: v })} placeholder="Filter by department" className="dropdown-department" />
          <Select value={filters.rlic} onValueChange={v => set({ rlic: v })}>
            <SelectTrigger className="dropdown-status"><SelectValue placeholder="RLIC Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All RLIC</SelectItem>
              {rlicStatusOptions.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Row 2 — PID status, gate pass status, medical, location, DIR/INDIR, training, camp */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 mb-3">
          <MultiSelect options={pidStatusOptions} value={filters.pidStatuses} onChange={v => set({ pidStatuses: v })} placeholder="PID Status" className="dropdown-status" />
          <MultiSelect options={rlicStatusOptions} value={filters.gatePasses} onChange={v => set({ gatePasses: v })} placeholder="GP Statuses" className="dropdown-status" />
          <MultiSelect options={medicalOptions} value={filters.medicals} onChange={v => set({ medicals: v })} placeholder="Medical Result" className="dropdown-status" />
          <Select value={filters.locations} onValueChange={v => set({ locations: v })}>
            <SelectTrigger className="dropdown-location"><SelectValue placeholder="Location" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Locations</SelectItem>
              {locationOptions.map(l => <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.training} onValueChange={v => set({ training: v })}>
            <SelectTrigger className="dropdown-training"><SelectValue placeholder="Training Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Training Status</SelectItem>
              {trainingStatusOptions.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.campStatus} onValueChange={v => set({ campStatus: v })}>
            <SelectTrigger className="dropdown-status"><SelectValue placeholder="Camp Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Camp Status</SelectItem>
              {CAMP_STATUS_FILTER_OPTIONS.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Row 3 — room type, manager, direct/indirect */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
          <MultiSelect options={roomTypeOptions} value={filters.roomTypes} onChange={v => set({ roomTypes: v })} placeholder="Room Type" className="dropdown-location" />
          <MultiSelect options={managerOptions} value={filters.managerIds} onChange={v => set({ managerIds: v })} placeholder="All Managers" className="dropdown-manager" />
          <Select value={filters.dir} onValueChange={v => set({ dir: v })}>
            <SelectTrigger className="dropdown-location">
              <span className="truncate">
                {filters.dir === 'DIR' ? 'DIR' : filters.dir === 'INDIR' ? 'INDIR' : 'Direct / Indirect'}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="DIR">DIR</SelectItem>
              <SelectItem value="INDIR">INDIR</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Date ranges — same pill style as the Dashboard filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {[
            { label: 'Training Scheduled', from: 'trainingScheduledFrom', to: 'trainingScheduledTo', color: 'teal' },
            { label: 'Medical TR Approved', from: 'medicalTrApprovedFrom', to: 'medicalTrApprovedTo', color: 'blue' },
            { label: 'Gate Pass Submitted', from: 'gpIssueFrom', to: 'gpIssueTo', color: 'emerald' },
            { label: 'Gate Pass Received', from: 'gpReceivedFrom', to: 'gpReceivedTo', color: 'amber' },
            { label: 'Project ID Issue', from: 'pidIssueFrom', to: 'pidIssueTo', color: 'violet' },
            { label: 'Inactive Date', from: 'inactiveFrom', to: 'inactiveTo', color: 'rose' },
          ].map(range => (
            <DatePickerPill
              key={range.from}
              label={range.label}
              color={range.color}
              fullWidth
              from={filters.dates[range.from]}
              to={filters.dates[range.to]}
              onRange={(f, t) => set({ dates: { ...filters.dates, [range.from]: f, [range.to]: t } })}
            />
          ))}
        </div>

        {hasActiveFilters && (
          <div className="mt-3 flex justify-end">
            <Button variant="outline" size="sm" onClick={onClear}>
              <X className="w-3.5 h-3.5 mr-1" /> Clear Filters
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}