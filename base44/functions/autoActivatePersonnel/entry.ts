import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { checkPermission } from '../../shared/permissionCheck.ts';
import {
  readActivationSettings, activateEmployee, isEligibleForActivation,
  buildReconciliation, summarizeReconciliation, applyReconciliation, resolveStatus,
} from '../../shared/autoActivation.ts';

/**
 * Automatic "Active on Site" synchronization.
 *
 *   activate  — called right after an accepted first clock-in (any source).
 *   preview   — historical reconciliation, dry run (administrators only).
 *   apply     — historical reconciliation, writes the status updates (administrators only).
 *
 * A failure here never affects the attendance record: the punch is already saved
 * before this runs, and reconciliation picks up anything this missed.
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = body.action || 'activate';

    if (action === 'activate') {
      const personnelId = body.personnelId;
      if (!personnelId) return Response.json({ activated: false, reason: 'personnelId is required' });

      const settings = await readActivationSettings(base44);
      if (!settings.enabled) return Response.json({ activated: false, reason: 'Automatic activation is disabled' });

      const source = String(body.source || 'Attendance');
      if (!settings.includeManual && /manual/i.test(source)) {
        return Response.json({ activated: false, reason: 'Manual attendance does not trigger activation' });
      }

      let employee: any = null;
      try { employee = await base44.asServiceRole.entities.Employee.get(personnelId); } catch { employee = null; }
      if (!employee) return Response.json({ activated: false, reason: 'Personnel not found' });
      if (!isEligibleForActivation(employee)) {
        return Response.json({ activated: false, reason: 'Protected status', previous_status: resolveStatus(employee) });
      }

      const result = await activateEmployee(base44, employee, {
        firstAttendanceDate: body.attendanceDate || employee.attendance_start_date || '',
        source,
        method: 'Automatic',
        recordId: body.recordId || '',
      });
      return Response.json({ activated: result.status === 'activated', result });
    }

    // Historical reconciliation is an administrative action.
    const { allowed } = await checkPermission(base44, user, 'attendance.settings.manage');
    if (!allowed) return Response.json({ error: 'Forbidden: administrator access required' }, { status: 403 });

    const range = { fromDate: body.from_date || '', toDate: body.to_date || '' };

    if (action === 'preview') {
      const scan = await buildReconciliation(base44, range);
      return Response.json({
        summary: summarizeReconciliation(scan),
        eligible_sample: scan.eligible.slice(0, 25).map((item: any) => ({
          id: item.employee.id, name: item.employee.name || '', first_attendance_date: item.firstDate,
        })),
        protected_sample: scan.protectedList.slice(0, 25),
        review_sample: scan.reviewList.slice(0, 25),
      });
    }

    if (action === 'apply') {
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const batchRef = `SYNC-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`;
      const result = await applyReconciliation(base44, { batchRef, updatedBy: user.email || '', ...range });
      return Response.json({
        batch_ref: batchRef,
        summary: summarizeReconciliation(result),
        activated: result.activated,
        failed_count: result.failed.length,
        failed_sample: result.failed.slice(0, 25),
      });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Synchronization failed' }, { status: 500 });
  }
});