import { CAMP_STATUS, resolveCampStatus } from '@/lib/campStatus';

// Read-only accommodation projection. Never changes Master List or attendance.
export const isCampResident = (employee, latestStay) => {
  const assigned = (employee.current_location || '').trim().toUpperCase() === 'COMO CAMP';
  if (!assigned && !latestStay) return false;
  const status = resolveCampStatus(employee, latestStay);
  return status === CAMP_STATUS.INSIDE_CAMP || status === CAMP_STATUS.NOT_CHECKED_IN;
};

export const getCampLocation = (employee, latestStay) => {
  const recorded = (employee.current_location || '').trim().toUpperCase();
  if (isCampResident(employee, latestStay)) return 'COMO CAMP';
  return recorded === 'COMO CAMP' ? 'OUTSIDE' : recorded;
};