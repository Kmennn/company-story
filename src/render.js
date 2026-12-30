// Step 4. Puts the story on the page. It decides how things look, never what is true.
import { el } from './dom.js';
import { chart } from './chart.js';
import { longDate, plural, list } from './format.js';

const STATUS = {
  open: { name: 'Still open', icon: '?' },
  fixed: { name: 'Handled', icon: '✓' },
  note: { name: 'Good to know', icon: 'i' },
};
const YEARS_SHOWN = 12;
const EVENTS_SHOWN = 4;
const ROWS_SHOWN = 100;

export function renderStory(data, story) {
  return [
    opening(data, story),
    data.accounts.length ? chart(data.accounts) : null,
    timeline(story, data),
    checks(data.issues),
    filings(data.raw),
  ].filter(Boolean);
}

export function renderProblem({ title, help, action = 'Show the example company' }, goBack) {
  return [el('section', { class: 'problem' },
    el('h1', {}, title),
    el('p', {}, help),
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'button', onclick: goBack }, action),
      el('a', { class: 'button secondary', href: '#own' }, 'Try another file')))];
}

function opening({ company, note, issues }, story) {
  const f = story.figures;
  const open = issues.filter((i) => i.status === 'open').length;
  const fixed = issues.filter((i) => i.status === 'fixed').length;
  const parts = [open && `${open} still open`, fixed && `${fixed} handled`, issues.length - open - fixed && `${issues.length - open - fixed} good to know`].filter(Boolean);
  return el('section', { class: 'opening' },
    el('p', { class: 'company' }, company),
    el('h1', {}, story.headline),
    el('p', { class: 'lead' }, story.intro),
    el('dl', { class: 'figures' },
      f && el('div', {}, el('dt', {}, `Sales in ${f.fy}${f.corrected ? ' *' : ''}`), el('dd', {}, f.revenue),
        f.change && el('dd', { class: 'small' }, f.change, f.changeUsesCorrection && ', a figure we corrected')),
      f && el('div', {}, el('dt', {}, `${f.isLoss ? 'Loss' : 'Profit'} in ${f.fy}${f.corrected ? ' *' : ''}`), el('dd', {}, f.profit),
        f.margin && el('dd', { class: 'small' }, f.margin)),
      el('div', {}, el('dt', {}, 'Points to know about the data'), el('dd', {}, issues.length ? el('a', { href: '#checks' }, String(issues.length)) : 'None'),
        parts.length > 0 && el('dd', { class: 'small' }, list(parts)))),
    el('p', { class: 'sub' }, story.lastFiled ? `Based on filings up to ${longDate(story.lastFiled)}. ` : '', note.slice(0, 300)));
}

/** Shows the first few and hides the rest behind one button. */
function firstFew(nodes, count, words) {
  if (nodes.length <= count + 1) return { nodes, button: null };
  nodes.slice(count).forEach((n) => { n.hidden = true; });
  const button = el('button', { type: 'button', class: 'button secondary', onclick: () => {
    nodes.forEach((n) => { n.hidden = false; });
    button.remove();
    const target = nodes[count];
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  } }, words(nodes.length));
  return { nodes, button };
}

function timeline(story, { unplaced }) {
  if (!story.chapters.length) return null;
  const { nodes, button } = firstFew(story.chapters.map(chapter), YEARS_SHOWN, (n) => `Show all ${n} parts of the story`);
  return el('section', { id: 'years', 'aria-labelledby': 'years-title' },
    el('h2', { id: 'years-title' }, 'Year by year'),
    el('p', { class: 'sub' }, 'The filings say what happened, not why. We do not guess the reasons.'),
    el('ol', { class: 'chapters' }, nodes),
    button,
    story.unplaced.length > 0 && el('aside', { class: 'unplaced' },
      el('h3', {}, unplaced.length === 1 ? 'One filing we could not place' : `${unplaced.length} filings we could not place`),
      story.unplaced.slice(0, 5).map((u) => el('p', {}, `${u.what}, dated ${u.when}. The loan was registered after that date, so the order cannot be right. `, el('a', { href: '#checks' }, 'See what we found')))));
}

