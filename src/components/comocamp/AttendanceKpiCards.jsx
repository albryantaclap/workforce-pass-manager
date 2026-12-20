import React, { useMemo } from 'react';
import { Users, LogIn, LogOut, DoorOpen, UserMinus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { resolveCampStatus, CAMP_STATUS } from '@/lib/campStatus';

// COMO Camp stay KPI strip. Counts are resolved from the SAME latest camp stay
// the table rows display, so the cards always agree with the list:
//   Inside Camp    → open stay
//   Checked Out    → latest stay closed
//   Not Checked In → no camp stay recorded for that person at all
// These are CAMP/ACCOMMODATION counts only — they never affect work attendance.
export default function AttendanceKpiCards({ data, latestByPersonnel, onCard }) {
  const stats = useMemo(() => {
    let checkedIn = 0, checkedOut = 0, notCheckedIn = 0;
    for (const e of data) {
      const st = resolveCampStatus(e, latestByPersonnel.get(e.id));
      if (st === CAMP_STATUS.INSIDE_CAMP) checkedIn++;
      else if (st === CAMP_STATUS.CHECKED_OUT) checkedOut++;
      else if (st === CAMP_STATUS.NOT_CHECKED_IN) notCheckedIn++;
    }
    return {
      // Camp total = Inside Camp + Not Checked In only. Checked-out (and
      // demobilized) personnel are outside COMO Camp, so they are not counted,
      // though they stay listed in the tab for their records.
      total: checkedIn + notCheckedIn,
      checkedIn,
      checkedOut,
      inside: checkedIn,
      notCheckedIn,
    };
  }, [data, latestByPersonnel]);

  const cards = [
    { id: 'attTotal', label: 'Total Personnel', value: stats.total, icon: Users, cls: 'bg-slate-50 text-slate-700 border-slate-200' },
    { id: 'attCheckedIn', label: 'Inside Camp', value: stats.checkedIn, icon: LogIn, cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    { id: 'attCheckedOut', label: 'Checked Out', value: stats.checkedOut, icon: LogOut, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { id: 'attInside', label: 'Currently Inside', value: stats.inside, icon: DoorOpen, cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    { id: 'attNotCheckedIn', label: 'Not Checked In', value: stats.notCheckedIn, icon: UserMinus, cls: 'bg-red-50 text-red-700 border-red-200' },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {cards.map(c => {
        const Icon = c.icon;
        const interactive = !!onCard;
        return (
          <button
            key={c.id}
            type="button"
            disabled={!interactive}
            onClick={interactive ? () => onCard(c.id) : undefined}
            className={cn(
              'flex items-center gap-3 p-3 rounded-xl border text-left transition-shadow',
              c.cls,
              interactive && 'hover:shadow-md cursor-pointer',
              !interactive && 'cursor-default'
            )}
          >
            <div className="p-2 rounded-lg bg-white/60"><Icon className="w-4 h-4" /></div>
            <div>
              <div className="text-xl font-bold leading-none">{c.value}</div>
              <div className="text-[10px] font-medium mt-1 opacity-80">{c.label}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
}