import { base44 } from '@/api/base44Client';
import {
  resolveShift, calculateDailyStatus, resolveDayStatus, getFinalOut, sameSiteLocation,
  isWorkingDay, isHoliday, hasAttendanceStarted,
} from '@/lib/attendanceEngine';
import { ATTENDANCE_ROSTER_QUERY } from '@/lib/attendanceEligibility';
import { readAllAttendanceRecords, readAllEmployees, readWithRetry } from '@/lib/attendanceFullRead';

// (paging, retry and full-range reading now live in @/lib/attendanceFullRead —
//  the single place that retrieves a complete attendance dataset.)

/**
 * Browser-side builder for the Attendance Reports table.
 *
 * Why it exists: every backend function on this app shares one entity read
 * budget, and when that budget is exhausted the report request fails outright —
 * the table then looked empty even though the attendance was there. This builder
 * reads the same records directly (the caller's own budget), applies the exact
 * same rules as the server, and lets the table show the real data while the
 * server call is unable to answer.
 */

const CHUNK = 500;

const readRange = (dateFrom, dateTo) => readAllAttendanceRecords({ from: dateFrom, to: dateTo });

async function readEmployees(ids) {
  const map = new Map();
  const unique = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < unique.length; i += CHUNK) {
    const rows = await readWithRetry(() => base44.entities.Employee.filter(
      { id: { $in: unique.slice(i, i + CHUNK) } }, 'name', 1000
    ));
    (Array.isArray(rows) ? rows : (rows.items || [])).forEach((e) => map.set(e.id, e));
  }
  return map;
}

const matchPersonnel = (emp, filters) => {
  if (!emp) return true;
  if (filters.company && emp.company !== filters.company) return false;
  if (filters.department && emp.department !== filters.department) return false;
  if (filters.designation && emp.position_application !== filters.designation) return false;
  if (filters.manager && emp.assigned_manager_name !== filters.manager) return false;
  if (filters.dirIndir && emp.dir_indir !== filters.dirIndir) return false;
  if (filters.search) {
    const q = filters.search.toLowerCase();
    const hay = `${emp.name || ''} ${emp.qid_no || ''} ${emp.pid || ''} ${emp.position_application || ''} ${emp.company || ''}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
};

// ── Absent rows ───────────────────────────────────────────────────────────
// An absence leaves NO attendance record, so filtering the records alone can
// never list one — the report was structurally always empty. For the Absent
// Report the roster is read instead, and one row is produced for every monitored
// person with no record on a required working day.
const ABSENT_ROW_CAP = 20000;

const daysBetween = (from, to) => {
  const out = [];
  const d = new Date(from + 'T00:00:00');
  const end = new Date(to + 'T00:00:00');
  for (let guard = 0; guard < 400 && d <= end; guard += 1) {
    out.push(d.toLocaleDateString('en-CA'));
    d.setDate(d.getDate() + 1);
  }
  return out;
};

async function buildAbsentRows({
  dateFrom, dateTo, records, filters, settings, holidays = [],
}) {
  if (!dateFrom || !dateTo) return [];
  // Everyone who has a record of any kind on that day is not absent.
  const recorded = new Set(records.map((r) => `${r.personnel_id}|${r.attendance_date}`));
  const roster = (await readAllEmployees(ATTENDANCE_ROSTER_QUERY))
    .filter((emp) => matchPersonnel(emp, filters));
  const out = [];
  for (const date of daysBetween(dateFrom, dateTo)) {
    if (isHoliday(date, holidays)) continue;
    if (!isWorkingDay(date, settings)) continue;
    for (const emp of roster) {
      if (out.length >= ABSENT_ROW_CAP) return out;
      // Monitoring starts at the person's first clock-in — never before it.
      if (!hasAttendanceStarted(emp, date)) continue;
      if (recorded.has(`${emp.id}|${date}`)) continue;
      if (filters.branch && !sameSiteLocation(emp.work_location, filters.branch)) continue;
      out.push({
        record: {
          id: `absent-${emp.id}-${date}`,
          personnel_id: emp.id,
          employee_name: emp.name,
          company: emp.company,
          attendance_date: date,
          site_location: '',
        },
        emp,
        calcStatus: 'Absent',
        unresolved: false,
        scanned_by: { label: '—', detail: [] },
      });
    }
  }
  return out;
}

// WHO scanned: the record keeps the display names of the accounts that punched.
const scannedByFor = (record) => {
  const names = [record.checked_in_by_name, record.checked_out_by_name].filter(Boolean);
  const unique = [...new Set(names)];
  if (unique.length === 0) return { label: '—', detail: [] };
  return { label: unique.join(' / '), detail: [] };
};

export async function buildReportRowsLocally({
  dateFrom, dateTo, reportType = 'daily', status = '', filters = {},
  settings, shifts = [], assignments = [], holidays = [],
}) {
  const records = await readRange(dateFrom, dateTo);
  const empMap = await readEmployees(records.map((r) => r.personnel_id));
  const now = new Date();

  const rows = records.map((record) => {
    const resolved = empMap.get(record.personnel_id);
    const emp = resolved || { name: record.employee_name, company: record.company };
    const shift = resolveShift(emp, assignments, shifts, settings);
    // A record with a punch keeps its punch-derived status. A record with NO punch
    // is only Absent once attendance monitoring has started for that person;
    // before their first clock-in it is "Not Started". When the personnel record is
    // gone, the stored record alone decides (unchanged behaviour).
    const calcStatus = resolved
      ? resolveDayStatus({
        date: record.attendance_date, emp, record, shift, settings, holidays, now,
      })
      : calculateDailyStatus(record, shift, settings, holidays, now);
    return { record, emp, calcStatus, unresolved: !resolved, scanned_by: scannedByFor(record) };
  })
    // Personnel filters apply to EVERY row. When the personnel record is gone the
    // values stored on the attendance record itself (name, company) are matched —
    // keeping such rows unconditionally made them appear under any search term.
    .filter(({ emp }) => matchPersonnel(emp, filters))
    .filter(({ record, calcStatus }) => {
      if (reportType === 'late') return calcStatus === 'Late' || record.is_late;
      if (reportType === 'absent') return calcStatus === 'Absent';
      if (reportType === 'missing') return calcStatus === 'Missing Check-out' || calcStatus === 'Incomplete';
      if (reportType === 'overtime') return (record.overtime_minutes || 0) > 0;
      return true;
    })
    .filter(({ calcStatus }) => (status ? calcStatus === status : true))
    .filter(({ record }) => (filters.branch ? sameSiteLocation(record.site_location, filters.branch) : true));

  // The Absent Report lists people who did NOT turn up — and they have no record
  // for the day, so its rows are built from the roster (see buildAbsentRows).
  if (reportType === 'absent' && (!status || status === 'Absent')) {
    rows.push(...await buildAbsentRows({
      dateFrom, dateTo, records, filters, settings, holidays,
    }));
  }

  rows.sort((a, b) => {
    const dateCmp = (b.record.attendance_date || '').localeCompare(a.record.attendance_date || '');
    if (dateCmp !== 0) return dateCmp;
    return (a.emp?.name || '').localeCompare(b.emp?.name || '');
  });

  return rows;
}