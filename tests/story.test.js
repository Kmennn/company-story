import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFilings, readDate, readFinancialYear } from '../src/parse.js';
import { clean } from '../src/clean.js';
import { tellStory } from '../src/story.js';
import { samples } from '../src/samples.js';
import { barNumber } from '../src/format.js';

const run = (input) => {
  const data = clean(parseFilings(typeof input === 'string' ? input : JSON.stringify(input)));
  return { data, story: tellStory(data), kinds: data.issues.map((i) => i.kind) };
};
const accounts = (fy, revenue, profit, unit = 'lakhs', more = {}) =>
  ({ id: `A${fy}${more.id ?? ''}`, form: 'Accounts', filed: `${+fy.slice(0, 4) + 1}-10-20`, financial_year: fy, unit, revenue, profit, ...more });
const example = run(readFileSync(new URL('../data/filings.json', import.meta.url), 'utf8'));
const year = (fy) => example.data.accounts.find((a) => a.fy === fy);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1, `${a} is not ${b}`);

test('example: every problem is found, and nothing else', () => {
  assert.deepEqual([...example.kinds].sort(), ['copy', 'date-style', 'gap', 'late', 'loan-order', 'returns', 'revised', 'units', 'wrong-unit']);
});
test('example: sales and profit in rupees match the filings worked out by hand', () => {
  const expected = { 2016: [1840000, -310000], 2017: [9640000, 410000], 2018: [21470000, 1820000], 2019: [19830000, -2260000],
    2021: [41290000, 2980000], 2022: [63800000, 5400000], 2023: [89100000, 7700000], 2024: [112460000, 10230000] };
  assert.deepEqual(example.data.accounts.map((a) => String(a.fy)), Object.keys(expected));
  for (const [fy, [sales, profit]] of Object.entries(expected)) { near(year(+fy).revenue, sales); near(year(+fy).profit, profit); }
});
test('example: the filed figures are kept beside the corrected and revised ones', () => {
  near(year(2023).asFiled.revenue, 891000);
  near(year(2021).asFiled.revenue, 40290000);
});
test('example: the impossible repayment is not in any year', () => {
  const inYears = example.story.chapters.flatMap((c) => c.events.map((e) => e.id));
  assert.ok(!inYears.includes('S1190'));
  assert.equal(example.story.unplaced[0].id, 'S1190');
});
test('example: the missing year is in the story, with its other filings', () => {
  const c = example.story.chapters.find((x) => x.fy === 2020);
  assert.equal(c.tone, 'gap');
  assert.equal(c.events.length, 2);
});

test('dates: two styles are read and unreal dates are refused', () => {
  assert.equal(readDate('29/10/2019').date.getTime(), readDate('2019-10-29').date.getTime());
  assert.equal(readDate('31/02/2020').date, null);
  assert.equal(readDate(undefined).date, null);
});
test('financial years: 1999-00 is real and 2021-25 is not', () => {
  assert.equal(readFinancialYear('1999-00'), 1999);
  assert.equal(readFinancialYear('2021-25'), null);
});
test('wrong unit: real fast growth is left alone', () => {
  const { kinds } = run({ filings: [accounts('2018-19', 5, 1), accounts('2019-20', 40, 4), accounts('2020-21', 300, 20), accounts('2021-22', 900, 50)] });
  assert.ok(!kinds.includes('wrong-unit'));
});
test('wrong unit: with only two years we do not guess', () => {
  const { kinds } = run({ filings: [accounts('2018-19', 8.9, 1), accounts('2019-20', 900, 50)] });
  assert.ok(!kinds.includes('wrong-unit'));
});
test('same number, different content: both are kept and it is reported', () => {
  const { kinds } = run({ filings: [{ id: 'X1', form: 'Director left', filed: '2020-01-01', name: 'A' }, { id: 'X1', form: 'Director left', filed: '2020-01-01', name: 'B' }] });
  assert.ok(kinds.includes('clash'));
});
test('a loan repaid after it was taken is fine', () => {
  const loan = { lender: 'B', amount_inr: 100 };
  const { kinds } = run({ filings: [{ id: '1', form: 'Loan registered', filed: '2020-01-01', ...loan }, { id: '2', form: 'Loan repaid', filed: '2021-01-01', ...loan }] });
  assert.deepEqual(kinds, []);
});

