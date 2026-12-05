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
  { key: 'name', label: 'Full Name', type: 'text', width: 210, required: true, frozen: true },
  { key: 'staff_no', label: 'Staff No.', type: 'text', width: 120 },
  { key: 'qid_no', label: 'QID No.', type: 'text', width: 140 },
  { key: 'qid_expiry', label: 'QID Expiry', type: 'date', width: 130 },
  { key: 'pp_no', label: 'Passport No.', type: 'text', width: 140 },
  { key: 'pp_expiry', label: 'Passport Expiry', type: 'date', width: 135 },
  { key: 'nationality', label: 'Nationality', type: 'lookup', lookup: 'nationality', width: 140 },
  { key: 'contact_details', label: 'Mobile No.', type: 'text', width: 140 },
  { key: 'company', label: 'Company', type: 'lookup', lookup: 'company', width: 175, required: true },
  { key: 'department', label: 'Department', type: 'lookup', lookup: 'department', width: 140 },
  { key: 'position_application', label: 'Designation', type: 'lookup', lookup: 'position', width: 180 },
  { key: 'assigned_manager_name', label: 'Manager', type: 'lookup', lookup: 'manager', width: 180 },
  { key: 'current_location', label: 'Location', type: 'lookup', lookup: 'location', width: 145 },
  { key: 'dir_indir', label: 'DIR / INDIR', type: 'enum', options: [{ value: 'DIR', label: 'DIR' }, { value: 'INDIR', label: 'INDIR' }], width: 115 },
  { key: 'sponsor', label: 'Sponsorship', type: 'text', width: 145 },
  { key: 'pid', label: 'PID No.', type: 'text', width: 130 },
  { key: 'personnel_status', label: 'Personnel Status', type: 'enum', options: PERSONNEL_STATUSES.map(s => ({ value: s, label: s })), width: 150 },
  { key: 'remarks', label: 'Remarks', type: 'text', width: 220 },
];

export const FIELD_BY_KEY = BULK_FIELDS.reduce((acc, f) => { acc[f.key] = f; return acc; }, {});

export const emptyBulkRow = () => BULK_FIELDS.reduce((acc, f) => { acc[f.key] = ''; return acc; }, { assigned_manager_id: '' });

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
    out[f.key] = f.type === 'date' ? normalizeDateValue(out[f.key]) : clean(out[f.key]);
  });
  out.dir_indir = normalizeDirIndir(out.dir_indir);
  out.personnel_status = normalizePersonnelStatus(out.personnel_status);
  out.assigned_manager_id = clean(out.assigned_manager_id);
  return out;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const has = (list, value) => !value || !list?.length || list.some(o => (o.value ?? o).toString().toUpperCase() === String(value).toUpperCase());

/**
 * Client-side validation — the same rules the backend re-applies before saving.
 * Reference lists only warn, so legacy spellings can still be corrected, never blocked silently.
 */
export function validateBulkRow(input, refs = {}) {
  const row = normalizeBulkRow(input);
  const errors = [];
  const warnings = [];

  if (!row.name) errors.push({ field: 'name', message: 'Full Name is required' });
  if (!row.company) errors.push({ field: 'company', message: 'Company is required' });

  if (row.personnel_status && !PERSONNEL_STATUSES.includes(row.personnel_status)) {
    errors.push({ field: 'personnel_status', message: 'Use Active on Site, Onboarding or Inactive' });
  }
  if (row.dir_indir && !['DIR', 'INDIR'].includes(row.dir_indir)) {
    errors.push({ field: 'dir_indir', message: 'Use DIR or INDIR' });
  }
  ['qid_expiry', 'pp_expiry'].forEach((field) => {
    if (row[field] && !DATE_RE.test(row[field])) {
      errors.push({ field, message: 'Date is not valid (use DD/MM/YYYY)' });
    }
  });

  if (row.qid_no && !/^\d{11}$/.test(row.qid_no)) warnings.push({ field: 'qid_no', message: 'QID is normally 11 digits' });
  if (row.pp_no && row.pp_no.length < 5) warnings.push({ field: 'pp_no', message: 'Passport number looks too short' });
  if (row.contact_details && !/^[+\d][\d\s\-()]{5,}$/.test(row.contact_details)) {
    warnings.push({ field: 'contact_details', message: 'Mobile number looks unusual' });
  }
  if (row.company && !has(refs.companies, row.company)) warnings.push({ field: 'company', message: 'Company is not in the reference list' });
  if (row.department && !has(refs.departments, row.department)) warnings.push({ field: 'department', message: 'Department is not in the reference list' });
  if (row.current_location && !has(refs.locations, row.current_location)) warnings.push({ field: 'current_location', message: 'Location is not in the reference list' });
  if (row.position_application && !has(refs.positions, row.position_application)) warnings.push({ field: 'position_application', message: 'Designation is not in the reference list' });
  if (row.assigned_manager_name && !has(refs.managers, row.assigned_manager_name)) warnings.push({ field: 'assigned_manager_name', message: 'Manager is not in the Master List' });

  return { row, errors, warnings };
}

