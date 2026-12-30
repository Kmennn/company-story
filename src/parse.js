// Step 1. Text in, safe rows out. Nothing after this step has to worry about bad input.
export const MAX_CHARS = 5_000_000;
export const MAX_ROWS = 5000;

const fail = (kind, title, help) => ({ ok: false, kind, title, help });
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Reads a filings file. Returns { ok: true, company, note, rows, skipped } or { ok: false, title, help }. */
export function parseFilings(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return fail('empty', 'This file is empty', 'There is nothing in it to read. Choose another file, or go back to the example company.');
  }
  if (text.length > MAX_CHARS) {
    return fail('big', 'This file is too big', 'We can read files up to about 5 MB. Try a file with one company only.');
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return fail('broken', 'We could not read this file', 'It is not valid JSON. It may be cut off, or it may be another kind of file, such as PDF or Excel.');
  }

  const list = Array.isArray(data) ? data : isObject(data) ? data.filings : null;
  if (!Array.isArray(list)) {
    return fail('shape', 'This file has no list of filings', 'We looked for a list named “filings” and did not find one.');
  }
  const company = isObject(data) && typeof data.company === 'string' && data.company.trim()
    ? data.company.trim() : 'Company name not given';
  if (list.length === 0) {
    return fail('none', 'No filings yet', `The file opened, but its list of filings is empty${company === 'Company name not given' ? '' : ` for ${company.slice(0, 120)}`}.`);
  }

  const rows = [];
  let skipped = 0;
  for (const item of list.slice(0, MAX_ROWS)) {
    if (isObject(item) && typeof item.form === 'string' && item.form.trim()) {
      rows.push({ ...item, id: item.id == null ? '' : String(item.id), form: item.form.trim() });
    } else {
      skipped += 1;
    }
  }
  if (rows.length === 0) {
    return fail('shape', 'We could not understand these filings', 'None of the entries says what kind of form it is.');
  }
  return {
    ok: true,
    company,
    note: isObject(data) && typeof data.note === 'string' ? data.note : '',
    rows,
    skipped,
    cut: Math.max(0, list.length - MAX_ROWS),
  };
}

function makeDate(y, m, d) {
  const date = new Date(Date.UTC(y, m - 1, d));
  const real = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  return real && y >= 1850 && y <= 2100 ? date : null;
}

/** Reads 2019-10-29 and 29/10/2019. Day comes first in the second style, as in India. */
export function readDate(value) {
  const s = String(value ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return { date: makeDate(+m[1], +m[2], +m[3]), style: 'iso' };
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return { date: makeDate(+m[3], +m[2], +m[1]), style: 'day-first' };
  return { date: null, style: 'unknown' };
}

/** "2016-17" -> 2016. Returns null if it is not a real financial year. */
export function readFinancialYear(value) {
  const m = String(value ?? '').trim().match(/^(?:FY\s*)?(\d{4})\s*[-–/]\s*(\d{2}|\d{4})$/i);
  if (!m) return null;
  const start = +m[1];
  if (start < 1850 || start > 2100) return null;
  return +m[2] % 100 === (start + 1) % 100 ? start : null;
}

/** April starts the year, so January 2020 is in 2019-20. */
export const financialYearOf = (date) => date.getUTCFullYear() - (date.getUTCMonth() < 3 ? 1 : 0);
