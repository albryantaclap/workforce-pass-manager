/**
 * Bulk Personnel Registration — field definitions, normalization, validation,
 * Excel/CSV import helpers and the registration template.
 *
 * The grid, the import wizard and the backend function all describe personnel
 * with the SAME Master List field names, so a registered row is created through
 * the ordinary Employee entity — never a separate personnel database.
 */
import ExcelJS from 'exceljs';
import { PERSONNEL_STATUSES } from '@/lib/personnelStatus';

export const REQUIRED_FIELDS = ['name', 'company'];

/**
 * Grid columns. `key` is the Employee field the value is written to.
 * `frozen` columns stay pinned on the left while scrolling.
 */
export const BULK_FIELDS = [
  { key: 'name', label: 'Name', type: 'text', width: 210, required: true, frozen: true },
  { key: 'position_application', label: 'Position (Application)', type: 'lookup', lookup: 'position', width: 190 },
  { key: 'designation_org_chart', label: 'Designation (Org Chart)', type: 'lookup', lookup: 'position', width: 190 },
  { key: 'department', label: 'Department', type: 'lookup', lookup: 'department', width: 150 },
  { key: 'company', label: 'Company', type: 'lookup', lookup: 'company', width: 175, required: true },
  { key: 'company_type', label: 'Company Type', type: 'lookup', lookup: 'company_type', width: 150 },
  { key: 'nationality', label: 'Nationality', type: 'lookup', lookup: 'nationality', width: 145 },
  { key: 'religion', label: 'Religion', type: 'text', width: 120 },
  { key: 'current_location', label: 'Location', type: 'lookup', lookup: 'location', width: 150 },
  { key: 'como_room_type', label: 'Room Type', type: 'lookup', lookup: 'room_type', width: 130 },
  { key: 'camp_check_in_at', label: 'Camp Check-in', type: 'datetime', width: 165 },
  { key: 'camp_check_out_at', label: 'Camp Check-out', type: 'datetime', width: 165 },
  { key: 'contact_details', label: 'Contact', type: 'text', width: 140 },
  { key: 'sponsor', label: 'Sponsor', type: 'text', width: 150 },
  { key: 'qid_no', label: 'QID No', type: 'text', width: 140 },
  { key: 'qid_expiry', label: 'QID Expiry', type: 'date', width: 130 },
  { key: 'pp_no', label: 'Passport No', type: 'text', width: 140 },
  { key: 'pp_expiry', label: 'PP Expiry', type: 'date', width: 130 },
  { key: 'visa_date_applied', label: 'Visa Applied', type: 'date', width: 130 },
  { key: 'visa_date_received', label: 'Visa Received', type: 'date', width: 135 },
  { key: 'visa_expiry', label: 'Visa Expiry', type: 'date', width: 130 },
  { key: 'ftw_medical_date', label: 'Medical Date', type: 'date', width: 135 },
  { key: 'ftw_received_date', label: 'FTW Received', type: 'date', width: 135 },
  { key: 'ftw_approval_request_date', label: 'FTW Approval Req', type: 'date', width: 155 },
  { key: 'ftw_count_days', label: 'FTW Count Days', type: 'number', width: 125 },
  { key: 'ftw_approved_date', label: 'FTW Approved', type: 'date', width: 140 },
  { key: 'ftw_result', label: 'Medical Result', type: 'lookup', lookup: 'ftw_result', width: 165 },
  { key: 'ftw_doctor', label: 'Doctor', type: 'text', width: 150 },
  { key: 'ftw_reassess_date', label: 'Re-Assess Date', type: 'date', width: 140 },
  { key: 'ftw_remarks', label: 'Medical Remarks', type: 'text', width: 200 },
  { key: 'gate_pass_issue_date', label: 'Gate Pass Submitted', type: 'date', width: 155 },
  { key: 'gate_pass_received_date', label: 'Gate Pass Received', type: 'date', width: 155 },
  { key: 'gate_pass_expiry', label: 'Gate Pass Expiry', type: 'date', width: 145 },
  { key: 'staff_no', label: 'Staff No / RLIC', type: 'text', width: 150 },
  { key: 'rlic_status', label: 'RLIC Status', type: 'lookup', lookup: 'rlic_status', width: 165 },
  { key: 'pid', label: 'PID No', type: 'text', width: 130 },
  { key: 'pid_issue_date', label: 'PID Issue', type: 'date', width: 130 },
  { key: 'pid_expiry', label: 'PID Expiry', type: 'date', width: 130 },
  { key: 'pid_projected_date', label: 'PID Projected', type: 'date', width: 140 },
  { key: 'pid_status', label: 'PID Status', type: 'lookup', lookup: 'pid_status', width: 160 },
  { key: 'training_date_scheduled', label: 'Training Date Scheduled', type: 'date', width: 175 },
  { key: 'training_date_start', label: 'Training Date Started', type: 'date', width: 170 },
  { key: 'training_date_end', label: 'Training Date End', type: 'date', width: 160 },
  { key: 'training_status', label: 'Training Status', type: 'lookup', lookup: 'training_status', width: 155 },
  { key: 'remarks', label: 'Remarks', type: 'text', width: 220 },
];

