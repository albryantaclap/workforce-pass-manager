// Attendance monitoring starts at a person's FIRST VALID CLOCK-IN.
//
// The date is stored on the employee record (attendance_start_date) and is only
// ever moved EARLIER — to the true first clock-in — so monitoring start can never
// drift forward. Daily Attendance uses it to decide whether a required working
// day with no attendance is Absent: before that date (or with no date at all, i.e.
// the person has never clocked in) the day is "Not Started", never Absent.
//
// Mirrors src/lib/attendanceStart.js on the browser side.

export async function stampAttendanceStartDates(base44: any, pairs: any[]): Promise<number> {
  const firstBy = new Map<string, string>();
  for (const p of pairs || []) {
    const id = p?.personnelId;
    const date = p?.date;
    if (!id || !date) continue;
    const current = firstBy.get(id);
    if (!current || date < current) firstBy.set(id, date);
  }
  const ids = [...firstBy.keys()];
  if (!ids.length) return 0;

  const employees: any[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const rows = await base44.asServiceRole.entities.Employee.filter(
      { id: { $in: ids.slice(i, i + 200) } }, "name", 500
    );
    employees.push(...(Array.isArray(rows) ? rows : (rows.items || [])));
  }

  const updates: any[] = [];
  for (const emp of employees) {
    const start = firstBy.get(emp.id);
    if (!start) continue;
    const stored = emp.attendance_start_date || "";
    if (stored && stored <= start) continue;
    updates.push({ id: emp.id, attendance_start_date: start });
  }
  if (!updates.length) return 0;
  await base44.asServiceRole.entities.Employee.bulkUpdate(updates);
  return updates.length;
}