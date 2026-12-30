// Step 2. Finds the problems in the rows, fixes what is safe to fix, and records every one.
// No rule here knows about a particular company. Each looks for a kind of problem.
import { readDate, readFinancialYear, financialYearOf } from './parse.js';
import { money, longDate, monthYear, fyLabel, list, plural, LAKH, CRORE } from './format.js';

const UNITS = { rupees: 1, thousands: 1e3, lakhs: LAKH, crores: CRORE };
const unitName = (u) => {
  const s = String(u ?? '').trim().toLowerCase();
  return s in UNITS ? s : `${s}s` in UNITS ? `${s}s` : null;
};
const number = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const idNumber = (id) => (/\d+/.test(id) ? Number(id.match(/\d+/)[0]) : null);
const shown = (s) => (String(s).length > 60 ? `${String(s).slice(0, 60)}…` : String(s));

/**
 * status: 'open'  = only the company or the original document can settle it
 *         'fixed' = we changed or chose something, and say what
 *         'note'  = worth knowing, nothing changed
 */
export function clean(parsed) {
  const issues = [];
  const add = (issue) => issues.push({ filings: [], fys: [], ...issue });

  let rows = readBasics(parsed.rows, add);
  rows = removeCopies(rows, add);
  const accounts = pickAccounts(rows, add);
  fixWrongUnits(accounts, add);
  const unusableYears = [...new Set(rows.filter((r) => isAccounts(r) && r.ownFy != null).map((r) => r.ownFy))]
    .filter((fy) => !accounts.some((a) => a.fy === fy));
  findMissingYears(accounts, unusableYears, add);
  findMissingReturns(rows, accounts, add);
  findLateAccounts(rows, accounts, add);
  const unplaced = checkLoans(rows, add);
  reportSkipped(parsed, add);

  const order = { open: 0, fixed: 1, note: 2 };
  issues.sort((a, b) => order[a.status] - order[b.status] || (b.weight ?? 0) - (a.weight ?? 0));
  issues.forEach((issue, i) => { issue.no = i + 1; });
  return { company: parsed.company, note: parsed.note, raw: parsed.rows, rows, accounts, issues, unplaced, unusableYears };
}

function readBasics(raw, add) {
  const rows = raw.map((r) => {
    const { date, style } = readDate(r.filed);
    const fyGiven = r.financial_year != null && r.financial_year !== '';
    const ownFy = readFinancialYear(r.financial_year);
    return { ...r, date, dateStyle: style, badFy: fyGiven && ownFy === null, fy: ownFy ?? (date ? financialYearOf(date) : null), ownFy };
  });

  const odd = rows.filter((r) => r.date && r.dateStyle === 'day-first');
  if (odd.length) {
    add({
      status: 'fixed', kind: 'date-style', weight: 1, filings: ids(odd), fys: fys(odd),
      title: odd.length === 1 ? 'One date is written in a different style' : `${odd.length} dates are written in a different style`,
      found: `Filing ${odd[0].id} is dated “${odd[0].filed}”. Most dates in the file put the year first.`,
      did: `We read it with the day first, the usual way in India: ${longDate(odd[0].date)}.`,
    });
  }
  const undated = rows.filter((r) => !r.date);
  if (undated.length) {
    add({
      status: 'open', kind: 'bad-date', weight: 4, filings: ids(undated), fys: [],
      title: `${plural(undated.length, 'filing has', 'filings have')} no date we can read`,
      found: `For example, ${undated[0].id || 'one filing'} (${shown(undated[0].form)}) is dated “${shown(undated[0].filed ?? 'nothing')}”.`,
      did: 'We kept it in the full list below. It is in the story only if it names a financial year.',
    });
  }
  const badFy = rows.filter((r) => r.badFy);
  if (badFy.length) {
    add({
      status: 'open', kind: 'bad-year', weight: 4, filings: ids(badFy), fys: [],
      title: `${plural(badFy.length, 'filing names', 'filings name')} a year that does not exist`,
      found: `${badFy[0].id || 'One filing'} says its financial year is “${shown(badFy[0].financial_year)}”.`,
      did: 'We did not use its sales or profit, because we cannot tell which year they belong to.',
    });
  }

  const used = [...new Set(rows.filter(isAccounts).map((r) => unitName(r.unit)).filter(Boolean))];
  if (used.length > 1) {
    add({
      status: 'fixed', kind: 'units', weight: 4, filings: ids(rows.filter(isAccounts)), fys: [],
      title: 'The accounts use different units',
      found: `Some years are written in ${list(used)}. Put side by side, the raw numbers cannot be compared.`,
      did: 'We changed every figure to rupees first. Then we show it in lakh or crore, whichever is easier to read.',
    });
  }
  return rows;
}

