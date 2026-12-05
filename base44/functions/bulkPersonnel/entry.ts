import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  UNIQUE_IDENTIFIERS,
  IDENTIFIER_LABELS,
  normalizeRow,
  validateRow,
  buildEmployeePayload,
  chunk,
} from '../../shared/bulkPersonnelRules.ts';

const MAX_VALIDATE_ROWS = 500;
const MAX_REGISTER_ROWS = 100;

const toArray = (res) => (Array.isArray(res) ? res : (res?.items || []));

const key = (value) => String(value ?? '').trim().toUpperCase();

/** Load every existing personnel matching the identifiers of the given rows. */
async function loadExisting(base44, rows) {
  const maps = {};
  UNIQUE_IDENTIFIERS.forEach((field) => { maps[field] = new Map(); });

  const queries = [];
  for (const field of UNIQUE_IDENTIFIERS) {
    const values = [...new Set(rows.map((r) => r[field]).filter(Boolean))];
    for (const part of chunk(values, 100)) {
      queries.push({ field, values: part });
    }
  }

  for (const group of chunk(queries, 5)) {
    const settled = await Promise.allSettled(
      group.map((q) => base44.entities.Employee.filter({ [q.field]: { $in: q.values } }, { limit: 5000 }))
    );
    settled.forEach((result, i) => {
      if (result.status !== 'fulfilled') return;
      const field = group[i].field;
      for (const emp of toArray(result.value)) {
        const value = key(emp[field]);
        if (value && !maps[field].has(value)) maps[field].set(value, emp);
      }
    });
  }

  return maps;
}

function findDuplicate(row, maps) {
  for (const field of UNIQUE_IDENTIFIERS) {
    const value = key(row[field]);
    if (!value) continue;
    const emp = maps[field].get(value);
    if (emp) {
      return {
        employee_id: emp.id,
        employee_name: emp.name || '',
        field: IDENTIFIER_LABELS[field],
        field_key: field,
      };
    }
  }
  return null;
}

function rememberRow(row, maps) {
  for (const field of UNIQUE_IDENTIFIERS) {
    const value = key(row[field]);
    if (value && !maps[field].has(value)) maps[field].set(value, { id: '', name: row.name });
  }
}

async function handleValidate(base44, rows) {
  const normalized = rows.map((r) => normalizeRow(r));
  const maps = await loadExisting(base44, normalized);

  const results = normalized.map((row, index) => {
    const { errors, warnings } = validateRow(row);
    const duplicate = errors.length ? null : findDuplicate(row, maps);
    let status = 'Valid';
    if (errors.length) status = 'Error';
    else if (duplicate) status = 'Duplicate';
    else if (warnings.length) status = 'Warning';
    return { index, status, errors, warnings, duplicate, row };
  });

  // Duplicates inside the submitted set (later rows point at the earlier one).
  const seen = new Map();
  for (const result of results) {
    if (result.status === 'Error') continue;
    const row = result.row;
    for (const field of UNIQUE_IDENTIFIERS) {
      const value = key(row[field]);
      if (!value) continue;
      if (seen.has(value)) {
        result.status = 'Duplicate';
        result.duplicate = {
          employee_id: '',
          employee_name: '',
          field: IDENTIFIER_LABELS[field],
          field_key: field,
          within_batch: true,
          row_index: seen.get(value),
        };
        break;
      }
    }
    if (result.status !== 'Duplicate') {
      for (const field of UNIQUE_IDENTIFIERS) {
        const value = key(row[field]);
        if (value) seen.set(value, result.index);
      }
    }
  }

  return results;
}

