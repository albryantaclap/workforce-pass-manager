const normalizedLocation = (employee) => (employee.current_location || '').trim().toUpperCase();
const newSummary = () => ({
  total: 0, inside: 0, notCheckedIn: 0, checkedOut: 0, demobilized: 0, outside: 0,
  reconciliation: { storedLocation: 0, includedFromStays: 0, excludedDeparted: 0, conflictingStays: 0 },
});

async function eachPage(entity, query, fields, sort, consume) {
  let cursor;
  do {
    const page = await entity.filter(query, { limit: 2000, fields, sort, ...(cursor ? { cursor } : {}) });
    for (const record of page.items) consume(record);
    if (page.has_more && !page.next_cursor) throw new Error('Camp summary could not read the complete dataset.');
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor);
}

// Matches the existing camp table: an outstanding open stay takes precedence
// over completed stays. Conflicting histories are disclosed, never repaired
// by a report. Daily Attendance is not read or changed.
export async function loadCampPopulation(base44, personnelIds) {
  const latest = new Map();
  const open = new Map();
  await eachPage(base44.entities.ComoCampStay, { is_deleted: { $ne: true } },
    ['id', 'personnel_id', 'check_in_at', 'check_out_at'], '-check_in_at', (stay) => {
      if (!stay.personnel_id || !stay.check_in_at) return;
      if (!latest.has(stay.personnel_id)) latest.set(stay.personnel_id, stay);
      if (!stay.check_out_at && !open.has(stay.personnel_id)) open.set(stay.personnel_id, stay);
    });
  const overall = newSummary();
  const filtered = newSummary();
  const locations = new Map();
  const scope = personnelIds === null ? null : new Set(personnelIds);
  await eachPage(base44.entities.Employee, { is_active: true },
    ['id', 'current_location', 'camp_status', 'personnel_status'], 'id', (employee) => {
      const mostRecent = latest.get(employee.id);
      const stay = open.get(employee.id) || mostRecent;
      const recorded = normalizedLocation(employee);
      const inScope = recorded === 'COMO CAMP' || !!stay;
      const demobilized = employee.camp_status === 'DEMOBILIZED' || employee.personnel_status === 'Demobilized';
      const status = demobilized ? 'DEMOBILIZED' : stay?.check_in_at && !stay.check_out_at ? 'INSIDE_CAMP'
        : stay?.check_out_at ? 'CHECKED_OUT' : employee.camp_status || 'NOT_CHECKED_IN';
      const resident = inScope && (status === 'INSIDE_CAMP' || status === 'NOT_CHECKED_IN');
      const location = resident ? 'COMO CAMP' : recorded === 'COMO CAMP' ? 'OUTSIDE' : recorded || 'Unassigned';
      const conflict = inScope && !demobilized && !!open.get(employee.id) && !!mostRecent?.check_out_at
        && mostRecent.check_in_at > open.get(employee.id).check_in_at;
      const add = (summary) => {
        if (resident) summary.total++;
        if (inScope && status === 'INSIDE_CAMP') summary.inside++;
        if (inScope && status === 'NOT_CHECKED_IN') summary.notCheckedIn++;
        if (inScope && status === 'CHECKED_OUT') summary.checkedOut++;
        if (inScope && status === 'DEMOBILIZED') summary.demobilized++;
        if (location === 'OUTSIDE') summary.outside++;
        if (recorded === 'COMO CAMP') summary.reconciliation.storedLocation++;
        if (resident && recorded !== 'COMO CAMP') summary.reconciliation.includedFromStays++;
        if (!resident && recorded === 'COMO CAMP') summary.reconciliation.excludedDeparted++;
        if (conflict) summary.reconciliation.conflictingStays++;
      };
      add(overall);
      if (!scope || scope.has(employee.id)) {
        add(filtered);
        locations.set(location, (locations.get(location) || 0) + 1);
      }
    });
  return { overall, filtered: { ...filtered, locations: [...locations].map(([location, count]) => ({ location, count })) }, generatedAt: new Date().toISOString() };
}