export const FIELD_BY_KEY = BULK_FIELDS.reduce((acc, f) => { acc[f.key] = f; return acc; }, {});

/** Plain date columns (YYYY-MM-DD). */
export const DATE_FIELDS = BULK_FIELDS.filter(f => f.type === 'date').map(f => f.key);

/** Camp check-in / check-out are stored as date-time values. */
export const DATETIME_FIELDS = BULK_FIELDS.filter(f => f.type === 'datetime').map(f => f.key);

/** Employee enum fields — a value outside the list cannot be saved. */
export const ENUM_VALUES = {
  company_type: ['Main', 'Sub-contractor', 'GSO Supervision'],
  rlic_status: ['VALID RLIC PASS', 'EXPIRED RLIC PASS', 'SOON TO EXPIRE', 'NO RLIC PASS'],
  pid_status: ['VALID PID PASS', 'EXPIRED PID PASS', 'SOON TO EXPIRE', 'NO PID PASS'],
  ftw_result: ['ACCEPTED', 'REJECTED', 'WAITING TR APPROVAL', 'RE-ASSESS'],
  training_status: ['DONE', 'PENDING', 'NOT REQUIRED', 'SCHEDULED', 'ON-GOING', 'TO BE SCHEDULED', 'ABSENT'],
};

export const emptyBulkRow = () => BULK_FIELDS.reduce((acc, f) => { acc[f.key] = ''; return acc; }, {});

/** Identifiers that make a personnel record unique, with the label shown to users. */
export const IDENTIFIER_LABELS = {
  qid_no: 'QID No.',
  staff_no: 'Staff No.',
  pid: 'PID No.',
  pp_no: 'Passport No.',
};

/** Fields that must never be treated as numbers (leading zeros matter). */
export const TEXT_IDENTIFIERS = ['staff_no', 'qid_no', 'pp_no', 'pid', 'contact_details'];

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');
const isoFromDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Accepts Date objects, YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, 05-Oct-26, Excel serials. */
export function normalizeDateValue(value) {
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) return isoFromDate(value);
  const raw = String(value).trim();
  if (!raw) return '';
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const d = new Date(Math.round((Number(raw) - 25569) * 86400 * 1000));
    if (!Number.isNaN(d.getTime())) return isoFromDate(d);
  }
  let m = raw.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = raw.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
  if (m) {
    let year = Number(m[3]);
    if (year < 100) year += year > 60 ? 1900 : 2000;
    return `${year}-${pad(m[2])}-${pad(m[1])}`;
  }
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
export function normalizeDateTimeValue(value) {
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

  const date = normalizeDateValue(raw);
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return `${date}T00:00:00`;
  return raw;
}

const clean = (v) => (v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim());