const isAccounts = (r) => r.form.toLowerCase() === 'accounts';
const isReturn = (r) => r.form.toLowerCase() === 'annual return';
const ids = (rows) => [...new Set(rows.map((r) => r.id).filter(Boolean))];
const fys = (rows) => [...new Set(rows.map((r) => r.fy).filter((y) => y != null))];

function removeCopies(rows, add) {
  const body = (r) => {
    const { id, filed, date, dateStyle, ...rest } = r;
    return JSON.stringify([date?.getTime() ?? filed, Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1))]);
  };
  const seen = new Map();
  const kept = [];
  const copies = [];
  const clashes = [];
  for (const r of rows) {
    const same = r.id ? seen.get(r.id) : null;
    if (same?.some((o) => body(o) === body(r))) { copies.push(r); continue; }
    if (same) clashes.push(r);
    if (r.id) seen.set(r.id, [...(same ?? []), r]);
    kept.push(r);
  }
  if (copies.length) {
    const first = copies[0];
    add({
      status: 'fixed', kind: 'copy', weight: 5, filings: ids(copies), fys: fys(copies),
      title: copies.length === 1 ? 'One filing is in the list twice' : `${copies.length} filings are repeated`,
      found: `${first.id} (${shown(first.form)}${first.ownFy != null ? ` for ${fyLabel(first.ownFy)}` : ''}) appears more than once with the same number, date and figures.`,
      did: 'We counted it once.',
    });
  }
  if (clashes.length) {
    add({
      status: 'open', kind: 'clash', weight: 6, filings: ids(clashes), fys: fys(clashes),
      title: 'Two different filings share one number',
      found: `${list(ids(clashes).slice(0, 3))} is used for filings that do not say the same thing.`,
      did: 'We kept them all, because we cannot tell which one is right.',
    });
  }
  return kept;
}

/** One set of accounts for each year. If a year was filed again, the latest one wins. */
function pickAccounts(rows, add) {
  const byYear = new Map();
  const unusable = [];
  for (const r of rows.filter(isAccounts)) {
    const unit = unitName(r.unit);
    const revenue = number(r.revenue);
    const profit = number(r.profit);
    if (r.badFy) continue;
    if (r.ownFy == null || !unit || revenue == null || profit == null || revenue < 0) { unusable.push(r); continue; }
    const entry = { fy: r.ownFy, id: r.id, date: r.date, unit, stated: { revenue, profit },
      revenue: revenue * UNITS[unit], profit: profit * UNITS[unit], revisedNote: r.note };
    byYear.set(r.ownFy, [...(byYear.get(r.ownFy) ?? []), entry]);
  }
  if (unusable.length) {
    add({
      status: 'open', kind: 'unusable', weight: 7, filings: ids(unusable), fys: fys(unusable),
      title: `${plural(unusable.length, 'set', 'sets')} of accounts could not be used`,
      found: `${unusable[0].id || 'One filing'} is missing a year, a unit, sales or profit, or has a number we cannot read.`,
      did: 'We left it out of the chart and did not guess.',
    });
  }

  const accounts = [];
  for (const versions of byYear.values()) {
    versions.sort((a, b) => (a.date ?? 0) - (b.date ?? 0));
    const used = versions.at(-1);
    const first = versions[0];
    used.asFiled = { revenue: first.revenue, profit: first.profit };
    if (versions.length > 1) {
      used.replaced = first;
      const change = (a, b, what) => (a === b ? `${what} stayed the same` : `${what} went ${b > a ? 'up' : 'down'} from ${money(a)} to ${money(b)}`);
      add({
        status: 'fixed', kind: 'revised', weight: 7, filings: versions.map((v) => v.id), fys: [used.fy],
        title: `The ${fyLabel(used.fy)} accounts were filed ${versions.length === 2 ? 'twice' : `${versions.length} times`}`,
        found: `The first came in ${first.date ? monthYear(first.date) : 'on an unknown date'}${used.date ? ` and a ${used.revisedNote ? 'revised' : 'later'} one in ${monthYear(used.date)}` : ''}. ${change(first.revenue, used.revenue, 'Sales')}, and ${change(first.profit, used.profit, 'profit')}.`,
        did: 'We use the latest one everywhere on this page.',
      });
    }
    accounts.push(used);
  }
  return accounts.sort((a, b) => a.fy - b.fy);
}

