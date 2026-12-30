// Turns raw values into words and numbers an Indian business owner reads easily.
export const LAKH = 1e5;
export const CRORE = 1e7;

const trim = (n, dp) => n.toLocaleString('en-IN', { maximumFractionDigits: dp });

/** 1840000 -> "₹18.4 lakh", 112460000 -> "₹11.25 crore" */
export function money(rupees) {
  if (rupees == null) return 'not given';
  const sign = rupees < 0 ? '−' : '';
  const n = Math.abs(rupees);
  if (n >= CRORE) return `${sign}₹${trim(n / CRORE, 2)}\u00a0crore`;
  if (n >= LAKH) return `${sign}₹${trim(n / LAKH, 2)}\u00a0lakh`;
  return `${sign}₹${trim(n, 0)}`;
}

/** Profit in words: "a profit of ₹4.1 lakh" or "a loss of ₹3.1 lakh" */
export function profitWords(rupees) {
  if (rupees === 0) return 'neither a profit nor a loss';
  return rupees < 0 ? `a loss of ${money(-rupees)}` : `a profit of ${money(rupees)}`;
}

/** A Date at midnight UTC -> "29 October 2019" */
export function longDate(date) {
  if (!date) return 'no date';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export const monthYear = (date) =>
  date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** 2016 -> "2016-17", the way Indian financial years are written */
export const fyLabel = (start) => `${start}-${String((start + 1) % 100).padStart(2, '0')}`;

/** ["a","b","c"] -> "a, b and c" */
export function list(items) {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
