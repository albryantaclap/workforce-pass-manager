/**
 * Shared personnel row rules for bulk registration.
 *
 * Used by the bulkPersonnel backend function so validation and duplicate
 * detection are authoritative on the server, not only in the browser.
 */

export const ROW_KEYS = [
  'name',
  'position_application',
  'designation_org_chart',
  'department',
  'company',
  'company_type',
  'nationality',
  'religion',
  'current_location',
  'como_room_type',
  'camp_check_in_at',
  'camp_check_out_at',
  'contact_details',
  'sponsor',
  'qid_no',
  'qid_expiry',
  'pp_no',
  'pp_expiry',
  'visa_date_applied',
  'visa_date_received',
  'visa_expiry',
  'ftw_medical_date',
  'ftw_received_date',
  'ftw_approval_request_date',
  'ftw_count_days',
  'ftw_approved_date',
  'ftw_result',
  'ftw_doctor',
  'ftw_reassess_date',
  'ftw_remarks',
  'gate_pass_issue_date',
  'gate_pass_received_date',
  'gate_pass_expiry',
  'staff_no',
  'rlic_status',
  'pid',
  'pid_issue_date',
  'pid_expiry',
  'pid_projected_date',
  'pid_status',
  'training_date_scheduled',
  'training_date_start',
  'training_date_end',
  'training_status',
  'remarks',
  'personnel_status',
  'dir_indir',
  'assigned_manager_id',
  'assigned_manager_name',
];

/** Plain date columns (YYYY-MM-DD). */
export const DATE_FIELDS = [
  'qid_expiry', 'pp_expiry', 'visa_date_applied', 'visa_date_received', 'visa_expiry',
  'ftw_medical_date', 'ftw_received_date', 'ftw_approval_request_date', 'ftw_approved_date',
  'ftw_reassess_date', 'gate_pass_issue_date', 'gate_pass_received_date', 'gate_pass_expiry',
  'pid_issue_date', 'pid_expiry', 'pid_projected_date',
  'training_date_scheduled', 'training_date_start', 'training_date_end',
];

/** Camp check-in / check-out are stored as date-time values. */
export const DATETIME_FIELDS = ['camp_check_in_at', 'camp_check_out_at'];

/** Employee enum fields edited through dropdowns. */
export const ENUM_VALUES = {
  company_type: ['Main', 'Sub-contractor', 'GSO Supervision'],
  rlic_status: ['VALID RLIC PASS', 'EXPIRED RLIC PASS', 'SOON TO EXPIRE', 'NO RLIC PASS'],
  pid_status: ['VALID PID PASS', 'EXPIRED PID PASS', 'SOON TO EXPIRE', 'NO PID PASS'],
  ftw_result: ['ACCEPTED', 'REJECTED', 'WAITING TR APPROVAL', 'RE-ASSESS'],
  training_status: ['DONE', 'PENDING', 'NOT REQUIRED', 'SCHEDULED', 'ON-GOING', 'TO BE SCHEDULED', 'ABSENT'],
};

export const PERSONNEL_STATUS_VALUES = ['Active on Site', 'Onboarding', 'Inactive'];
export const DEFAULT_STATUS = 'Onboarding';

/** Identifiers that make a personnel record unique. */
export const UNIQUE_IDENTIFIERS = ['qid_no', 'staff_no', 'pid', 'pp_no'];

export const IDENTIFIER_LABELS = {
  qid_no: 'QID No.',
  staff_no: 'Staff No.',
  pid: 'PID No.',
  pp_no: 'Passport No.',
};

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

const pad = (n) => String(n).padStart(2, '0');

const isoFromDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Normalize any supported date value to YYYY-MM-DD. Returns '' for empty. */
export function normalizeDate(value) {
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) return isoFromDate(value);
  const raw = String(value).trim();
  if (!raw) return '';

  // Excel serial number (dates only — callers pass date columns here)
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const serial = Number(raw);
    const ms = Math.round((serial - 25569) * 86400 * 1000);
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return isoFromDate(d);
  }

  // YYYY-MM-DD / YYYY/MM/DD
  let m = raw.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (and 2-digit years)
  m = raw.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
  if (m) {
    let year = Number(m[3]);
    if (year < 100) year += year > 60 ? 1900 : 2000;
    return `${year}-${pad(m[2])}-${pad(m[1])}`;
  }

  // 05-Oct-26 / 5 Oct 2026 / 05/OCT/2026
  m = raw.match(/^(\d{1,2})[\s/\-]([A-Za-z]{3,})[\s/\-,]+(\d{2,4})$/);
  if (m) {
    const mon = MONTHS[m[2].slice(0, 3).toLowerCase()];
    if (mon) {
      let year = Number(m[3]);
      if (year < 100) year += year > 60 ? 1900 : 2000;
      return `${year}-${pad(mon)}-${pad(m[1])}`;
    }
  }

  return raw;
}

