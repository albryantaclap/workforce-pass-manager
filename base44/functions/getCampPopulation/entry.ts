import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { loadCampPopulation } from '../../shared/campPopulation.ts';
import { checkPermission } from '../../shared/permissionCheck.ts';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(error => error.status === 401 ? null : Promise.reject(error));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const permission = await checkPermission(base44, user, 'workforce.como_camp.view');
    if (!permission.allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return Response.json({ error: 'A request object is required.' }, { status: 400 });
    const personnelIds = body.personnelIds === undefined ? null : body.personnelIds;
    if (personnelIds !== null && (!Array.isArray(personnelIds) || personnelIds.length > 100000
      || personnelIds.some(id => typeof id !== 'string' || !id || id.length > 100))) {
      return Response.json({ error: 'Invalid personnel selection.' }, { status: 400 });
    }
    // Read only, user scoped. Camp accommodation is never work attendance.
    return Response.json(await loadCampPopulation(base44, personnelIds));
  } catch (error) {
    return Response.json({ error: error.message || 'Could not load the camp summary.' }, { status: 500 });
  }
}