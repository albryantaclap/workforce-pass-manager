import { CAMP_STATUS, resolveCampStatus } from '@/lib/campStatus';

const recordedLocation = (employee) => (employee.current_location || '').trim().toUpperCase();

// Read-only accommodation projection. Never changes Master List or attendance.
export const isCampResident = (employee, latestStay) => {
  const assigned = recordedLocation(employee) === 'COMO CAMP';
  if (!assigned && !latestStay) return false;
  const status = resolveCampStatus(employee, latestStay);
  return status === CAMP_STATUS.INSIDE_CAMP || status === CAMP_STATUS.NOT_CHECKED_IN;
};

export const getCampLocation = (employee, latestStay) => {
  const recorded = recordedLocation(employee);
  if (isCampResident(employee, latestStay)) return 'COMO CAMP';
  return recorded === 'COMO CAMP' ? 'OUTSIDE' : recorded;
};

const blankSummary = () => ({
  total: 0, inside: 0, notCheckedIn: 0, checkedOut: 0, demobilized: 0, outside: 0,
  reconciliation: { storedLocation: 0, includedFromStays: 0, excludedDeparted: 0 },
});

/**
 * Camp summary for a list of personnel, resolved from the SAME latest camp stay
 * the rows display. Total = Inside Camp + Not Checked In; checked-out and
 * demobilized personnel are outside the camp and are not counted.
 */
export function buildCampSummary(employees, latestByPersonnel) {
  const summary = blankSummary();
  const locations = new Map();
  for (const employee of employees) {
    const stay = latestByPersonnel.get(employee.id);
    const recorded = recordedLocation(employee);
    const inScope = recorded === 'COMO CAMP' || !!stay;
    const status = resolveCampStatus(employee, stay);
    const resident = inScope && (status === CAMP_STATUS.INSIDE_CAMP || status === CAMP_STATUS.NOT_CHECKED_IN);
    const location = resident ? 'COMO CAMP' : recorded === 'COMO CAMP' ? 'OUTSIDE' : recorded || 'Unassigned';
    if (resident) summary.total++;
    if (inScope && status === CAMP_STATUS.INSIDE_CAMP) summary.inside++;
    if (inScope && status === CAMP_STATUS.NOT_CHECKED_IN) summary.notCheckedIn++;
    if (inScope && status === CAMP_STATUS.CHECKED_OUT) summary.checkedOut++;
    if (inScope && status === CAMP_STATUS.DEMOBILIZED) summary.demobilized++;
    if (location === 'OUTSIDE') summary.outside++;
    if (recorded === 'COMO CAMP') summary.reconciliation.storedLocation++;
    if (resident && recorded !== 'COMO CAMP') summary.reconciliation.includedFromStays++;
    if (!resident && recorded === 'COMO CAMP') summary.reconciliation.excludedDeparted++;
    locations.set(location, (locations.get(location) || 0) + 1);
  }
  return {
    ...summary,
    locations: [...locations].map(([location, count]) => ({ location, count })).sort((a, b) => b.count - a.count),
  };
}