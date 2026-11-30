import { base44 } from '@/api/base44Client';

/**
 * Attendance monitoring starts at a person's FIRST VALID CLOCK-IN.
 *
 * Called right after a punch session is created. The date lives on the employee
 * record (attendance_start_date) and is only ever moved EARLIER — to the true
 * first clock-in — so monitoring start can never drift forward and a day that
 * was already judged never changes meaning.
 *
 * Daily Attendance uses it to decide whether a required working day with no
 * attendance is Absent: before this date (or with no date at all, i.e. the person
 * has never clocked in) the day is "Not Started", never Absent.
 */
export async function stampAttendanceStartDate(personnelId, attDate) {
  if (!personnelId || !attDate) return;
  const emp = await base44.entities.Employee.get(personnelId);
  if (!emp) return;
  const stored = emp.attendance_start_date || '';
  if (stored && stored <= attDate) return;
  await base44.entities.Employee.update(personnelId, { attendance_start_date: attDate });
}