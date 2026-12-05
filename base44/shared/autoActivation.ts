/**
 * Automatic "Active on Site" activation.
 *
 * ONE rule, used by every attendance source: when eligible personnel record their
 * first VALID clock-in, their personnel status becomes 'Active on Site'.
 *
 *   eligible   → no status yet, or 'Onboarding' (and not flagged inactive,
 *                not demobilized from camp)
 *   protected  → Inactive / demobilized / is_active = false. Never reactivated
 *                automatically — an authorized remobilization is required first.
 *
 * The status itself is the SAME Employee.personnel_status field the Master List
 * reads, so there is never a second, conflicting status.
 *
 * 'Active on Site' is never removed here. Clock-outs, absences, leave, holidays,
 * missing punches or a device outage never change it back.
 */

export const AUTO_ACTIVATION_PERFORMER = 'System (Automatic Attendance)';
export const AUTO_ACTIVATION_REASON = 'First valid attendance recorded';

const ELIGIBLE_STATUSES = ['', 'Onboarding'];
const READ_CHUNK = 20;

const listOf = (res: any) => (Array.isArray(res) ? res : (res?.items || []));

/** The stored status, with the legacy 'Demobilized' value read as Inactive. */
export function resolveStatus(emp: any): string {
  const status = emp?.personnel_status || '';
  if (status === 'Demobilized') return 'Inactive';
  if (status === 'Active') return '';
  return status;
}

/** Only personnel who may be mobilized automatically. */
export function isEligibleForActivation(emp: any): boolean {
  if (!emp?.id) return false;
  if (emp.is_active === false) return false;
  if ((emp.camp_status || '') === 'DEMOBILIZED') return false;
  // Anyone carrying an inactivity marker is never activated, even when the
  // status field itself was left blank or on Onboarding.
  if (emp.inactive_date) return false;
  if (emp.inactive_reason) return false;
  return ELIGIBLE_STATUSES.includes(resolveStatus(emp));
}

/** Settings row — defaults are ON, so the automation works right after rollout. */
export async function readActivationSettings(base44: any) {
  const rows = listOf(
    await base44.asServiceRole.entities.AttendanceSetting.filter({ setting_key: 'global' }, undefined, 10)
  );
  const settings = rows[0] || {};
  return {
    enabled: settings.auto_activate_active_on_site !== false,
    includeManual: settings.auto_activate_include_manual !== false,
  };
}

/**
 * Activate ONE employee. Returns { status: 'activated' | 'protected' }.
 *
 * The status is re-read under a guard right before the write, so an explicit
 * administrative change made a moment earlier is never overwritten.
 */
export async function activateEmployee(base44: any, employee: any, opts: {
  firstAttendanceDate?: string;
  source?: string;
  method?: 'Automatic' | 'Manual';
  recordId?: string;
  batchRef?: string;
  updatedBy?: string;
}) {
  const previousStatus = resolveStatus(employee) || 'Unassigned';
  if (!isEligibleForActivation(employee)) return { status: 'protected', previousStatus };

  // Re-read the record (a single read, never a list query) so an explicit
  // administrative change made a moment earlier is not overwritten.
  const fresh = await base44.asServiceRole.entities.Employee.get(employee.id).catch(() => null);
  if (!fresh || !isEligibleForActivation(fresh)) return { status: 'protected', previousStatus };

  const now = new Date().toISOString();
  const firstDate = opts.firstAttendanceDate || fresh.attendance_start_date || '';
  const storedStart = fresh.attendance_start_date || '';
  const manualEffective = fresh.status_effective_date || '';
  const dateConflict = !!manualEffective && !!firstDate && manualEffective !== firstDate;

  const patch: any = {
    personnel_status: 'Active on Site',
    is_active: true,
    // First attendance date is only ever moved EARLIER (same rule as monitoring start).
    attendance_start_date: firstDate && (!storedStart || firstDate < storedStart) ? firstDate : storedStart,
    // A manually recorded mobilization date is preserved, never silently replaced.
    status_effective_date: manualEffective || firstDate,
    status_changed_at: now,
    status_changed_by: opts.updatedBy || AUTO_ACTIVATION_PERFORMER,
    status_reason: AUTO_ACTIVATION_REASON,
    status_remarks: `Activation: ${opts.method || 'Automatic'} · Source: ${opts.source || 'Attendance'}${opts.batchRef ? ` · Batch: ${opts.batchRef}` : ''}`,
  };

  await base44.asServiceRole.entities.Employee.update(employee.id, patch);

  // Audit history — written only when an actual status transition happened.
  await base44.asServiceRole.entities.ActivityLog.create({
    action: 'update',
    entity_name: 'Employee',
    entity_id: employee.id,
    performed_by: opts.updatedBy || AUTO_ACTIVATION_PERFORMER,
    record_name: fresh.name || employee.name || '',
    changed_fields: ['personnel_status', 'status_effective_date', 'status_changed_at', 'status_changed_by', 'status_reason', 'attendance_start_date'],
    record_snapshot: {
      activation: true,
      previous_status: previousStatus,
      new_status: 'Active on Site',
      first_attendance_date: firstDate,
      effective_date: patch.status_effective_date,
      attendance_record_id: opts.recordId || '',
      activation_method: opts.method || 'Automatic',
      activation_source: opts.source || '',
      synchronization_batch: opts.batchRef || '',
      reason: AUTO_ACTIVATION_REASON,
      updated_at: now,
      updated_by: opts.updatedBy || AUTO_ACTIVATION_PERFORMER,
      date_conflict: dateConflict,
    },
  });

  return { status: 'activated', previousStatus, firstDate, dateConflict };
}

/* ───────────────────── Historical reconciliation ───────────────────── */

