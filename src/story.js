// Step 3. Clean rows in, plain sentences out. No HTML here, so it can be tested on its own.
import { money, fyLabel, list, plural, word, count, longDate, shortDate } from './format.js';
import { financialYearOf } from './parse.js';

const pct = (from, to) => Math.round(Math.abs(to / from - 1) * 100);
const cut = (s, n = 160) => (String(s ?? '').length > n ? `${String(s).slice(0, n)}…` : String(s ?? ''));

export function tellStory(data) {
  const { accounts, rows, unplaced } = data;
  return {
    headline: headline(accounts, rows),
    intro: intro(accounts),
    alert: alert(data.issues),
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
  return `Sales ${way} from ${money(first.revenue)} to ${money(last.revenue)} in ${word(years)} ${years === 1 ? 'year' : 'years'}`;
}

/** The one problem a reader must know first. Problems are already sorted, the most serious open one on top. */
function alert(issues) {
  const top = issues[0];
  if (!top) return null;
  return {
    serious: top.status === 'open' ? `${top.brief ?? top.title}.` : '',
    all: issues.length === 1 ? 'See the problem' : `See all ${word(issues.length)} problems`,
  };
}

function intro(accounts) {
  if (!accounts.length) return 'Without accounts there are no sales or profit to show. Everything else on file is below.';
  const losses = accounts.filter((a) => a.profit < 0);
  const last = accounts.at(-1);
  if (!losses.length) return 'No year on file made a loss.';
  const lossText = losses.length > 4 ? `${losses.length} of the ${accounts.length} years on file made a loss.`
    : `${count(losses.length)} ${losses.length === 1 ? 'year' : 'years'} made a loss, ${list(losses.map((a) => fyLabel(a.fy)))}.`;
  if (last.profit < 0) return `${lossText} The latest is one of them.`;
  const since = accounts.find((a) => a.fy > losses.at(-1).fy);
  if (since !== last && accounts.every((a) => a.fy < since.fy || a.profit > 0)) return `${lossText} Every year from ${fyLabel(since.fy)} has made a profit.`;
  return lossText;
}

/** What the company keeps from its sales, in the plainest words we know. */
export function margin({ revenue, profit }) {
  if (!(revenue > 0) || profit === 0) return '';
  const per = Math.abs((profit / revenue) * 100).toLocaleString('en-IN', { maximumFractionDigits: 1 });
  return `₹${per} ${profit > 0 ? 'kept' : 'lost'} on every ₹100 sold`;
}

/** One chapter for each year. Several empty years in a row become one chapter. */
function chapters({ accounts, rows, issues, unplaced, unusableYears }) {
  const byYear = new Map(accounts.map((a) => [a.fy, a]));
  const events = rows.filter((r) => r.form.toLowerCase() !== 'accounts' && r.fy != null && !r.badFy && !unplaced.includes(r));
  const years = [...byYear.keys(), ...unusableYears, ...events.map((e) => e.fy)];
  if (!years.length) return [];
  const out = [];
  const started = rows.find((r) => r.form === 'Incorporation' && r.date)?.date;
  const last = years.reduce((a, b) => Math.max(a, b));
  let quiet = null;
  for (let fy = years.reduce((a, b) => Math.min(a, b)); fy <= last; fy += 1) {
    const account = byYear.get(fy);
    const mine = events.filter((e) => e.fy === fy).sort((a, b) => (a.date ?? 0) - (b.date ?? 0));
    const unusable = unusableYears.includes(fy);
    if (!account && !mine.length && !unusable) {
      if (quiet) { quiet.to = fy; quiet.label = `${quiet.fy}–${fy + 1}`; continue; }
      quiet = { fy, label: fyLabel(fy), title: 'Nothing on file', events: [], issues: linked(issues, fy) };
      out.push(quiet);
      continue;
    }
    quiet = null;
    const prev = accounts.filter((a) => a.fy < fy).at(-1);
    out.push({
      fy, label: fyLabel(fy),
      tone: !account ? 'gap' : account.profit < 0 ? 'loss' : 'profit',
      title: account ? title(account, prev, accounts) : unusable ? 'Accounts we could not use' : 'No accounts on file',
      sales: account ? money(account.revenue) : null,
      profit: account ? money(Math.abs(account.profit)) : null,
      isLoss: Boolean(account && account.profit < 0),
      caution: account && prev ? shortFirstYear(prev, started) : '',
      corrected: Boolean(account?.corrected),
      events: mine.map((e) => ({ ...describe(e), id: e.id })),
      issues: linked(issues, fy),
    });
  }
  return out;
}

/** A company that starts after 1 April has a first year of less than 12 months, so growth from it looks too big. */
function shortFirstYear(prev, started) {
  if (!started || financialYearOf(started) !== prev.fy || started.getTime() === Date.UTC(prev.fy, 3, 1)) return '';
  return `Not a like-for-like comparison. The company started on ${longDate(started)}, so ${fyLabel(prev.fy)} was shorter than 12 months.`;
}

const linked = (issues, fy) => issues.filter((i) => i.fys.includes(fy)).map((i) => ({ no: i.no, title: i.title }));

function title(a, prev, accounts) {
  if (!prev) return a.profit === 0 ? 'The first accounts' : `The first accounts, with a ${a.profit < 0 ? 'loss' : 'profit'}`;
  const grew = growth(a, prev);
  const firstProfit = a.profit > 0 && accounts.every((x) => x.fy >= a.fy || x.profit <= 0);
  if (firstProfit) return `${grew}, with the first profit`;
  if (prev.profit > 0 && a.profit < 0) return `${grew} and profit became a loss`;
  if (prev.profit < 0 && a.profit > 0) return `${grew}, and back in profit`;
  return grew;
}

function growth(a, prev) {
  if (!(prev.revenue > 0)) return 'Sales came in';
  if (a.revenue === 0) return 'Sales fell to zero';
  const times = a.revenue / prev.revenue;
  const versus = a.fy - prev.fy > 1 ? ` since ${fyLabel(prev.fy)}` : '';
  if (times >= 2.75) return times < 10.5 ? `Sales grew ${word(Math.round(times))}fold${versus}` : `Sales grew ${Math.round(times)} times${versus}`;
  if (times >= 2) return `Sales more than doubled${versus}`;
  const p = pct(prev.revenue, a.revenue);
  if (p === 0) return `Sales stayed the same${versus}`;
  return `Sales ${times > 1 ? 'grew' : 'fell'} ${p}%${versus}`;
}

/** Says what one filing means, in words a person outside law or finance knows. */
export function describe(r) {
  const when = r.date ? shortDate(r.date) : 'No date';
  const amount = (v) => (typeof v === 'number' ? money(v) : 'an amount not given');
  const name = cut(r.name ?? 'A person not named', 120);
  switch (r.form) {
    case 'Incorporation': {
      const people = Array.isArray(r.directors) ? r.directors.map((d) => cut(d, 80)) : [];
      const names = people.length > 5 ? `${people.length} directors` : list(people);
      return { when, what: 'Company started', detail: `${names ? `by ${names}, ` : ''}with ${amount(r.capital_inr)} of capital` };
    }
    case 'Annual return':
      return { when, what: typeof r.shareholders === 'number' ? plural(r.shareholders, 'shareholder') : 'Annual return filed', detail: '' };
    case 'Share allotment':
      return { when, what: `Raised ${amount(r.raised_inr)}`, detail: typeof r.shares === 'number' && r.shares > 0
        ? `from ${r.shares.toLocaleString('en-IN')} new shares${typeof r.raised_inr === 'number' ? ` at ₹${(r.raised_inr / r.shares).toLocaleString('en-IN', { maximumFractionDigits: 2 })} each` : ''}` : 'from new shares' };
    case 'Loan registered':
      return { when, what: `Took a loan of ${amount(r.amount_inr)}`, detail: `from ${cut(r.lender ?? 'a lender not named', 120)}` };
    case 'Loan repaid':
      return { when, what: `Repaid a loan of ${amount(r.amount_inr)}`, detail: `to ${cut(r.lender ?? 'a lender not named', 120)}` };
    case 'Director left':
      return { when, what: `${name} left as director`, detail: '' };
    case 'Director joined':
      return { when, what: `${name} joined as director`, detail: '' };
    default:
      return { when, what: cut(r.form, 120), detail: typeof r.note === 'string' ? cut(r.note) : '' };
  }
}
