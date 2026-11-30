import { createClientFromRequest } from "npm:@base44/sdk@0.8.49";

// One-off (and safely re-runnable) backfill of Employee.attendance_start_date
// from the attendance history that already exists.
//
// Daily Attendance marks a required working day Absent only once monitoring has
// started for that person, and monitoring starts at their FIRST VALID CLOCK-IN.
// New punches set the date themselves; this fills it in for everybody who was
// already punching before that rule existed, so their real absence history is
// preserved instead of everyone reading as "Not Started".
//
// The date is only ever moved EARLIER (to the true first clock-in) — it is never
// pushed later, so a person's monitoring start can never drift forward.
//
// Every read pages with the server cursor: a single query is capped at one server
// page, which would silently miss the older months of the ledger.

const PAGE = 5000;

async function readAll(base44: any, entityName: string, query: any, sort: string) {
  const out: any[] = [];
  const seen = new Set<string>();
  let cursor = "";
  for (let guard = 0; guard < 400; guard += 1) {
    const options: any = { sort, limit: PAGE };
    if (cursor) options.cursor = cursor;
    const res = await base44.entities[entityName].filter(query, options);
    if (Array.isArray(res)) {
      res.forEach((row: any) => { if (!seen.has(row.id)) { seen.add(row.id); out.push(row); } });
      break;
    }
    (res.items || []).forEach((row: any) => { if (!seen.has(row.id)) { seen.add(row.id); out.push(row); } });
    if (!res.has_more || !res.next_cursor || res.next_cursor === cursor) break;
    cursor = res.next_cursor;
  }
  return out;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    let body: any = {};
    try { body = await req.json(); } catch { body = {}; }
    const dryRun = body?.dryRun === true;

    // 1. The whole attendance ledger (never truncated by a row cap).
    const records = await readAll(
      base44, "AttendanceRecord", { is_deleted: { $ne: true } }, "attendance_date"
    );

    // 2. Earliest day a person actually clocked in (a record with no punch never
    //    starts monitoring).
    const firstBy = new Map<string, string>();
    for (const r of records) {
      const firstIn = r.first_in_at || r.check_in_at || "";
      if (!firstIn || !r.personnel_id || !r.attendance_date) continue;
      const current = firstBy.get(r.personnel_id);
      if (!current || r.attendance_date < current) firstBy.set(r.personnel_id, r.attendance_date);
    }

    // 3. Apply to every employee whose stored date is missing or later.
    const employees = await readAll(base44, "Employee", {}, "name");
    const updates: any[] = [];
    for (const emp of employees) {
      const start = firstBy.get(emp.id);
      if (!start) continue;
      const stored = emp.attendance_start_date || "";
      if (stored && stored <= start) continue;
      updates.push({ id: emp.id, attendance_start_date: start });
    }

    // 4. Write in batches (bulkUpdate handles 500 records per call).
    let updated = 0;
    if (!dryRun) {
      const BATCH = 500;
      for (let i = 0; i < updates.length; i += BATCH) {
        await base44.asServiceRole.entities.Employee.bulkUpdate(updates.slice(i, i + BATCH));
        updated += Math.min(BATCH, updates.length - i);
      }
    }

    return Response.json({
      dryRun,
      attendanceRecords: records.length,
      employees: employees.length,
      personnelWithAttendance: firstBy.size,
      pendingUpdates: updates.length,
      updated,
    });
  } catch (error: any) {
    return Response.json({ error: error?.message || "Backfill failed" }, { status: 500 });
  }
});