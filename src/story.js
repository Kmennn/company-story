// Step 3. Clean rows in, plain sentences out. No HTML here, so it can be tested on its own.
import { money, profitWords, fyLabel, list, plural, longDate } from './format.js';

const pct = (from, to) => Math.round(Math.abs(to / from - 1) * 100);
const cut = (s, n = 160) => (String(s ?? '').length > n ? `${String(s).slice(0, n)}…` : String(s ?? ''));

export function tellStory(data) {
  const { accounts, rows, unplaced } = data;
  return {
    headline: headline(accounts, rows),
    intro: intro(accounts),
    figures: figures(accounts),
    chapters: chapters(data),
    unplaced: unplaced.map((r) => ({ ...describe(r), id: r.id })),
    lastFiled: rows.map((r) => r.date).filter(Boolean).sort((a, b) => b - a)[0] ?? null,
  };
}

function headline(accounts, rows) {
  if (!accounts.length) return `${plural(rows.length, 'filing')}, but no accounts we can read`;
  const first = accounts[0];
  const last = accounts.at(-1);
  if (first === last) return `Sales of ${money(last.revenue)} in ${fyLabel(last.fy)}`;
  const years = last.fy - first.fy;
  const way = last.revenue >= first.revenue ? 'grew' : 'fell';
  return `Sales ${way} from ${money(first.revenue)} to ${money(last.revenue)} in ${plural(years, 'year')}`;
}

function intro(accounts) {
  if (!accounts.length) return 'Without accounts we cannot show sales or profit. The other events are below.';
  const losses = accounts.filter((a) => a.profit < 0);
  const last = accounts.at(-1);
  const lossText = losses.length === 0 ? 'It made no loss in any year we have accounts for.'
    : losses.length > 4 ? `It made a loss in ${losses.length} of the ${accounts.length} years we have accounts for.`
      : `It made a loss in ${list(losses.map((a) => fyLabel(a.fy)))}.`;
  const lastLoss = losses.at(-1);
  const since = accounts.find((a) => lastLoss && a.fy > lastLoss.fy);
  if (last.profit < 0) return `${lossText} The latest year is one of them.`;
  if (since && since !== last) return `${lossText} Since ${fyLabel(since.fy)} it has made a profit every year.`;
  return lossText;
}

function figures(accounts) {
  const last = accounts.at(-1);
  if (!last) return null;
  const prev = accounts.at(-2);
  const nextTo = prev && prev.fy === last.fy - 1;
  const change = prev && prev.revenue > 0
    ? `${last.revenue >= prev.revenue ? 'Up' : 'Down'} ${pct(prev.revenue, last.revenue)}% from ${fyLabel(prev.fy)}${nextTo ? '' : ', the last year we have'}`
    : '';
  return {
    fy: fyLabel(last.fy),
    revenue: money(last.revenue), change, changeUsesCorrection: Boolean(prev?.corrected),
    corrected: Boolean(last.corrected),
    isLoss: last.profit < 0, profit: money(Math.abs(last.profit)), margin: margin(last),
  };
}

function margin(a) {
  if (!(a.revenue > 0) || a.profit === 0) return '';
  const per = Math.abs((a.profit / a.revenue) * 100).toLocaleString('en-IN', { maximumFractionDigits: 1 });
  return a.profit > 0 ? `₹${per} kept from every ₹100 of sales` : `₹${per} lost on every ₹100 of sales`;
}

/** One chapter for each year. Several empty years in a row become one chapter. */
function chapters({ accounts, rows, issues, unplaced, unusableYears }) {
  const byYear = new Map(accounts.map((a) => [a.fy, a]));
  const events = rows.filter((r) => r.form.toLowerCase() !== 'accounts' && r.fy != null && !r.badFy && !unplaced.includes(r));
  const years = [...byYear.keys(), ...unusableYears, ...events.map((e) => e.fy)];
  if (!years.length) return [];
  const out = [];
  const last = years.reduce((a, b) => Math.max(a, b));
  let quiet = null;
  for (let fy = years.reduce((a, b) => Math.min(a, b)); fy <= last; fy += 1) {
    const account = byYear.get(fy);
    const mine = events.filter((e) => e.fy === fy).sort((a, b) => (a.date ?? 0) - (b.date ?? 0));
    const unusable = unusableYears.includes(fy);
    if (!account && !mine.length && !unusable) {
      if (quiet) { quiet.to = fy; quiet.label = `${quiet.fy}–${fy + 1}`; continue; }
      quiet = { fy, label: fyLabel(fy), title: 'Nothing on file', text: 'No accounts and no other filings.', events: [], issues: linked(issues, fy) };
      out.push(quiet);
      continue;
    }
    quiet = null;
    const prev = accounts.filter((a) => a.fy < fy).at(-1);
    out.push({
      fy, label: fyLabel(fy),
      tone: !account ? 'gap' : account.profit < 0 ? 'loss' : 'profit',
      title: account ? title(account, prev, accounts) : unusable ? 'Accounts we could not use' : 'No accounts on file',
      text: account ? summary(account, prev) : `We do not know the sales or profit for this year.${!mine.length ? '' : mine.length === 1 ? ' One other thing was filed.' : ' Other things were filed.'}`,
      corrected: Boolean(account?.corrected),
      events: mine.map((e) => ({ ...describe(e), id: e.id })),
      issues: linked(issues, fy),
    });
  }
  return out;
}