/** The Employee record a valid row produces — same defaults as Add Personnel. */
export function buildEmployeePayload(input) {
  const row = normalizeBulkRow(input);
  const status = PERSONNEL_STATUSES.includes(row.personnel_status) ? row.personnel_status : 'Onboarding';
  const payload = { name: row.name, company: row.company, personnel_status: status, is_active: status !== 'Inactive' };
  ['staff_no', 'qid_no', 'qid_expiry', 'pp_no', 'pp_expiry', 'nationality', 'contact_details', 'department',
    'position_application', 'assigned_manager_id', 'assigned_manager_name', 'current_location', 'dir_indir',
    'sponsor', 'pid', 'remarks'].forEach((k) => { if (row[k]) payload[k] = row[k]; });
  return payload;
}

/* ─────────────────────────── Import: column detection ─────────────────────────── */

export const COLUMN_ALIASES = {
  name: ['name', 'full name', 'fullname', 'employee name', 'personnel name', 'staff name', 'name of employee', 'employee', 'worker name'],
  staff_no: ['staff no', 'staff number', 'staff id', 'employee no', 'employee number', 'emp no', 'employee id', 'company id no', 'badge no'],
  qid_no: ['qid', 'qid no', 'qid number', 'qatar id', 'qatar id no', 'qatar id number', 'qid no.'],
  qid_expiry: ['qid expiry', 'qid expiry date', 'qid exp', 'qatar id expiry', 'qid valid till'],
  pp_no: ['passport', 'passport no', 'passport number', 'pp no', 'pp no.', 'passport no.'],
  pp_expiry: ['passport expiry', 'passport expiry date', 'pp expiry', 'passport valid till'],
  nationality: ['nationality', 'country', 'national', 'citizenship'],
  contact_details: ['mobile', 'mobile no', 'mobile number', 'mobile no.', 'contact', 'contact no', 'contact number', 'phone', 'phone no', 'contact details'],
  company: ['company', 'subcontractor', 'sub contractor', 'contractor', 'employer', 'company name'],
  department: ['department', 'dept', 'discipline', 'trade'],
  position_application: ['position', 'designation', 'job title', 'position application', 'title', 'trade position'],
  assigned_manager_name: ['manager', 'supervisor', 'reporting manager', 'line manager'],
  current_location: ['location', 'branch', 'site', 'work location', 'current location'],
  dir_indir: ['dir indir', 'dir/indir', 'direct indirect', 'direct/indirect', 'dir', 'category'],
  sponsor: ['sponsor', 'sponsorship', 'sponsored by'],
  pid: ['pid', 'pid no', 'pid number', 'project id', 'project id no', 'project id number'],
  personnel_status: ['status', 'personnel status', 'employment status', 'project status'],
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
    name: 'MOHAMMED ALI KHAN', staff_no: '002451', qid_no: '28912345678',
    qid_expiry: '04/05/2027', pp_no: 'P1234567', pp_expiry: '12/11/2028',
    nationality: 'INDIAN', contact_details: '33123456', company: 'GSO QATAR',
    department: 'MECHANICAL', position_application: 'MECHANICAL FITTER',
    assigned_manager_name: 'SITE SUPERVISOR NAME', current_location: 'COMO CAMP',
    dir_indir: 'INDIR', sponsor: 'GSO QATAR', pid: 'PID-00231',
    personnel_status: 'Onboarding', remarks: 'Joined from manpower list',
  };
  const NOTES = {
    name: 'As written on the QID / passport.',
    staff_no: 'Text column — leading zeros are kept.',
    qid_no: '11 digits. Text column — never let Excel shorten it.',
    qid_expiry: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    pp_no: 'Text column — leading zeros are kept.',
    pp_expiry: 'Date as DD/MM/YYYY or YYYY-MM-DD.',
    contact_details: 'Mobile number, text column.',
    company: 'Must match a value from the Reference Lists sheet.',
    department: 'Must match a value from the Reference Lists sheet.',
    position_application: 'Must match a designation from the Reference Lists sheet.',
    assigned_manager_name: 'Must match a manager in the Master List.',
    current_location: 'Must match a value from the Reference Lists sheet.',
    dir_indir: 'DIR or INDIR.',
    personnel_status: 'Active on Site, Onboarding or Inactive. Blank = Onboarding.',
    remarks: 'Optional free text.',
  };
  BULK_FIELDS.forEach((f) => {
    instructions.addRow({
      field: f.label,
      required: f.required ? 'Yes' : 'No',
      format: f.type === 'date' ? 'Date (DD/MM/YYYY)' : f.type === 'enum' ? f.options.map(o => o.value).join(' / ') : 'Text',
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
    ['Company', refs.companies], ['Department', refs.departments], ['Location', refs.locations],
    ['Nationality', refs.nationalities], ['Designation / Position', refs.positions],
    ['Manager', refs.managers], ['Personnel Status', PERSONNEL_STATUSES], ['DIR / INDIR', ['DIR', 'INDIR']],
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