/**
 * A year whose sales are 10 times or more away from the years on both sides, and
 * which fits well if the unit was a different one, almost surely has the wrong unit.
 * It needs at least two other years to compare with. With fewer, we do not touch it.
 */
function fixWrongUnits(accounts, add) {
  const original = accounts.map((a) => a.revenue);
  accounts.forEach((a, i) => {
    const near = [i - 2, i - 1, i + 1, i + 2].filter((j) => original[j] > 0);
    const beside = [i - 1, i + 1].filter((j) => original[j] > 0);
    if (near.length < 2 || !beside.length || original[i] <= 0) return;
    const sorted = near.map((j) => original[j]).sort((x, y) => x - y);
    const typical = Math.sqrt(sorted[Math.floor((sorted.length - 1) / 2)] * sorted[Math.ceil((sorted.length - 1) / 2)]);
    const away = (x, y) => Math.max(x / y, y / x);
    if (!beside.every((j) => away(original[i], original[j]) >= 10)) return;

    const [best] = Object.entries(UNITS)
      .filter(([u]) => u !== a.unit)
      .map(([u, size]) => ({ u, size, gap: away(a.stated.revenue * size, typical) }))
      .sort((x, y) => x.gap - y.gap);
    if (best.gap > 3) return;

    a.corrected = { from: a.unit, to: best.u };
    a.revenue = a.stated.revenue * best.size;
    a.profit = a.stated.profit * best.size;
    const neighbours = beside.map((j) => `${money(original[j])} in ${fyLabel(accounts[j].fy)}`);
    add({
      status: 'fixed', kind: 'wrong-unit', weight: 10, filings: [a.id], fys: [a.fy],
      title: `The ${fyLabel(a.fy)} accounts seem to use the wrong unit`,
      found: `The filing says sales were ${a.stated.revenue} ${a.corrected.from}, which is ${money(original[i])}. But sales were ${list(neighbours)}.`,
      did: `We read it as ${a.stated.revenue} ${best.u}, so ${money(a.revenue)}. That fits the years around it. This is our correction, not the company’s, so it is marked wherever it appears.`,
      check: 'Check the original accounts before you rely on this figure.',
    });
  });
}

function findMissingYears(accounts, unusableYears, add) {
  if (accounts.length < 2) return;
  const have = new Set([...accounts.map((a) => a.fy), ...unusableYears]);
  const missing = [];
  for (let y = accounts[0].fy; y < accounts.at(-1).fy; y += 1) if (!have.has(y)) missing.push(y);
  if (!missing.length) return;
  const names = missing.length > 6 ? `${missing.length} years` : list(missing.map(fyLabel));
  add({
    status: 'open', kind: 'gap', weight: 9, filings: [], fys: missing,
    title: `There are no accounts for ${names}`,
    found: `We have accounts for years before and after, but none for ${missing.length === 1 ? 'this one' : 'these'}. We cannot tell if they were never filed or are only missing from this list.`,
    did: 'We left the year blank in the chart. We did not draw a line through it or make up a number.',
    check: 'Ask the company for the accounts, or look for them in the MCA records.',
  });
}

function findMissingReturns(rows, accounts, add) {
  const returns = rows.filter((r) => isReturn(r) && r.ownFy != null).sort((a, b) => a.ownFy - b.ownFy);
  if (!returns.length || accounts.length < 2) return;
  const have = new Set(returns.map((r) => r.ownFy));
  const missing = [];
  for (let y = accounts[0].fy; y <= accounts.at(-1).fy; y += 1) if (!have.has(y)) missing.push(y);
  if (!missing.length) return;
  const counted = returns.filter((r) => number(r.shareholders) != null);
  const step = counted.findIndex((r, i) => i && r.shareholders !== counted[i - 1].shareholders && r.ownFy - counted[i - 1].ownFy > 1);
  const who = step > 0
    ? ` The number of shareholders went from ${counted[step - 1].shareholders} to ${counted[step].shareholders} between ${fyLabel(counted[step - 1].ownFy)} and ${fyLabel(counted[step].ownFy)}, and we cannot see when.` : '';
  add({
    status: 'open', kind: 'returns', weight: 5, filings: ids(returns), fys: [],
    title: `${plural(missing.length, 'annual return is', 'annual returns are')} not in the list`,
    found: `A company files an annual return each year, with details such as its shareholders. ${missing.length > 8 ? `${missing.length} years have none.` : `There is none for ${list(missing.map(fyLabel))}.`}${who}`,
    did: 'We show the number of shareholders only for the years that have a return.',
  });
}

