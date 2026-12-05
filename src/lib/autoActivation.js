import { base44 } from '@/api/base44Client';
import { queryClientInstance } from '@/lib/query-client';

const PERSONNEL_QUERY_KEYS = [
  'employees', 'employees-active', 'employees-inactive', 'projection', 'activity-logs',
  'master-list', 'attendance-employees',
];

/** The Master List and its counts read the same records — refresh them all. */
export function refreshPersonnelCaches() {
  PERSONNEL_QUERY_KEYS.forEach((key) => {
    queryClientInstance.invalidateQueries({ queryKey: [key] });
  });
}

/**
 * Cheap local check before a status round-trip: only people with no status yet
 * or still Onboarding can be activated, and never while they are flagged inactive
 * or demobilized from camp.
 */
export function isActivationCandidate(employee) {
  if (!employee) return true;
  if (employee.is_active === false) return false;
  if ((employee.camp_status || '') === 'DEMOBILIZED') return false;
  if (employee.inactive_date) return false;
  if (employee.inactive_reason) return false;
  const status = employee.personnel_status || '';
  return !status || status === 'Onboarding';
}

/**
 * Called after an accepted first clock-in has been saved.
 *
 * Never throws and never blocks the punch: the attendance record is already
 * stored, so a failed status update is retried by historical reconciliation
 * instead of being reported as a failed punch.
 */
export async function syncActiveOnSite({ personnelId, attendanceDate, source = 'ID Card Scanner', recordId = '' }) {
  if (!personnelId) return null;
  try {
    const res = await base44.functions.invoke('autoActivatePersonnel', {
      action: 'activate', personnelId, attendanceDate, source, recordId,
    });
    if (res.data?.activated) refreshPersonnelCaches();
    return res.data;
  } catch (error) {
    console.warn('Active on Site update deferred to reconciliation:', error?.message);
    return null;
  }
}