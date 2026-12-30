// Two small charts that share one row of years: sales on top, profit below.
// They have separate scales because profit is much smaller than sales.
import { el } from './dom.js';
import { money, fyLabel, CRORE, LAKH } from './format.js';

export function chart(accounts) {
  const byYear = new Map(accounts.map((a) => [a.fy, a]));
  const years = [];
  for (let fy = accounts[0].fy; fy <= accounts.at(-1).fy; fy += 1) years.push(fy);

  const biggest = Math.max(...accounts.map((a) => a.revenue));
  const [unit, unitName] = biggest >= CRORE ? [CRORE, 'crore'] : biggest >= LAKH ? [LAKH, 'lakh'] : [1, ''];
  const short = (v) => {
    const n = Math.abs(v / unit);
    return `${v < 0 ? '−' : ''}${n.toLocaleString('en-IN', { maximumFractionDigits: n >= 100 ? 0 : n >= 20 ? 1 : 2 })}`;
  };

  let filed = false;
  let selected = accounts.at(-1).fy;
  const readout = el('div', { class: 'readout', 'aria-live': 'polite' });
  const plot = el('div', { class: 'plot', role: 'group', 'aria-label': 'Choose a year to see its figures' });
  const scroller = el('div', { class: 'scroller' }, plot);
  const values = (a) => (filed ? a.asFiled : a);

  const showYear = (fy) => {
    selected = fy;
    for (const b of plot.children) b.setAttribute('aria-pressed', String(+b.dataset.fy === fy));
    const a = byYear.get(fy);
    const v = a && values(a);
    const extra = !a ? '' : filed
      ? (a.corrected ? `As filed, in ${a.corrected.from}. We think the unit is wrong.` : a.replaced ? 'From the first version, which was later revised.' : '')
      : a.corrected ? `We corrected the unit. The filing says ${money(a.asFiled.revenue)}.` : a.replaced ? 'From the revised accounts.' : '';
    readout.replaceChildren(
      el('strong', {}, fyLabel(fy)),
      ...(v ? [
        el('span', {}, el('i', { class: 'key sales' }), `Sales ${money(v.revenue)}`),
        el('span', {}, el('i', { class: `key ${v.profit < 0 ? 'loss' : 'profit'}` }), `${v.profit < 0 ? 'Loss' : 'Profit'} ${money(Math.abs(v.profit))}`),
      ] : [el('span', {}, 'We have no accounts to show for this year')]),
      extra && el('span', { class: 'extra' }, extra),
    );
  };

  const draw = () => {
    const all = accounts.map(values);
    const maxSales = Math.max(...all.map((v) => v.revenue), 1);
    const maxProfit = Math.max(...all.map((v) => v.profit), 0);
    const maxLoss = Math.max(...all.map((v) => -v.profit), 0);
    const range = maxProfit + maxLoss || 1;
    plot.style.setProperty('--zero', String(maxProfit / range));
    plot.replaceChildren(...years.map((fy) => {
      const a = byYear.get(fy);
      const v = a && values(a);
      const mark = Boolean(a?.corrected);
      const label = v
        ? `${fyLabel(fy)}: sales ${money(v.revenue)}, ${v.profit < 0 ? 'loss' : 'profit'} ${money(Math.abs(v.profit))}${mark && !filed ? ', corrected by us' : ''}`
        : `${fyLabel(fy)}: no accounts to show`;
      return el('button', { type: 'button', class: `year${v ? '' : ' none'}`, 'data-fy': fy, 'aria-label': label,
        onclick: () => showYear(fy), onmouseenter: () => showYear(fy), onfocus: () => showYear(fy) },
      el('span', { class: 'sales-area' }, v
        ? [el('span', { class: 'num' }, short(v.revenue), mark && !filed && '*'),
          el('span', { class: `bar sales${mark && !filed ? ' ours' : ''}`, style: { height: `${(v.revenue / maxSales) * 100}%` } })]
        : el('span', { class: 'blank' }, 'No figures')),
      el('span', { class: 'year-name' }, el('span', {}, String(fy)), el('span', {}, `-${fyLabel(fy).slice(5)}`)),
      el('span', { class: 'profit-area' }, v && [
        el('span', { class: `bar ${v.profit < 0 ? 'loss' : 'profit'}${mark && !filed ? ' ours' : ''}`, style: { '--size': String(Math.abs(v.profit) / range) } }),
        el('span', { class: `num ${v.profit < 0 ? 'under' : 'over'}`, style: { '--size': String(Math.abs(v.profit) / range) } }, short(v.profit), mark && !filed && '*'),
      ]));
    }));
    showYear(selected);
  };

  const changed = accounts.some((a) => a.corrected || a.replaced);
  const choose = (value) => (e) => {
    filed = value;
    for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    draw();
  };
  const toggle = changed && el('div', { class: 'toggle', role: 'group', 'aria-label': 'Which figures to show' },
    el('button', { type: 'button', 'aria-pressed': 'true', onclick: choose(false) }, 'After our checks'),
    el('button', { type: 'button', 'aria-pressed': 'false', onclick: choose(true) }, 'As first filed'));

  draw();
  // Start at the latest year. This waits until the chart has its real size on the page.
  const sized = new ResizeObserver(() => {
    if (!plot.clientWidth) return;
    scroller.scrollLeft = scroller.scrollWidth;
    sized.disconnect();
  });
  sized.observe(plot);

  return el('section', { class: 'chart', 'aria-labelledby': 'chart-title' },
    el('div', { class: 'chart-head' },
      el('div', {},
        el('h2', { id: 'chart-title' }, 'Sales and profit'),
        el('p', { class: 'sub' }, `In ₹${unitName ? ` ${unitName}` : ''}, for each financial year (April to March)`)),
      toggle),
    readout,
    el('div', { class: 'plot-box' },
      el('p', { class: 'legend' },
        el('span', {}, el('i', { class: 'key sales' }), 'Sales, top row'),
        el('span', {}, el('i', { class: 'key profit' }), 'Profit, bottom row'),
        accounts.some((a) => a.profit < 0) && el('span', {}, el('i', { class: 'key loss' }), 'Loss'),
        accounts.some((a) => a.corrected) && el('span', {}, el('i', { class: 'key ours' }), '* Corrected by us')),
      scroller),
    el('p', { class: 'sub scale-note' }, 'The two rows use different scales, so compare bars only within a row.'),
    table(accounts, years, byYear));
}

function table(accounts, years, byYear) {
  return el('details', { class: 'more' },
    el('summary', {}, 'See these figures as a table'),
    el('div', { class: 'table-box', tabindex: '0', role: 'region', 'aria-label': 'Sales and profit table' }, el('table', {},
      el('thead', {}, el('tr', {}, ['Year', 'Sales', 'Profit or loss', 'Note'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, years.map((fy) => {
        const a = byYear.get(fy);
        return el('tr', {}, el('th', { scope: 'row' }, fyLabel(fy)),
          el('td', {}, a ? money(a.revenue) : '–'), el('td', {}, a ? money(a.profit) : '–'),
          el('td', {}, !a ? 'No accounts to show' : a.corrected ? `Unit corrected by us. Filed as ${money(a.asFiled.revenue)}` : a.replaced ? 'Revised accounts' : ''));
      })))));
}