async function loadAllEmployees(base44: any) {
  const out: any[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 300; i += 1) {
    const page = await base44.asServiceRole.entities.Employee.filter(
      {}, { sort: 'name', limit: 1000, ...(cursor ? { cursor } : {}) } as any
    );
    const items = listOf(page);
    out.push(...items);
    cursor = Array.isArray(page) ? null : (page?.next_cursor || null);
    if (!cursor || !items.length) break;
  }
  return out;
}

/**
 * First valid clock-in date for every employee that has none stored yet.
 *
 * attendance_start_date already holds the first punch for anyone who has ever
 * clocked in, so the attendance history is only read for the personnel still
 * missing it — in chunks, never one query per person.
 */
async function fillMissingStartDates(base44: any, employees: any[]) {
  const firstBy = new Map<string, string>();
  const missing = employees.filter((e: any) => !e.attendance_start_date);
  for (let i = 0; i < missing.length; i += 100) {
    const ids = missing.slice(i, i + 100).map((e: any) => e.id);
    const rows = listOf(await base44.asServiceRole.entities.AttendanceRecord.filter(
      { personnel_id: { $in: ids }, is_deleted: { $ne: true } },
      { sort: 'attendance_date', limit: 5000 } as any
    ));
    for (const r of rows) {
      const firstIn = r.first_in_at || r.check_in_at || '';
      if (!firstIn || !r.personnel_id || !r.attendance_date) continue;
      const current = firstBy.get(r.personnel_id);
      if (!current || r.attendance_date < current) firstBy.set(r.personnel_id, r.attendance_date);
    }
  }
  return firstBy;
}

/**
 * Personnel who recorded attendance inside an optional date range.
 * Returns null when no range was given (the full history is scanned).
 */
async function attendanceIdsInRange(base44: any, opts: { fromDate?: string; toDate?: string }) {
  if (!opts.fromDate && !opts.toDate) return null;
  const range: any = {};
  if (opts.fromDate) range.$gte = opts.fromDate;
  if (opts.toDate) range.$lte = opts.toDate;
  const query: any = { attendance_date: range, is_deleted: { $ne: true } };

  const ids = new Set<string>();
  let cursor: string | null = null;
  for (let i = 0; i < 100; i += 1) {
    const page = await base44.asServiceRole.entities.AttendanceRecord.filter(
      query, { sort: 'attendance_date', limit: 1000, ...(cursor ? { cursor } : {}) } as any
    );
    const items = listOf(page);
    for (const r of items) if (r.personnel_id) ids.add(r.personnel_id);
    cursor = Array.isArray(page) ? null : (page?.next_cursor || null);
    if (!cursor || !items.length) break;
  }
  return ids;
}

/**
 * Full scan — idempotent, changes nothing.
 * fromDate / toDate narrow it to personnel who recorded attendance in that window;
 * each person's first attendance date is still resolved from their full history.
 */
export async function buildReconciliation(base44: any, opts: { fromDate?: string; toDate?: string } = {}) {
  const employees = (await loadAllEmployees(base44)).filter((e: any) => e && e.id);
  const firstBy = await fillMissingStartDates(base44, employees);
  const firstDateFor = (emp: any) => emp.attendance_start_date || firstBy.get(emp.id) || '';
  const inRange = await attendanceIdsInRange(base44, opts);

  const eligible: any[] = [];
  const protectedList: any[] = [];
  const reviewList: any[] = [];
  let withAttendance = 0;
  let alreadyActive = 0;

  for (const emp of employees) {
    const firstDate = firstDateFor(emp);
    if (!firstDate) continue;
    if (inRange && !inRange.has(emp.id)) continue;
    withAttendance += 1;
    if (resolveStatus(emp) === 'Active on Site') { alreadyActive += 1; continue; }
    if (!isEligibleForActivation(emp)) {
      protectedList.push({ id: emp.id, name: emp.name || '', status: resolveStatus(emp) || 'Unassigned', firstDate });
      continue;
    }
    const manualDate = emp.status_effective_date || '';
    if (manualDate && manualDate !== firstDate) {
      reviewList.push({ id: emp.id, name: emp.name || '', firstDate, manualDate });
    }
    eligible.push({ employee: emp, firstDate });
  }

  return { totalReviewed: employees.length, withAttendance, alreadyActive, eligible, protectedList, reviewList };
}

export function summarizeReconciliation(scan: any) {
  return {
    total_reviewed: scan.totalReviewed,
    with_attendance: scan.withAttendance,
    already_active: scan.alreadyActive,
    eligible: scan.eligible.length,
    protected_personnel: scan.protectedList.length,
    requiring_review: scan.reviewList.length,
    pending_updates: scan.eligible.length,
  };
}

/** Apply — safe to run repeatedly: already Active people are never re-activated. */
export async function applyReconciliation(base44: any, opts: { batchRef: string; updatedBy?: string; fromDate?: string; toDate?: string }) {
  const scan = await buildReconciliation(base44, { fromDate: opts.fromDate, toDate: opts.toDate });
  let activated = 0;
  const failed: any[] = [];

  for (const item of scan.eligible) {
    try {
      const res = await activateEmployee(base44, item.employee, {
        firstAttendanceDate: item.firstDate,
        source: 'Historical Attendance Reconciliation',
        method: 'Automatic',
        batchRef: opts.batchRef,
        updatedBy: opts.updatedBy || '',
      });
      if (res.status === 'activated') activated += 1;
      else failed.push({ id: item.employee.id, name: item.employee.name || '', reason: 'Status changed during synchronization' });
    } catch (error: any) {
      failed.push({ id: item.employee.id, name: item.employee.name || '', reason: error?.message || 'Update failed' });
    }
  }

  return { ...scan, activated, failed };
}