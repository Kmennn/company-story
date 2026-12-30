// The picture that opens the page. Sales stand on the horizon, profit and loss sit under it.
// Both use one scale, so a bar of profit can be compared directly with a bar of sales.
import { el } from './dom.js';
import { margin } from './story.js';
import { money, fyLabel, CRORE, LAKH } from './format.js';

export function chart(accounts) {
  const byYear = new Map(accounts.map((a) => [a.fy, a]));
  const years = [];
  for (let fy = accounts[0].fy; fy <= accounts.at(-1).fy; fy += 1) years.push(fy);

  const biggest = Math.max(...accounts.map((a) => a.revenue));
  const [unit, unitName] = biggest >= CRORE ? [CRORE, 'crore'] : biggest >= LAKH ? [LAKH, 'lakh'] : [1, 'rupees'];
  const short = (v) => {
    const n = Math.abs(v / unit);
    return `${v < 0 ? '−' : ''}${n.toLocaleString('en-IN', { maximumFractionDigits: n >= 100 ? 0 : n >= 20 ? 1 : 2 })}`;
  };

  // One scale for both views, so switching between them moves only what really changed.
  const both = accounts.flatMap((a) => [a, a.asFiled]);
  const maxSales = Math.max(...both.map((v) => v.revenue), 1);
  const up = Math.max(...both.map((v) => v.profit), 0);
  const down = Math.max(...both.map((v) => -v.profit), 0);
  const range = up + down || 1;
  // The tallest thing on the page sets the scale. That is sales, unless profit and loss together are bigger.
  const full = Math.max(maxSales, range);

  let filed = false;
  let selected = accounts.at(-1).fy;
  const values = (a) => (filed ? a.asFiled : a);

  const columns = years.map((fy, i) => {
    const a = byYear.get(fy);
    const parts = a ? {
      num: el('span', { class: 'num' }), bar: el('span', { class: 'bar sales' }),
      pnum: el('span', { class: 'num' }), pbar: el('span', { class: 'bar' }),
    } : null;
    const button = el('button', { type: 'button', class: 'year', 'data-fy': fy, style: { '--i': String(i / years.length) },
      onclick: () => showYear(fy), onmouseenter: () => showYear(fy), onfocus: () => showYear(fy) },
    el('span', { class: 'above' }, parts ? [parts.num, parts.bar] : el('span', { class: 'hole' }, 'No accounts')),
    el('span', { class: 'name' }, el('span', {}, String(fy)), el('span', {}, `-${fyLabel(fy).slice(5)}`)),
    el('span', { class: 'below' }, parts && [parts.pbar, parts.pnum]));
    return { fy, a, parts, button };
  });

  const readout = el('div', { class: 'readout', 'aria-live': 'polite' });
  function showYear(fy) {
    selected = fy;
    for (const c of columns) c.button.setAttribute('aria-pressed', String(c.fy === fy));
    const a = byYear.get(fy);
    const v = a && values(a);
    const note = !a ? 'Nobody can say from this file how the year went.'
      : filed ? (a.corrected ? `Filed in ${a.corrected.from}. We believe that unit is wrong.` : a.replaced ? 'The first version, later revised.' : margin(v))
        : a.corrected ? `Unit corrected by us. Filed as ${money(a.asFiled.revenue)}.`
          : a.replaced ? 'From the revised accounts.' : margin(v);
    readout.replaceChildren(
      el('p', { class: 'which' }, fyLabel(fy)),
      v ? el('p', {}, el('b', {}, money(v.revenue)), ' sales') : el('p', {}, el('b', {}, 'Not known')),
      v ? el('p', { class: v.profit < 0 ? 'is-loss' : null }, el('b', {}, money(Math.abs(v.profit))), v.profit < 0 ? ' loss' : ' profit') : '',
      el('p', { class: 'aside' }, note));
  }

  function draw() {
    for (const { fy, a, parts, button } of columns) {
      const v = a && values(a);
      const ours = Boolean(a?.corrected && !filed);
      button.setAttribute('aria-label', v
        ? `${fyLabel(fy)}: sales ${money(v.revenue)}, ${v.profit < 0 ? 'loss' : 'profit'} ${money(Math.abs(v.profit))}${ours ? ', corrected by us' : ''}`
        : `${fyLabel(fy)}: no accounts to show`);
      if (!v) continue;
      button.classList.toggle('ours', ours);
      button.classList.toggle('loss', v.profit < 0);
      parts.num.textContent = short(v.revenue) + (ours ? '*' : '');
      parts.bar.style.setProperty('--v', String(v.revenue / full));
      parts.pnum.textContent = short(v.profit) + (ours ? '*' : '');
      parts.pbar.style.setProperty('--v', String(Math.abs(v.profit) / range));
      parts.pnum.style.setProperty('--v', String(Math.abs(v.profit) / range));
    }
    showYear(selected);
  }

  const plot = el('div', { class: 'plot', role: 'group', 'aria-label': 'Sales and profit. Choose a year to see its figures', style: { '--zero': String(up / range), '--share': String(range / full) } },
    columns.map((c) => c.button));
  const scroller = el('div', { class: 'scroller' }, plot);
  const views = accounts.some((a) => a.corrected || a.replaced) && el('div', { class: 'views', role: 'group', 'aria-label': 'Which figures to show' },
    [['After our checks', false], ['As first filed', true]].map(([name, value]) =>
      el('button', { type: 'button', 'aria-pressed': String(value === filed), onclick: (e) => {
        filed = value;
        for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        draw();
      } }, name)));
  draw();

  // Start at the latest year. This waits until the chart has its real size on the page.
  const sized = new ResizeObserver(() => {
    if (!plot.clientWidth) return;
    scroller.scrollLeft = scroller.scrollWidth;
    sized.disconnect();
  });
  sized.observe(plot);

  return el('div', { class: 'chart' },
    el('div', { class: 'wrap controls' }, readout, views),
    scroller,
    el('p', { class: 'wrap key' },
      el('span', {}, unitName === 'rupees' ? 'In rupees.' : `In ₹ ${unitName}.`, ' Sales above the line, profit below it, on the same scale.'),
      accounts.some((a) => a.corrected) && el('span', {}, '* Our correction')));
}