async function handleRegister(base44, user, batchId, rowIds) {
  const page = await base44.entities.BulkRegistrationRow.filter({ id: { $in: rowIds } }, { limit: MAX_REGISTER_ROWS });
  const records = toArray(page).sort((a, b) => (a.row_index || 0) - (b.row_index || 0));

  const normalizedRows = records.map((rec) => normalizeRow(rec.payload || {}));
  const maps = await loadExisting(base44, normalizedRows);

  const results = [];
  const toCreate = [];
  const seenInCall = new Map();

  for (const rec of records) {
    if (rec.status === 'Registered' && rec.registered_personnel_id) {
      results.push({ row_id: rec.id, status: 'Registered', personnel_id: rec.registered_personnel_id, already: true });
      continue;
    }

    const { row, errors, warnings } = validateRow(rec.payload || {});

    if (errors.length) {
      await base44.entities.BulkRegistrationRow.update(rec.id, {
        status: 'Error',
        errors,
        warnings,
        message: errors[0].message,
      });
      results.push({ row_id: rec.id, status: 'Error', errors, message: errors[0].message });
      continue;
    }

    const duplicate = findDuplicate(row, maps);
    if (duplicate) {
      await base44.entities.BulkRegistrationRow.update(rec.id, {
        status: 'Duplicate',
        errors: [],
        warnings,
        duplicate_of: duplicate.employee_id || '',
        duplicate_name: duplicate.employee_name || '',
        duplicate_field: duplicate.field,
        message: duplicate.within_batch
          ? `Duplicate of another row in this batch (${duplicate.field})`
          : `Already exists in the Master List (${duplicate.field})`,
      });
      results.push({ row_id: rec.id, status: 'Duplicate', duplicate, message: 'Duplicate personnel' });
      continue;
    }

    let withinBatch = null;
    for (const field of UNIQUE_IDENTIFIERS) {
      const value = key(row[field]);
      if (!value) continue;
      if (seenInCall.has(value)) {
        withinBatch = { field, row_index: seenInCall.get(value) };
        break;
      }
    }
    if (withinBatch) {
      await base44.entities.BulkRegistrationRow.update(rec.id, {
        status: 'Duplicate',
        duplicate_field: IDENTIFIER_LABELS[withinBatch.field],
        message: `Duplicate of row ${withinBatch.row_index + 1} in this batch (${IDENTIFIER_LABELS[withinBatch.field]})`,
      });
      results.push({ row_id: rec.id, status: 'Duplicate', message: 'Duplicate inside the batch' });
      continue;
    }
    for (const field of UNIQUE_IDENTIFIERS) {
      const value = key(row[field]);
      if (value) seenInCall.set(value, rec.row_index ?? 0);
    }

    toCreate.push({ rec, payload: buildEmployeePayload(row), warnings, row });
  }

  for (const group of chunk(toCreate, 100)) {
    const updates = [];
    let createdRecords = null;

    try {
      createdRecords = await base44.entities.Employee.bulkCreate(group.map((item) => item.payload));
    } catch (error) {
      createdRecords = null;
    }

    if (!Array.isArray(createdRecords) || createdRecords.length !== group.length) {
      // Fall back to one create per record so a single bad row cannot sink the batch.
      createdRecords = [];
      for (const item of group) {
        try {
          const created = await base44.entities.Employee.create(item.payload);
          createdRecords.push(created);
        } catch (error) {
          createdRecords.push(null);
        }
      }
    }

    group.forEach((item, index) => {
      const employee = createdRecords[index];
      if (employee?.id) {
        rememberRow(item.row, maps);
        updates.push({
          id: item.rec.id,
          status: 'Registered',
          errors: [],
          warnings: item.warnings,
          registered_personnel_id: employee.id,
          registered_at: new Date().toISOString(),
          message: 'Registered',
        });
        results.push({ row_id: item.rec.id, status: 'Registered', personnel_id: employee.id });
      } else {
        updates.push({
          id: item.rec.id,
          status: 'Failed',
          message: 'Could not create the personnel record',
        });
        results.push({ row_id: item.rec.id, status: 'Failed', message: 'Could not create the personnel record' });
      }
    });

    if (updates.length) await base44.entities.BulkRegistrationRow.bulkUpdate(updates);
  }

  const registered = results.filter((r) => r.status === 'Registered').length;
  const failed = results.filter((r) => r.status === 'Failed').length;
  const duplicates = results.filter((r) => r.status === 'Duplicate').length;
  const invalid = results.filter((r) => r.status === 'Error').length;

  return { results, registered, failed, duplicates, invalid, by: user.email };
}

async function handleFinalize(base44, user, batchId) {
  const query = { batch_id: batchId };
  const [total, registered, failed, duplicates, invalid, warnings, skipped] = await Promise.all([
    base44.entities.BulkRegistrationRow.count(query),
    base44.entities.BulkRegistrationRow.count({ ...query, status: 'Registered' }),
    base44.entities.BulkRegistrationRow.count({ ...query, status: 'Failed' }),
    base44.entities.BulkRegistrationRow.count({ ...query, status: 'Duplicate' }),
    base44.entities.BulkRegistrationRow.count({ ...query, status: 'Error' }),
    base44.entities.BulkRegistrationRow.count({ ...query, status: 'Warning' }),
    base44.entities.BulkRegistrationRow.count({ ...query, status: 'Skipped' }),
  ]);

  let status = 'Failed';
  if (registered > 0 && registered === total) status = 'Completed';
  else if (registered > 0) status = 'Partially Completed';
  else if (total === 0) status = 'Draft';

  const patch = {
    status,
    total_records: total,
    registered_count: registered,
    failed_count: failed,
    duplicate_count: duplicates,
    invalid_count: invalid,
    warning_count: warnings,
    skipped_count: skipped,
    completed_at: new Date().toISOString(),
    registered_by: user.email || '',
    registered_by_name: user.full_name || '',
  };
  await base44.entities.BulkRegistrationBatch.update(batchId, patch);
  return patch;
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    if (action === 'validate') {
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (!rows.length) return Response.json({ error: 'rows is required' }, { status: 400 });
      if (rows.length > MAX_VALIDATE_ROWS) {
        return Response.json({ error: `Validate at most ${MAX_VALIDATE_ROWS} rows per call` }, { status: 400 });
      }
      const results = await handleValidate(base44, rows);
      return Response.json({ results });
    }

    if (action === 'register') {
      const batchId = body.batch_id;
      const rowIds = Array.isArray(body.row_ids) ? body.row_ids : [];
      if (!batchId) return Response.json({ error: 'batch_id is required' }, { status: 400 });
      if (!rowIds.length) return Response.json({ error: 'row_ids is required' }, { status: 400 });
      if (rowIds.length > MAX_REGISTER_ROWS) {
        return Response.json({ error: `Register at most ${MAX_REGISTER_ROWS} rows per call` }, { status: 400 });
      }

      const batch = await base44.entities.BulkRegistrationBatch.get(batchId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!batch) return Response.json({ error: 'Batch not found' }, { status: 404 });

      const summary = await handleRegister(base44, user, batchId, rowIds);
      return Response.json(summary);
    }

    if (action === 'finalize') {
      const batchId = body.batch_id;
      if (!batchId) return Response.json({ error: 'batch_id is required' }, { status: 400 });
      const batch = await base44.entities.BulkRegistrationBatch.get(batchId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!batch) return Response.json({ error: 'Batch not found' }, { status: 404 });
      const summary = await handleFinalize(base44, user, batchId);
      return Response.json({ batch: summary });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}