/** Accounts are usually due by 30 October: a yearly meeting by 30 September, then 30 days. */
function findLateAccounts(rows, accounts, add) {
  const firstFy = accounts[0]?.fy;
  const late = accounts
    .map((a) => ({ ...a, date: a.replaced?.date ?? a.date, id: a.replaced?.id ?? a.id }))
    .filter((a) => a.fy !== firstFy && a.date && a.date > Date.UTC(a.fy + 1, 9, 30));
  if (!late.length) return;
  const a = late[0];
  const covid = late.length === 1 && a.fy === 2019 && a.date <= Date.UTC(2021, 0, 30);
  const laterNumber = rows.some((r) => idNumber(r.id) > idNumber(a.id) && r.date && r.date < a.date && r.form !== 'Loan repaid');
  add({
    status: 'note', kind: 'late', weight: 1, filings: ids(late), fys: late.map((x) => x.fy),
    title: late.length === 1 ? `The ${fyLabel(a.fy)} accounts came later than usual` : `${late.length} sets of accounts came later than usual`,
    found: `${late.length === 1 ? 'They were' : `For example, ${fyLabel(a.fy)} was`} filed on ${longDate(a.date)}. The usual last date is about 30 October.${laterNumber && late.length === 1 ? ' That is also after some filings with higher numbers.' : ''}`,
    did: covid
      ? 'We changed nothing. In 2020 the government gave companies three more months to hold their yearly meeting because of Covid, so this may well be on time.'
      : 'We changed nothing. The company may have had more time, so this alone does not prove a missed deadline.',
  });
}

/** A loan cannot be repaid before it exists. We do not guess the real date. */
function checkLoans(rows, add) {
  const unplaced = [];
  const taken = rows.filter((r) => r.form === 'Loan registered');
  for (const r of rows.filter((x) => x.form === 'Loan repaid' && x.date)) {
    const loans = taken.filter((l) => l.lender === r.lender && l.amount_inr === r.amount_inr && l.date);
    if (loans.some((l) => l.date <= r.date)) continue;
    const loan = loans[0];
    if (!loan) {
      add({
        status: 'open', kind: 'loan', weight: 8, filings: [r.id], fys: [r.fy],
        title: 'A loan was repaid, but we cannot see it being taken',
        found: `${r.id} says ${money(number(r.amount_inr))} was repaid to ${shown(r.lender ?? 'a lender')}. No matching loan is in the list.`,
        did: 'We show the repayment on its date and nothing more.',
      });
      continue;
    }
    unplaced.push(r);
    const hint = numberHint(rows, r);
    add({
      status: 'open', kind: 'loan-order', weight: 10, filings: [loan.id, r.id], fys: [loan.fy],
      title: 'A loan looks repaid before it was taken',
      found: `The ${money(loan.amount_inr)} loan from ${shown(loan.lender)} was registered on ${longDate(loan.date)}. Its repayment is dated ${longDate(r.date)}, which is earlier.${hint}`,
      did: 'One of the dates must be wrong, and we do not guess which. We show the loan on its date and keep the repayment outside the timeline.',
      check: 'Ask the lender or the company for proof that the loan is closed.',
    });
  }
  return unplaced;
}

/** Filing numbers mostly rise with time, so the numbers on each side hint at the real date. */
function numberHint(rows, r) {
  const n = idNumber(r.id);
  const others = rows.filter((x) => x !== r && x.date && idNumber(x.id) != null).sort((a, b) => idNumber(a.id) - idNumber(b.id));
  const before = others.filter((x) => idNumber(x.id) < n).at(-1);
  const after = others.find((x) => idNumber(x.id) > n);
  if (n == null || !before || !after || before.date >= after.date || (r.date >= before.date && r.date <= after.date)) return '';
  return ` Its number, ${r.id}, sits between filings from ${monthYear(before.date)} and ${monthYear(after.date)}, so it may really belong there.`;
}

function reportSkipped(parsed, add) {
  if (parsed.skipped) {
    add({
      status: 'open', kind: 'skipped', weight: 3,
      title: `${plural(parsed.skipped, 'entry', 'entries')} could not be read`,
      found: 'They do not say what kind of form they are.',
      did: 'We left them out.',
    });
  }
  if (parsed.cut) {
    add({
      status: 'note', kind: 'cut', weight: 9,
      title: 'This file is longer than we can show',
      found: `It has ${parsed.cut} more filings than our limit.`,
      did: 'We read the first 5,000 and left out the rest.',
    });
  }
}