function chapter(c) {
  const events = firstFew(c.events.map((e) => el('li', {},
    el('span', { class: 'when' }, e.when),
    el('span', {}, el('b', {}, e.what), e.detail && el('span', { class: 'detail' }, e.detail)))), EVENTS_SHOWN, (n) => `Show all ${n} events`);
  return el('li', { class: `chapter ${c.tone ?? 'gap'}` },
    el('p', { class: 'fy' }, c.label),
    el('div', {},
      el('h3', {}, c.title, c.corrected && ' *'),
      el('p', {}, c.text),
      c.events.length > 0 && el('ul', { class: 'events' }, events.nodes),
      events.button,
      c.issues.length > 0 && el('p', { class: 'refs' }, c.issues.slice(0, 5).map((i) => el('a', { href: `#check-${i.no}` }, `${i.no}. ${i.title}`)))));
}

function checks(issues) {
  return el('section', { id: 'checks', 'aria-labelledby': 'checks-title' },
    el('h2', { id: 'checks-title' }, 'What we checked in the data'),
    el('p', { class: 'sub' }, issues.length
      ? 'Every problem we found, and what we did about it. When we could not be sure, we say so.'
      : 'We looked for copies, wrong units, missing years, dates out of order and unreadable values. We found none.'),
    issues.length > 0 && el('ol', { class: 'issues' }, issues.map((i) => el('li', { id: `check-${i.no}`, class: `issue ${i.status}` },
      el('p', { class: 'badge' }, el('span', { 'aria-hidden': 'true' }, STATUS[i.status].icon), STATUS[i.status].name),
      el('h3', {}, `${i.no}. ${i.title}`),
      el('dl', {},
        el('dt', {}, 'What we saw'), el('dd', {}, i.found),
        el('dt', {}, 'What we did'), el('dd', {}, i.did),
        i.check && [el('dt', {}, 'What you can do'), el('dd', {}, i.check)]),
      i.filings.length > 0 && el('p', { class: 'ids' }, `${i.filings.length === 1 ? 'Filing' : 'Filings'} ${i.filings.slice(0, 10).join(', ')}${i.filings.length > 10 ? ` and ${i.filings.length - 10} more` : ''}`)))));
}

function filings(raw) {
  const says = (r) => Object.entries(r)
    .filter(([k, v]) => !['id', 'form', 'filed', 'financial_year'].includes(k) && v != null)
    .map(([k, v]) => `${k.replace(/_inr$/, ' (₹)').replaceAll('_', ' ')}: ${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : typeof v === 'number' && k.endsWith('_inr') ? v.toLocaleString('en-IN') : v}`)
    .join(' · ').slice(0, 300);
  const row = (r) => el('tr', {}, el('th', { scope: 'row' }, r.id.slice(0, 40) || '–'), el('td', {}, r.form.slice(0, 80)),
    el('td', {}, String(r.filed ?? '–').slice(0, 40)), el('td', {}, String(r.financial_year ?? '–').slice(0, 40)), el('td', { class: 'says' }, says(r)));
  const { nodes, button } = firstFew(raw.map(row), ROWS_SHOWN, (n) => `Show all ${n} filings`);
  return el('section', { id: 'filings' }, el('details', { class: 'more' },
    el('summary', {}, `See ${raw.length === 1 ? 'the filing' : `all ${plural(raw.length, 'filing')}`} exactly as received`),
    el('div', { class: 'table-box', tabindex: '0', role: 'region', 'aria-label': 'Filings as received' }, el('table', {},
      el('thead', {}, el('tr', {}, ['Number', 'Form', 'Filed', 'Year', 'What it says'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, nodes))),
    button));
}