test('bad input gives a plain message, never a crash', () => {
  for (const bad of ['', '   ', '{', 'null', '5', '"x"', '[]', '{}', '{"filings":{}}', '{"filings":[]}', '{"filings":[null,1,"a",{}]}', undefined]) {
    const r = parseFilings(bad);
    assert.equal(r.ok, false, String(bad));
    assert.ok(r.title && r.help);
  }
});
test('odd values inside filings never crash the story', () => {
  const odd = [null, '', 0, -5, 'text', [], {}, 1e30, '2020-21'];
  const forms = ['Accounts', 'Incorporation', 'Annual return', 'Share allotment', 'Loan registered', 'Loan repaid', 'Director left', 'Something new'];
  for (const form of forms) for (const v of odd) {
    const f = { id: v, form, filed: '2021-01-01', financial_year: '2020-21', unit: v, revenue: v, profit: v, directors: v, capital_inr: v, shareholders: v, shares: v, raised_inr: v, amount_inr: v, lender: v, name: v, note: v };
    run({ filings: [f, { ...f, filed: v }, { ...f, financial_year: v }] });
  }
});
test('samples: wrong values are reported and a long history is told in full', () => {
  const messy = run(samples.messy());
  for (const k of ['bad-date', 'bad-year', 'unusable', 'loan', 'skipped']) assert.ok(messy.kinds.includes(k), k);
  assert.equal(run(samples.long()).story.chapters.length, 60);
});

test('a short first year is pointed out only in the year compared with it', () => {
  const noted = example.story.chapters.filter((c) => c.caution);
  assert.deepEqual(noted.map((c) => c.fy), [2017]);
  assert.match(noted[0].caution, /11 July 2016/);
});
test('a first year that starts on 1 April is a full year, so there is no note', () => {
  const start = (filed) => run({ filings: [{ id: 'I', form: 'Incorporation', filed }, accounts('2018-19', 10, 1), accounts('2019-20', 20, 2)] })
    .story.chapters.filter((c) => c.caution).length;
  assert.equal(start('2018-04-01'), 0);
  assert.equal(start('2018-04-02'), 1);
  assert.equal(start('2012-07-01'), 0);
});

test('the opening names the loan as the most serious problem', () => {
  assert.match(example.story.alert.serious, /1\.2.crore loan repayment is dated before the loan/);
  assert.match(example.story.alert.all, /nine/);
  assert.equal(run(samples.long()).story.alert, null);
});

// A factory that really stops for a year sells almost nothing but still pays rent and salaries.
const shutdown = { filings: [accounts('2020-21', 640, 55), accounts('2021-22', 890, 77), accounts('2022-23', 9, -60), accounts('2023-24', 1100, 100)] };
test('wrong unit: a real one-year shutdown is reported but its correct number is not changed', () => {
  const { data, kinds } = run(shutdown);
  near(data.accounts.find((a) => a.fy === 2022).revenue, 900000);
  assert.ok(!kinds.includes('wrong-unit'));
  assert.ok(kinds.includes('sharp-change'));
});
test('wrong unit: known limit, a real collapse with a normal profit share is still changed, but marked', () => {
  const { data } = run({ filings: shutdown.filings.map((f) => (f.financial_year === '2022-23' ? { ...f, profit: 0.8 } : f)) });
  const a = data.accounts.find((x) => x.fy === 2022);
  assert.deepEqual(a.corrected, { from: 'lakhs', to: 'crores' });
  near(a.asFiled.revenue, 900000);
});

test('numbers on the bars keep the same decimals', () => {
  const crore = (v) => barNumber(v * 1e7, 1e7);
  assert.deepEqual([0.298, 0.54, 4.13, -0.06].map(crore), ['0.30', '0.54', '4.13', '−0.06']);
  assert.deepEqual([0, 25, 1250].map(crore), ['0', '25.0', '1,250']);
  assert.equal(barNumber(500, 1), '500');
});