const linked = (issues, fy) => issues.filter((i) => i.fys.includes(fy)).map((i) => ({ no: i.no, title: i.title }));

function title(a, prev, accounts) {
  if (!prev) return a.profit === 0 ? 'The first accounts' : `The first accounts show a ${a.profit < 0 ? 'loss' : 'profit'}`;
  const grew = growth(a, prev);
  const firstProfit = a.profit > 0 && accounts.every((x) => x.fy >= a.fy || x.profit <= 0);
  if (firstProfit) return `${grew}, and the first profit`;
  if (prev.profit > 0 && a.profit < 0) return `${grew}, and profit turned into a loss`;
  if (prev.profit < 0 && a.profit > 0) return `${grew}, and back in profit`;
  return grew;
}

function growth(a, prev) {
  if (!(prev.revenue > 0)) return 'Sales came in';
  if (a.revenue === 0) return 'Sales fell to zero';
  const times = a.revenue / prev.revenue;
  const versus = a.fy - prev.fy > 1 ? ` since ${fyLabel(prev.fy)}` : '';
  if (times >= 3) return `Sales grew to about ${Math.round(times)} times the size${versus}`;
  if (times >= 2) return `Sales more than doubled${versus}`;
  const p = pct(prev.revenue, a.revenue);
  if (p === 0) return `Sales stayed the same${versus}`;
  return `Sales ${times > 1 ? 'grew' : 'fell'} ${p}%${versus}`;
}

function summary(a, prev) {
  const from = !prev ? '' : prev.revenue === a.revenue ? '' : `, ${a.revenue > prev.revenue ? 'up' : 'down'} from ${money(prev.revenue)}${a.fy - prev.fy > 1 ? ` in ${fyLabel(prev.fy)}` : ''}`;
  return `Sales were ${money(a.revenue)}${from}. The company made ${profitWords(a.profit)}.`;
}

/** Says what one filing means, in words a person outside law or finance knows. */
export function describe(r) {
  const when = longDate(r.date);
  const amount = (v) => (typeof v === 'number' ? money(v) : 'an amount not given');
  const name = cut(r.name ?? 'A person not named', 120);
  switch (r.form) {
    case 'Incorporation': {
      const people = Array.isArray(r.directors) ? r.directors.map((d) => cut(d, 80)) : [];
      const names = people.length > 5 ? `${people.length} directors` : list(people);
      return { when, what: 'Company started', detail: `${names ? `By ${names}, ` : ''}with ${amount(r.capital_inr)} of capital.` };
    }
    case 'Annual return':
      return { when, what: typeof r.shareholders === 'number' ? plural(r.shareholders, 'shareholder') : 'Annual return filed', detail: 'From the annual return for this year.' };
    case 'Share allotment':
      return { when, what: `Raised ${amount(r.raised_inr)}`, detail: typeof r.shares === 'number' ? `By giving out ${r.shares.toLocaleString('en-IN')} new shares${r.shares > 0 && typeof r.raised_inr === 'number' ? `, at ₹${(r.raised_inr / r.shares).toLocaleString('en-IN', { maximumFractionDigits: 2 })} each` : ''}.` : 'By giving out new shares.' };
    case 'Loan registered':
      return { when, what: `Took a loan of ${amount(r.amount_inr)}`, detail: `From ${cut(r.lender ?? 'a lender not named', 120)}.` };
    case 'Loan repaid':
      return { when, what: `Repaid a loan of ${amount(r.amount_inr)}`, detail: `To ${cut(r.lender ?? 'a lender not named', 120)}.` };
    case 'Director left':
      return { when, what: `${name} left as director`, detail: '' };
    case 'Director joined':
      return { when, what: `${name} joined as director`, detail: '' };
    default:
      return { when, what: cut(r.form, 120), detail: typeof r.note === 'string' ? cut(r.note) : '' };
  }
}
