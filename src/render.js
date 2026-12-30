// Step 4. Puts the story on the page. It decides how things look, never what is true.
import { el } from './dom.js';
import { chart } from './chart.js';
import { longDate, plural, count, word } from './format.js';

const GROUPS = [
  { status: 'open', title: 'Only the company can settle these' },
  { status: 'fixed', title: 'We settled these' },
  { status: 'note', title: 'Worth knowing' },
];
const YEARS_SHOWN = 12;
const EVENTS_SHOWN = 4;
const ROWS_SHOWN = 100;

export function renderStory(data, story) {
  return [opening(data, story), years(story), checks(data.issues), filings(data.raw)].filter(Boolean);
}

export function renderProblem({ title, help, action = 'Show the example company' }, goBack) {
  return [el('section', { class: 'opening problem' }, el('div', { class: 'wrap' },
    el('h1', {}, title),
    el('p', { class: 'lead' }, help),
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'button', onclick: goBack }, action),
      el('a', { class: 'button line', href: '#own' }, 'Try another file'))))];
}

function opening({ company, note, issues, accounts }, story) {
  const open = issues.filter((i) => i.status === 'open').length;
  return el('section', { class: 'opening' },
    el('div', { class: 'wrap head' },
      el('p', { class: 'company' }, company),
      el('h1', {}, story.headline),
      el('div', { class: 'lead' },
        el('p', {}, story.intro),
        issues.length > 0 && el('p', {}, el('a', { href: '#checks' },
          `The file has ${plural(issues.length, 'problem').replace(/^\d+/, word)}${!open ? '' : open < issues.length ? `, ${word(open)} still open` : ', still open'}`)))),
    accounts.length > 0 && chart(accounts),
    el('p', { class: 'wrap source' }, story.lastFiled ? `Filings up to ${longDate(story.lastFiled)}. ` : '', note.slice(0, 300)));
}

/** Shows the first few and hides the rest behind one button. */
function firstFew(nodes, shown, words) {
  if (nodes.length <= shown + 1) return { nodes, button: null };
  nodes.slice(shown).forEach((n) => { n.hidden = true; });
  const button = el('button', { type: 'button', class: 'button line', onclick: () => {
    nodes.forEach((n) => { n.hidden = false; });
    button.remove();
    nodes[shown].tabIndex = -1;
    nodes[shown].focus({ preventScroll: true });
  } }, words(nodes.length));
  return { nodes, button };
}

function years(story) {
  if (!story.chapters.length) return null;
  const { nodes, button } = firstFew(story.chapters.map(year), YEARS_SHOWN, (n) => `Show all ${n} years`);
  return el('section', { id: 'years', class: 'wrap', 'aria-labelledby': 'years-title' },
    el('div', { class: 'title' },
      el('h2', { id: 'years-title' }, 'Year by year'),
      el('p', {}, 'Filings record what happened. They do not say why, so neither do we.')),
    el('ol', { class: 'ledger' }, nodes, story.unplaced.slice(0, 5).map(unplaced)),
    button);
}

function year(c) {
  const events = firstFew(c.events.map((e) => el('li', {}, el('span', { class: 'when' }, e.when),
    el('span', {}, e.what, e.detail && el('span', { class: 'detail' }, ` ${e.detail}`)))), EVENTS_SHOWN, (n) => `Show all ${n} events`);
  return el('li', { class: c.tone ?? 'gap' },
    el('p', { class: 'fy' }, c.label),
    el('div', { class: 'what' },
      el('h3', {}, c.title),
      c.caution && el('p', { class: 'caution' }, c.caution),
      c.events.length > 0 && el('ul', {}, events.nodes),
      events.button,
      c.issues.slice(0, 5).map((i) => el('a', { class: 'ref', href: `#check-${i.no}` }, i.title))),
    c.sales && el('p', { class: 'sum' }, el('b', {}, c.sales, c.corrected && '*'), el('span', {}, 'Sales')),
    c.sales && el('p', { class: `sum${c.isLoss ? ' is-loss' : ''}` }, el('b', {}, c.profit, c.corrected && '*'), el('span', {}, c.isLoss ? 'Loss' : 'Profit')));
}

const unplaced = (u) => el('li', { class: 'unplaced' },
  el('p', { class: 'fy' }, 'No year'),
  el('div', { class: 'what' }, el('h3', {}, u.what),
    el('p', {}, `The filing says ${u.when}, but the loan did not exist yet. `, el('a', { href: '#checks' }, 'Why it is here'))));

function checks(issues) {
  return el('section', { id: 'checks', 'aria-labelledby': 'checks-title' },
    el('div', { class: 'wrap title' },
      el('h2', { id: 'checks-title' }, issues.length ? `${count(issues.length)} ${issues.length === 1 ? 'problem' : 'problems'} in the file` : 'No problems in the file'),
      el('p', {}, issues.length ? 'What we saw, what we did, and what we could not know.'
        : 'We looked for copies, wrong units, missing years, impossible dates and unreadable values.')),
    GROUPS.map(({ status, title }) => {
      const mine = issues.filter((i) => i.status === status);
      return mine.length > 0 && el('div', { class: `group ${status}` }, el('div', { class: 'wrap' },
        el('h3', { class: 'group-title' }, title), el('ol', {}, mine.map(problem))));
    }));
}

function problem(i) {
  const { from, to, kind } = i.evidence ?? {};
  return el('li', { id: `check-${i.no}`, class: 'issue' },
    from && el('p', { class: `evidence ${kind}` }, el(kind === 'fix' ? 's' : 'span', {}, from), to && el('span', {}, to)),
    el('div', { class: 'explain' },
      el('h4', {}, i.title),
      el('p', {}, i.found),
      el('p', { class: 'did' }, i.did),
      i.check && el('p', { class: 'next' }, i.check),
      i.filings.length > 0 && el('p', { class: 'ids' }, `${i.filings.length === 1 ? 'Filing' : 'Filings'} ${i.filings.slice(0, 10).join(', ')}${i.filings.length > 10 ? ` and ${i.filings.length - 10} more` : ''}`)));
}

function filings(raw) {
  const says = (r) => Object.entries(r)
    .filter(([k, v]) => !['id', 'form', 'filed', 'financial_year'].includes(k) && v != null)
    .map(([k, v]) => `${k.replace(/_inr$/, ' (₹)').replaceAll('_', ' ')}: ${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : typeof v === 'number' && k.endsWith('_inr') ? v.toLocaleString('en-IN') : v}`)
    .join(' · ').slice(0, 300);
  const row = (r) => el('tr', {}, el('th', { scope: 'row' }, r.id.slice(0, 40) || '–'), el('td', {}, r.form.slice(0, 80)),
    el('td', {}, String(r.filed ?? '–').slice(0, 40)), el('td', {}, String(r.financial_year ?? '–').slice(0, 40)), el('td', { class: 'says' }, says(r)));
  const { nodes, button } = firstFew(raw.map(row), ROWS_SHOWN, (n) => `Show all ${n} filings`);
  return el('section', { id: 'filings', class: 'wrap' }, el('details', {},
    el('summary', {}, `${raw.length === 1 ? 'The filing' : `All ${plural(raw.length, 'filing')}`}, exactly as received`),
    el('div', { class: 'table-box', tabindex: '0', role: 'region', 'aria-label': 'Filings as received' }, el('table', {},
      el('thead', {}, el('tr', {}, ['Number', 'Form', 'Filed', 'Year', 'What it says'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, nodes))),
    button));
}
