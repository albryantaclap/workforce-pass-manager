import { createClientFromRequest } from "npm:@base44/sdk@0.8.49";
import { filterEmployees, resolveShift, resolveDayStatus, getFinalOut, matchesBranch } from "../../shared/attendanceCalc.ts";
import { ATTENDANCE_ROSTER_QUERY } from "../../shared/attendanceRoster.ts";
import { fetchAttendanceRecordsInRange } from "../../shared/attendanceRecords.ts";

// Server-side aggregation for the Daily Attendance → Dashboard tab.
// Returns KPIs, currently clocked-in list, check-ins by hour, and department
// snapshot — all computed server-side so the frontend doesn't need to load
// the full employee list or process thousands of records in the browser.
//
// KPI logic matches AttendanceKpiCards.jsx exactly (uses stored
// attendance_status field, same counting rules).
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { date = "", filters = {} } = body;

    // 1. Fetch settings, holidays, shifts, and assignments
    const [settingsRows, holidays, shifts, assignments] = await Promise.all([
      base44.entities.AttendanceSetting.filter({ setting_key: "global" }, undefined, 10),
      base44.entities.AttendanceHoliday.filter({ is_active: true }, undefined, 1000),
      base44.entities.AttendanceShift.list("-created_date", 1000),
      base44.entities.AttendanceShiftAssignment.list("-created_date", 5000),
    ]);
    const settings = settingsRows[0] || {};
    const now = new Date();

    // 2. Fetch all active employees and apply personnel filters
    const employees = await base44.entities.Employee.filter(
      ATTENDANCE_ROSTER_QUERY,
      "name", 100000
    );
    const filteredEmps = filterEmployees(employees, filters);

    // 3. Attendance records for the selected date — ONE read.
    //
    //    This used to walk the roster in 200-person chunks (16+ queries for a
    //    3,000-person roster), which alone pushed the app past its entity read
    //    rate limit and made every attendance report fail. A single day holds a
    //    few hundred records, so it is read once and joined by personnel id.
    const attByPersonnel = new Map<string, any>();
    if (date) {
      const dayRecords = await fetchAttendanceRecordsInRange(base44, date, date);
      for (const r of dayRecords.records) {
        if (!attByPersonnel.has(r.personnel_id)) {
          attByPersonnel.set(r.personnel_id, r);
        }
      }
    }

    // 3b. Branch / Location filter — the day's attendance recorded at the selected
    //     branch (Attendance Settings → Branch / Work Locations).
    const scopedEmps = filters.branch
      ? filteredEmps.filter((e: any) => matchesBranch(attByPersonnel.get(e.id), filters.branch))
      : filteredEmps;

    // 4. Calculate KPIs + derived data (same logic as frontend components)
    let present = 0, absent = 0, late = 0, checkedIn = 0, checkedOut = 0;
    let currentlyWorking = 0, missingCheckout = 0, onLeave = 0, restDay = 0, notStarted = 0;
    const clockedIn: any[] = [];
    const hourCounts: Record<number, number> = {};
    const deptMap = new Map<string, { dept: string; total: number; present: number }>();
    const PRESENT_STATUSES = ["Present", "Late", "Half Day", "Missing Check-out", "Incomplete"];

    for (const emp of scopedEmps) {
      const att = attByPersonnel.get(emp.id);
      // THE day status: a punch always decides. Without a punch the schedule
      // decides (Holiday / Rest Day), and only a person whose attendance
      // monitoring has STARTED (first clock-in on or before this date) can be
      // Absent — anyone who never recorded attendance is "Not Started".
      const shift = resolveShift(emp, assignments, shifts, settings);
      const status = resolveDayStatus(emp, att, date, shift, settings, holidays, now);

      if (status === "Present") present++;
      else if (status === "Late") { present++; late++; }
      else if (status === "Absent") absent++;
      else if (status === "Missing Check-out") { present++; missingCheckout++; }
      else if (status === "Incomplete") { present++; missingCheckout++; }
      else if (status === "Half Day") { present++; }
      else if (status === "On Leave") onLeave++;
      else if (status === "Rest Day") restDay++;
      else if (status === "Holiday") restDay++;
      // Never recorded attendance → not expected to attend yet, never Absent.
      else if (status === "Not Started") notStarted++;

      const firstIn = att?.first_in_at || att?.check_in_at || "";
      // getFinalOut: a FINAL OUT is never inferred from another punch.
      const finalOut = getFinalOut(att);
      if (firstIn && !finalOut) {
        checkedIn++; currentlyWorking++;
        clockedIn.push({ emp, since: firstIn });
      }
      if (finalOut) checkedOut++;

      // Check-ins by hour
      if (firstIn) {
        const h = new Date(firstIn).getHours();
        hourCounts[h] = (hourCounts[h] || 0) + 1;
      }

      // Department snapshot
      const dept = emp.department || "Unassigned";
      if (!deptMap.has(dept)) deptMap.set(dept, { dept, total: 0, present: 0 });
      const entry = deptMap.get(dept)!;
      entry.total++;
      if (PRESENT_STATUSES.includes(status)) entry.present++;
    }

    // Expected = the people attendance is actually required from today: the roster
    // minus those on approved leave, rest days/holidays, and those whose monitoring
    // has not started. They can never be Absent, so they never dilute the rate.
    const expected = scopedEmps.length - onLeave - restDay - notStarted;
    const rate = expected > 0 ? Math.round((present / expected) * 100) : 0;

    // 5. Sort clocked-in by check-in time (oldest first)
    clockedIn.sort((a, b) => new Date(a.since).getTime() - new Date(b.since).getTime());

    // 6. Build check-ins by hour data (same hours as CheckInsByHourChart.jsx)
    const HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
    const hourLabel = (h: number) => {
      const suffix = h < 12 ? "am" : "pm";
      const disp = h <= 12 ? h : h - 12;
      return `${disp}${suffix}`;
    };
    const checkInsByHour = HOURS.map(h => ({ hour: hourLabel(h), count: hourCounts[h] || 0 }));

    // 7. Department snapshot sorted by total descending
    const departments = [...deptMap.values()].sort((a, b) => b.total - a.total);

    return Response.json({
      kpis: {
        total: scopedEmps.length, present, absent, late,
        checkedIn, checkedOut, currentlyWorking,
        missingCheckout, onLeave, restDay, notStarted, rate, expected,
      },
      clockedIn: clockedIn.slice(0, 100).map(({ emp, since }: any) => ({
        id: emp.id, name: emp.name, photo_url: emp.photo_url || "",
        company: emp.company || "", since,
      })),
      checkInsByHour,
      departments,
    });
  } catch (err: any) {
    return Response.json({ error: err.message || "Internal error" }, { status: 500 });
  }
}