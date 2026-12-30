// Hard cases a visitor can open from the page. They show what happens when input is not clean.
import { fyLabel } from './format.js';

export const samples = {
  empty: () => '{ "company": "New Leaf Traders LLP", "filings": [] }',
  broken: () => '{ "company": "Half A File Limited", "filings": [ { "id": "S1", "form": "Acc',
  messy: () => JSON.stringify({
    company: 'Wrong Values Private Limited',
    note: 'Made up, to show how the page handles wrong values.',
    filings: [
      { id: 'S1', form: 'Incorporation', filed: '31/02/2020', financial_year: null, directors: [], capital_inr: 'one lakh' },
      { id: 'S2', form: 'Accounts', filed: '2021-10-20', financial_year: '2020-21', unit: 'lakhs', revenue: 40, profit: -3 },
      { id: 'S3', form: 'Accounts', filed: '2022-10-20', financial_year: '2021-25', unit: 'lakhs', revenue: 55, profit: 2 },
      { id: 'S4', form: 'Accounts', filed: '2023-10-20', financial_year: '2022-23', unit: 'dollars', revenue: 70, profit: 4 },
      { id: 'S5', form: 'Accounts', filed: '2024-10-20', financial_year: '2023-24', unit: 'lakhs', revenue: 0, profit: 0 },
      { id: 'S6', form: 'Loan repaid', filed: '2024-06-01', financial_year: null, lender: 'Sample Bank', amount_inr: 500000 },
      { filed: '2024-06-01' }, null, 'text',
    ],
  }),
  long: () => {
    const filings = [];
    let revenue = 12;
    for (let i = 0; i < 60; i += 1) {
      const y = 1965 + i;
      revenue *= 1 + 0.12 * Math.sin(i * 1.7) + 0.09;
      filings.push({ id: `L${1000 + i * 10}`, form: 'Accounts', filed: `${y + 1}-10-20`, financial_year: fyLabel(y), unit: 'lakhs',
        revenue: +revenue.toFixed(1), profit: +(revenue * 0.1 * Math.sin(i / 2.3)).toFixed(1) });
      for (let j = 0; j < (i % 9 === 4 ? 14 : 1); j += 1) {
        filings.push({ id: `L${1001 + i * 10}-${j}`, form: 'Director joined', filed: `${y}-0${5 + (j % 4)}-15`, financial_year: null,
          name: j % 5 ? `Director ${i + 1}.${j + 1}` : 'Venkatanarasimharajuvaripeta Subrahmanyam Lakshminarayana Iyer' });
      }
    }
    return JSON.stringify({
      company: 'Shri Venkateshwara Agricultural Equipment, Fertilisers, Cold Storage and General Trading Company (Madras and Bangalore) Private Limited',
      note: 'Made up, to show how the page handles a very long history.',
      filings,
    });
  },
};