export function normalizeDirIndir(value) {
  const raw = clean(value).toUpperCase();
  if (!raw) return '';
  if (raw === 'DIR' || raw === 'DIRECT' || raw === 'D') return 'DIR';
  if (raw === 'INDIR' || raw === 'INDIRECT' || raw === 'I') return 'INDIR';
  return raw;
}

export function normalizePersonnelStatus(value) {
  const raw = clean(value);
  if (!raw) return '';
  const match = PERSONNEL_STATUSES.find(s => s.toLowerCase() === raw.toLowerCase());
  if (match) return match;
  if (raw.toLowerCase() === 'demobilized') return 'Inactive';
  if (raw.toLowerCase() === 'active') return 'Active on Site';
  return raw;
}

export function normalizeBulkRow(row) {
  const out = { ...emptyBulkRow(), ...row };
  BULK_FIELDS.forEach((f) => {
    if (f.type === 'date') out[f.key] = normalizeDateValue(out[f.key]);
    else if (f.type === 'datetime') out[f.key] = normalizeDateTimeValue(out[f.key]);
    else out[f.key] = clean(out[f.key]);
  });
  out.dir_indir = normalizeDirIndir(out.dir_indir);
  out.personnel_status = normalizePersonnelStatus(out.personnel_status);
  out.assigned_manager_id = clean(out.assigned_manager_id);
  return out;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
const has = (list, value) => !value || !list?.length || list.some(o => (o.value ?? o).toString().toUpperCase() === String(value).toUpperCase());

/**
 * Client-side validation — the same rules the backend re-applies before saving.
 * Reference lists only warn, so legacy spellings can still be corrected, never blocked silently.
 */
export function validateBulkRow(input, refs = {}) {
  const row = normalizeBulkRow(input);
  const errors = [];
  const warnings = [];

  if (!row.name) errors.push({ field: 'name', message: 'Name is required' });
  if (!row.company) errors.push({ field: 'company', message: 'Company is required' });

  if (row.personnel_status && !PERSONNEL_STATUSES.includes(row.personnel_status)) {
    errors.push({ field: 'personnel_status', message: 'Use Active on Site, Onboarding or Inactive' });
  }
  if (row.dir_indir && !['DIR', 'INDIR'].includes(row.dir_indir)) {
    errors.push({ field: 'dir_indir', message: 'Use DIR or INDIR' });
  }

  DATE_FIELDS.forEach((field) => {
    if (row[field] && !DATE_RE.test(row[field])) {
      errors.push({ field, message: 'Date is not valid (use DD/MM/YYYY)' });
    }
  });
  DATETIME_FIELDS.forEach((field) => {
    if (row[field] && !DATETIME_RE.test(row[field])) {
      errors.push({ field, message: 'Date and time is not valid (use DD/MM/YYYY HH:mm)' });
    }
  });

  Object.entries(ENUM_VALUES).forEach(([field, values]) => {
    if (row[field] && !values.includes(row[field])) {
      errors.push({ field, message: `Use one of: ${values.join(', ')}` });
    }
  });

  if (row.ftw_count_days && !/^\d+(\.\d+)?$/.test(row.ftw_count_days)) {
    errors.push({ field: 'ftw_count_days', message: 'FTW Count Days must be a number' });
  }

  if (row.qid_no && !/^\d{11}$/.test(row.qid_no)) warnings.push({ field: 'qid_no', message: 'QID is normally 11 digits' });
  if (row.pp_no && row.pp_no.length < 5) warnings.push({ field: 'pp_no', message: 'Passport number looks too short' });
  if (row.contact_details && !/^[+\d][\d\s\-()]{5,}$/.test(row.contact_details)) {
    warnings.push({ field: 'contact_details', message: 'Contact number looks unusual' });
  }
  if (row.company && !has(refs.companies, row.company)) warnings.push({ field: 'company', message: 'Company is not in the reference list' });
  if (row.department && !has(refs.departments, row.department)) warnings.push({ field: 'department', message: 'Department is not in the reference list' });
  if (row.current_location && !has(refs.locations, row.current_location)) warnings.push({ field: 'current_location', message: 'Location is not in the reference list' });
  if (row.position_application && !has(refs.positions, row.position_application)) warnings.push({ field: 'position_application', message: 'Position is not in the reference list' });
  if (row.designation_org_chart && !has(refs.positions, row.designation_org_chart)) warnings.push({ field: 'designation_org_chart', message: 'Designation is not in the reference list' });

  return { row, errors, warnings };
}

/** The Employee record a valid row produces — same defaults as Add Personnel. */
export function buildEmployeePayload(input) {
  const row = normalizeBulkRow(input);
  const status = PERSONNEL_STATUSES.includes(row.personnel_status) ? row.personnel_status : 'Onboarding';
  const payload = { name: row.name, company: row.company, personnel_status: status, is_active: status !== 'Inactive' };
  BULK_FIELDS.forEach((f) => {
    if (f.key === 'name' || f.key === 'company') return;
    const value = row[f.key];
    if (value === '' || value === undefined || value === null) return;
    if (f.key === 'ftw_count_days') {
      const days = Number(value);
      if (Number.isFinite(days)) payload[f.key] = days;
      return;
    }
    payload[f.key] = value;
  });
  return payload;
}

/* ─────────────────────────── Import: column detection ─────────────────────────── */

export const COLUMN_ALIASES = {
  name: ['name', 'full name', 'fullname', 'employee name', 'personnel name', 'staff name', 'name of employee', 'employee', 'worker name'],
  position_application: ['position', 'position application', 'job title', 'position applied', 'designation', 'title', 'trade position'],
  designation_org_chart: ['designation org chart', 'org chart designation', 'org designation', 'organization designation', 'designation org'],
  department: ['department', 'dept', 'discipline', 'trade'],
  company: ['company', 'subcontractor', 'sub contractor', 'contractor', 'employer', 'company name'],
  company_type: ['company type', 'contractor type', 'company category'],
  nationality: ['nationality', 'country', 'national', 'citizenship'],
  religion: ['religion', 'faith'],
  current_location: ['location', 'branch', 'site', 'work location', 'current location'],
  como_room_type: ['room type', 'room', 'camp room', 'accommodation type', 'como room type'],
  camp_check_in_at: ['camp check in', 'camp check-in', 'camp in', 'camp checkin'],
  camp_check_out_at: ['camp check out', 'camp check-out', 'camp out', 'camp checkout'],
  contact_details: ['contact', 'contact no', 'contact number', 'contact details', 'mobile', 'mobile no', 'mobile number', 'mobile no.', 'phone', 'phone no'],
  sponsor: ['sponsor', 'sponsorship', 'sponsored by'],
  qid_no: ['qid', 'qid no', 'qid number', 'qatar id', 'qatar id no', 'qatar id number', 'qid no.'],
  qid_expiry: ['qid expiry', 'qid expiry date', 'qid exp', 'qatar id expiry', 'qid valid till'],
  pp_no: ['passport', 'passport no', 'passport number', 'pp no', 'pp no.', 'passport no.'],
  pp_expiry: ['passport expiry', 'passport expiry date', 'pp expiry', 'pp expiry date', 'passport valid till'],
  visa_date_applied: ['visa applied', 'visa application date', 'visa date applied', 'visa apply date'],
  visa_date_received: ['visa received', 'visa received date', 'visa date received'],
  visa_expiry: ['visa expiry', 'visa expiry date', 'visa valid till'],
  ftw_medical_date: ['medical date', 'ftw medical date', 'medical test date'],
  ftw_received_date: ['ftw received', 'ftw received date', 'medical received', 'ftw result received'],
  ftw_approval_request_date: ['ftw approval req', 'ftw approval request', 'ftw approval request date', 'tr ftw approval request'],
  ftw_count_days: ['ftw count days', 'ftw days', 'medical count days', 'count days'],
  ftw_approved_date: ['ftw approved', 'ftw approved date', 'ftw approval date', 'tr ftw date approved'],
  ftw_result: ['medical result', 'ftw result', 'medical status', 'ftw status'],
  ftw_doctor: ['doctor', 'doctor name', 'medical doctor'],
  ftw_reassess_date: ['re assess date', 'reassess date', 're assessment date', 're-assess date'],
  ftw_remarks: ['medical remarks', 'medical remark', 'medical notes'],
  gate_pass_issue_date: ['gate pass submitted', 'gate pass issue', 'gate pass issue date', 'gate pass applied'],
  gate_pass_received_date: ['gate pass received', 'gate pass received date', 'gate pass collection'],
  gate_pass_expiry: ['gate pass expiry', 'gate pass expiry date', 'gate pass valid till'],
  staff_no: ['staff no', 'staff number', 'staff no rlic', 'rlic', 'rlic no', 'rlic number', 'staff id', 'employee no', 'employee number', 'emp no', 'employee id', 'company id no', 'badge no'],
  rlic_status: ['rlic status', 'rlic pass status'],
  pid: ['pid', 'pid no', 'pid number', 'project id', 'project id no', 'project id number'],
  pid_issue_date: ['pid issue', 'pid issue date', 'pid issued'],
  pid_expiry: ['pid expiry', 'pid expiry date', 'pid valid till'],
  pid_projected_date: ['pid projected', 'pid projected date', 'projected pid date', 'pid projection'],
  pid_status: ['pid status', 'project id status'],
  training_date_scheduled: ['training date scheduled', 'training scheduled', 'training schedule date'],
  training_date_start: ['training date start', 'training start', 'training started', 'training date started'],
  training_date_end: ['training date end', 'training end', 'training ended', 'training date ended'],
  training_status: ['training status'],
  remarks: ['remarks', 'remark', 'notes', 'note', 'comment', 'comments'],
};

const normalizeHeader = (h) => String(h || '').toLowerCase().replace(/[_*]/g, ' ').replace(/[^a-z0-9/ ]/g, '').replace(/\s+/g, ' ').trim();

/**
 * Map spreadsheet headers to field keys. A header that matches more than one
 * field is left unmapped on purpose, so nothing is guessed silently.
 */
export function detectColumnMapping(headers) {
  const mapping = {};
  headers.forEach((header) => {
    const normalized = normalizeHeader(header);
    if (!normalized) return;
    const matches = [];
    Object.entries(COLUMN_ALIASES).forEach(([field, aliases]) => {
      if (aliases.some(a => normalizeHeader(a) === normalized)) matches.push(field);
    });
    if (matches.length === 1) mapping[header] = matches[0];
  });
  return mapping;
}

/* ─────────────────────────── Import: reading files ─────────────────────────── */

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { value += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else value += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',' || ch === ';' || ch === '\t') { row.push(value); value = ''; }
    else if (ch === '\n') { row.push(value); rows.push(row); row = []; value = ''; }
    else if (ch === '\r') { /* skip */ }
    else value += ch;
  }
  if (value !== '' || row.length) { row.push(value); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim() !== ''));
}