/** Normalize a camp check-in / check-out value to a full ISO date-time. */
export function normalizeDateTime(value) {
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${isoFromDate(value)}T${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
  }
  const raw = String(value).trim();
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(raw)) return raw.slice(0, 19);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) return `${raw}:00`;

  // DD/MM/YYYY HH:mm and YYYY-MM-DD HH:mm
  let m = raw.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})[\sT]+(\d{1,2}):(\d{2})/);
  if (m) {
    let year = Number(m[3]);
    if (year < 100) year += year > 60 ? 1900 : 2000;
    return `${year}-${pad(m[2])}-${pad(m[1])}T${pad(m[4])}:${pad(m[5])}:00`;
  }
  m = raw.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})[\sT]+(\d{1,2}):(\d{2})/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}T${pad(m[4])}:${pad(m[5])}:00`;

  const date = normalizeDate(raw);
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return `${date}T00:00:00`;
  return raw;
}

const cleanText = (v) => (v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim());

function normalizeDirIndir(v) {
  const raw = cleanText(v).toUpperCase();
  if (!raw) return '';
  if (raw === 'DIRECT' || raw === 'DIR' || raw === 'D') return 'DIR';
  if (raw === 'INDIRECT' || raw === 'INDIR' || raw === 'I') return 'INDIR';
  return raw;
}

function normalizeStatus(v) {
  const raw = cleanText(v);
  if (!raw) return '';
  const match = PERSONNEL_STATUS_VALUES.find((s) => s.toLowerCase() === raw.toLowerCase());
  if (match) return match;
  if (raw.toLowerCase() === 'demobilized') return 'Inactive';
  if (raw.toLowerCase() === 'active') return 'Active on Site';
  return raw;
}

/** Trim, normalize dates / enums and keep every value as text (leading zeros preserved). */
export function normalizeRow(input) {
  const src = input || {};
  const row = {};
  for (const key of ROW_KEYS) {
    if (DATE_FIELDS.includes(key)) row[key] = normalizeDate(src[key]);
    else if (DATETIME_FIELDS.includes(key)) row[key] = normalizeDateTime(src[key]);
    else row[key] = cleanText(src[key]);
  }
  row.dir_indir = normalizeDirIndir(src.dir_indir);
  row.personnel_status = normalizeStatus(src.personnel_status);
  return row;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

/** Required / format rules shared with the single personnel form. */
export function validateRow(input) {
  const row = normalizeRow(input);
  const errors = [];
  const warnings = [];

  if (!row.name) errors.push({ field: 'name', message: 'Name is required' });
  if (!row.company) errors.push({ field: 'company', message: 'Company is required' });

  if (row.personnel_status && !PERSONNEL_STATUS_VALUES.includes(row.personnel_status)) {
    errors.push({ field: 'personnel_status', message: 'Personnel Status must be Active on Site, Onboarding or Inactive' });
  }
  if (row.dir_indir && !['DIR', 'INDIR'].includes(row.dir_indir)) {
    errors.push({ field: 'dir_indir', message: 'DIR / INDIR must be DIR or INDIR' });
  }

  for (const field of DATE_FIELDS) {
    if (row[field] && !DATE_RE.test(row[field])) {
      errors.push({ field, message: 'Date is not valid (use DD/MM/YYYY)' });
    }
  }
  for (const field of DATETIME_FIELDS) {
    if (row[field] && !DATETIME_RE.test(row[field])) {
      errors.push({ field, message: 'Date and time is not valid (use DD/MM/YYYY HH:mm)' });
    }
  }

  Object.entries(ENUM_VALUES).forEach(([field, values]) => {
    if (row[field] && !values.includes(row[field])) {
      errors.push({ field, message: `Use one of: ${values.join(', ')}` });
    }
  });

  if (row.ftw_count_days && !/^\d+(\.\d+)?$/.test(row.ftw_count_days)) {
    errors.push({ field: 'ftw_count_days', message: 'FTW Count Days must be a number' });
  }

  if (row.qid_no && !/^\d{11}$/.test(row.qid_no)) {
    warnings.push({ field: 'qid_no', message: 'QID is normally 11 digits' });
  }
  if (row.pp_no && row.pp_no.length < 5) {
    warnings.push({ field: 'pp_no', message: 'Passport number looks too short' });
  }
  if (row.contact_details && !/^[+\d][\d\s\-()]{5,}$/.test(row.contact_details)) {
    warnings.push({ field: 'contact_details', message: 'Contact number looks unusual' });
  }

  return { row, errors, warnings };
}

/** The exact Employee payload a valid row produces. */
export function buildEmployeePayload(input) {
  const row = normalizeRow(input);
  const status = PERSONNEL_STATUS_VALUES.includes(row.personnel_status) ? row.personnel_status : DEFAULT_STATUS;

  const payload = {
    name: row.name,
    company: row.company,
    personnel_status: status,
    is_active: status !== 'Inactive',
  };

  for (const key of ROW_KEYS) {
    if (key === 'name' || key === 'company' || key === 'personnel_status') continue;
    const value = row[key];
    if (value === '' || value === undefined || value === null) continue;
    if (key === 'ftw_count_days') {
      const days = Number(value);
      if (Number.isFinite(days)) payload[key] = days;
      continue;
    }
    payload[key] = value;
  }

  return payload;
}

/** Split an array into fixed-size chunks. */
export function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}