const cellText = (cell) => {
  const value = cell?.value;
  if (value instanceof Date) return normalizeDateValue(value);
  if (value && typeof value === 'object') {
    if (value.text !== undefined) return String(value.text).trim();
    if (value.result !== undefined) return String(value.result).trim();
    if (value.richText) return value.richText.map(t => t.text).join('').trim();
    if (value.hyperlink) return String(value.hyperlink).trim();
    return '';
  }
  return String(cell?.text ?? value ?? '').trim();
};

/** Read an .xlsx or .csv file into { headers, records } using the first worksheet. */
export async function parseSpreadsheetFile(file) {
  const isCsv = /\.csv$/i.test(file.name);
  let headers = [];
  let records = [];

  if (isCsv) {
    const text = await file.text();
    const matrix = parseCsv(text);
    if (!matrix.length) return { headers: [], records: [] };
    headers = matrix[0].map(h => String(h).trim());
    records = matrix.slice(1).map((cells) => {
      const record = {};
      headers.forEach((h, i) => { record[h] = String(cells[i] ?? '').trim(); });
      return record;
    });
  } else {
    const buffer = await file.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) return { headers: [], records: [] };

    sheet.getRow(1).eachCell({ includeEmpty: false }, (cell, col) => {
      headers[col - 1] = cellText(cell);
    });
    headers = headers.map(h => h || '');

    for (let r = 2; r <= sheet.rowCount; r += 1) {
      const row = sheet.getRow(r);
      const record = {};
      let filled = false;
      headers.forEach((h, i) => {
        if (!h) return;
        const value = cellText(row.getCell(i + 1));
        record[h] = value;
        if (value) filled = true;
      });
      if (filled) records.push(record);
    }
  }

  return { headers: headers.filter(Boolean), records };
}

/* ─────────────────────────── Template + result report ─────────────────────────── */

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
const REQUIRED_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB91C1C' } };
const THIN = { style: 'thin', color: { argb: 'FFCBD5E1' } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

const saveWorkbook = async (workbook, filename) => {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

/** Registration template: Personnel Data + Field Instructions + Reference Lists. */
export async function downloadRegistrationTemplate(refs = {}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Workforce Pass Manager';

  const data = workbook.addWorksheet('Personnel Data');
  data.columns = BULK_FIELDS.map(f => ({
    header: f.required ? `${f.label} *` : f.label,
    key: f.key,
    width: Math.max(14, Math.round(f.width / 8)),
    style: TEXT_IDENTIFIERS.includes(f.key) || f.type === 'date'
      ? { numFmt: '@' }
      : undefined,
  }));
  data.getRow(1).eachCell((cell, col) => {
    const field = BULK_FIELDS[col - 1];
    cell.fill = field?.required ? REQUIRED_FILL : HEADER_FILL;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = BORDER;
  });
  data.getRow(1).height = 30;
  data.views = [{ state: 'frozen', xSplit: 1, ySplit: 1 }];

  const instructions = workbook.addWorksheet('Field Instructions');
  instructions.columns = [
    { header: 'Field', key: 'field', width: 24 },
    { header: 'Required', key: 'required', width: 12 },
    { header: 'Format', key: 'format', width: 26 },
    { header: 'Example', key: 'example', width: 30 },
    { header: 'Notes', key: 'notes', width: 60 },
  ];
  const EXAMPLES = {
    name: 'MOHAMMED ALI KHAN',
    position_application: 'MECHANICAL FITTER',
    designation_org_chart: 'MECHANICAL FITTER',
    department: 'MECHANICAL',
    company: 'GSO QATAR',
    company_type: 'Sub-contractor',
    nationality: 'INDIAN',
    religion: 'ISLAM',
    current_location: 'COMO CAMP',
    como_room_type: 'SINGLE',
    camp_check_in_at: '05/12/2026 08:00',
    camp_check_out_at: '05/12/2026 18:00',
    contact_details: '33123456',
    sponsor: 'GSO QATAR',
    qid_no: '28912345678',
    qid_expiry: '04/05/2027',
    pp_no: 'P1234567',
    pp_expiry: '12/11/2028',
    visa_date_applied: '01/01/2026',
    visa_date_received: '15/01/2026',
    visa_expiry: '14/01/2027',
    ftw_medical_date: '20/01/2026',
    ftw_received_date: '25/01/2026',
    ftw_approval_request_date: '26/01/2026',
    ftw_count_days: '2',
    ftw_approved_date: '28/01/2026',
    ftw_result: 'ACCEPTED',
    ftw_doctor: 'DR. AHMED',
    ftw_reassess_date: '10/02/2026',
    ftw_remarks: 'Fit to work',
    gate_pass_issue_date: '01/02/2026',
    gate_pass_received_date: '03/02/2026',
    gate_pass_expiry: '31/12/2026',
    staff_no: '002451',
    rlic_status: 'VALID RLIC PASS',
    pid: 'PID-00231',
    pid_issue_date: '05/02/2026',
    pid_expiry: '31/12/2026',
    pid_projected_date: '01/06/2026',
    pid_status: 'VALID PID PASS',
    training_date_scheduled: '10/02/2026',
    training_date_start: '10/02/2026',
    training_date_end: '12/02/2026',
    training_status: 'DONE',
    remarks: 'Joined from manpower list',
  };
  const NOTES = {
    name: 'As written on the QID / passport. Required.',
    position_application: 'Must match a position from the Reference Lists sheet.',
    designation_org_chart: 'Designation used on the organizational chart.',
    department: 'Must match a value from the Reference Lists sheet.',
    company: 'Must match a value from the Reference Lists sheet. Required.',
    company_type: 'Main, Sub-contractor or GSO Supervision.',
    nationality: 'Must match a value from the Reference Lists sheet.',
    religion: 'Optional free text.',
    current_location: 'Must match a value from the Reference Lists sheet.',
    como_room_type: 'Only used when the location is COMO CAMP.',
    camp_check_in_at: 'Date and time as DD/MM/YYYY HH:mm.',
    camp_check_out_at: 'Date and time as DD/MM/YYYY HH:mm.',
    contact_details: 'Contact number, text column.',
    sponsor: 'Sponsoring company or party.',
    qid_no: '11 digits. Text column — never let Excel shorten it.',
    qid_expiry: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    pp_no: 'Text column — leading zeros are kept.',
    pp_expiry: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    visa_date_applied: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    visa_date_received: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    visa_expiry: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    ftw_medical_date: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    ftw_received_date: 'Date the FTW result was received from Al-Safa.',
    ftw_approval_request_date: 'Date the TR FTW approval was requested.',
    ftw_count_days: 'Whole number of days.',
    ftw_approved_date: 'Date the TR FTW was approved.',
    ftw_result: 'ACCEPTED, REJECTED, WAITING TR APPROVAL or RE-ASSESS.',
    ftw_doctor: 'Doctor name.',
    ftw_reassess_date: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    ftw_remarks: 'Optional medical remarks.',
    gate_pass_issue_date: 'Date the gate pass was submitted.',
    gate_pass_received_date: 'Date the gate pass was received.',
    gate_pass_expiry: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    staff_no: 'Staff / RLIC number. Text column — leading zeros are kept.',
    rlic_status: 'VALID RLIC PASS, EXPIRED RLIC PASS, SOON TO EXPIRE or NO RLIC PASS.',
    pid: 'Project ID number. Text column.',
    pid_issue_date: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    pid_expiry: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    pid_projected_date: 'Projected PID date.',
    pid_status: 'VALID PID PASS, EXPIRED PID PASS, SOON TO EXPIRE or NO PID PASS.',
    training_date_scheduled: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    training_date_start: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    training_date_end: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    training_status: 'DONE, PENDING, NOT REQUIRED, SCHEDULED, ON-GOING, TO BE SCHEDULED or ABSENT.',
    remarks: 'Optional free text.',
  };
  BULK_FIELDS.forEach((f) => {
    instructions.addRow({
      field: f.label,
      required: f.required ? 'Yes' : 'No',
      format: f.type === 'date' ? 'Date (DD/MM/YYYY)'
        : f.type === 'datetime' ? 'Date & time (DD/MM/YYYY HH:mm)'
          : f.type === 'number' ? 'Number'
            : f.type === 'lookup' ? 'Pick from the Reference Lists sheet'
              : 'Text',
      example: EXAMPLES[f.key] || '',
      notes: NOTES[f.key] || '',
    });
  });
  instructions.getRow(1).eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  instructions.getRow(1).height = 24;
  instructions.eachRow((row, index) => {
    if (index === 1) return;
    row.eachCell((cell) => {
      cell.alignment = { vertical: 'top', wrapText: true };
      cell.font = { size: 10 };
    });
  });
  instructions.views = [{ state: 'frozen', ySplit: 1 }];

  const lists = workbook.addWorksheet('Reference Lists');
  const columns = [
    ['Company', refs.companies], ['Company Type', refs.companyTypes], ['Department', refs.departments],
    ['Location', refs.locations], ['Room Type', refs.roomTypes], ['Nationality', refs.nationalities],
    ['Position / Designation', refs.positions], ['RLIC Status', refs.rlicStatuses],
    ['PID Status', refs.pidStatuses], ['Medical Result', refs.medicalResults],
    ['Training Status', refs.trainingStatuses],
  ];
  columns.forEach(([title, values], index) => {
    const col = lists.getColumn(index + 1);
    col.width = 26;
    const header = lists.getCell(1, index + 1);
    header.value = title;
    header.fill = HEADER_FILL;
    header.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    header.alignment = { vertical: 'middle', horizontal: 'center' };
    (values || []).forEach((value, i) => {
      const cell = lists.getCell(i + 2, index + 1);
      cell.value = value?.label ?? value;
      cell.numFmt = '@';
      cell.font = { size: 10 };
    });
  });
  lists.views = [{ state: 'frozen', ySplit: 1 }];

  await saveWorkbook(workbook, 'Personnel_Registration_Template.xlsx');
}

/** Download the outcome of a batch: every row, its status and its errors. */
export async function downloadBatchResultReport(batch, rows) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Registration Result');
  sheet.columns = [
    { header: 'Row', key: 'row', width: 7 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Full Name', key: 'name', width: 28 },
    { header: 'QID No.', key: 'qid_no', width: 16 },
    { header: 'Staff No.', key: 'staff_no', width: 14 },
    { header: 'PID No.', key: 'pid', width: 14 },
    { header: 'Company', key: 'company', width: 20 },
    { header: 'Errors / Notes', key: 'message', width: 60 },
    { header: 'Personnel ID', key: 'personnel_id', width: 26 },
  ];
  rows.forEach((row, index) => {
    sheet.addRow({
      row: index + 1,
      status: row.status || 'Pending',
      name: row.name || '',
      qid_no: row.qid_no || '',
      staff_no: row.staff_no || '',
      pid: row.pid || '',
      company: row.company || '',
      message: [
        ...(row.errors || []).map(e => e.message),
        row.duplicate_name ? `Duplicate of ${row.duplicate_name}` : '',
        row.message || '',
      ].filter(Boolean).join(' | '),
      personnel_id: row.registered_personnel_id || '',
    });
  });
  sheet.getRow(1).eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  sheet.getRow(1).height = 26;
  ['qid_no', 'staff_no', 'pid'].forEach((key) => { sheet.getColumn(key).numFmt = '@'; });
  sheet.views = [{ state: 'frozen', ySplit: 1 }];

  const summary = workbook.addWorksheet('Batch Summary');
  summary.columns = [{ header: 'Field', key: 'field', width: 28 }, { header: 'Value', key: 'value', width: 42 }];
  [
    ['Batch Reference', batch.batch_ref],
    ['Batch Name', batch.batch_name],
    ['Status', batch.status],
    ['Method', batch.method],
    ['Registered By', batch.registered_by_name || batch.registered_by],
    ['Registered At', batch.completed_at],
    ['Total Submitted', batch.total_records],
    ['Successfully Registered', batch.registered_count],
    ['Duplicates', batch.duplicate_count],
    ['Invalid', batch.invalid_count],
    ['Failed', batch.failed_count],
  ].forEach(([field, value]) => summary.addRow({ field, value: value ?? '' }));
  summary.getRow(1).eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  });

  await saveWorkbook(workbook, `${batch.batch_ref || 'Bulk_Registration'}_Result.xlsx`);
}

export const chunkArray = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};