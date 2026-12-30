# Company story

Turns a company's raw filings into a story a business owner can read in a minute.
Built for the FileSure take-home project. The example company is made up.

## Run it

No build step and nothing to install.

```
npm start    # opens a local server on http://localhost:8080 (uses Python 3)
npm test     # needs Node 20 or newer
```

## How the parts connect

```
filings.json → parse.js → clean.js → story.js → render.js + chart.js → page
               read it    find and    write      show it
               safely     fix         sentences
```

| File | Its one job |
|---|---|
| `src/parse.js` | Text in, safe rows out. Handles empty, broken and very big files. |
| `src/clean.js` | Finds problems in the data, fixes what is safe to fix, and records every one. |
| `src/story.js` | Turns clean rows into plain sentences. |
| `src/render.js`, `src/chart.js` | Put the story on the page. They never change a figure. |
| `src/format.js` | Rupees, lakh, crore and dates in words. |
| `src/samples.js` | Hard cases you can open from the page. |
| `src/main.js` | Runs the steps in order. |

No rule names a company or a filing number, so the same code reads another company's file.

## One example, from input to result

Filing S1239 says sales for 2023-24 were `8.91` with the unit `lakhs`.

1. `parse.js` accepts the row.
2. `clean.js` changes it to rupees: ₹8.91 lakh. The years beside it are ₹6.38 crore and ₹11.25 crore, more than 10 times bigger.
3. It tries the other units. Crore gives ₹8.91 crore, which fits. Profit is 8.6% of sales, and it is 8.5% and 9.1% in the years beside it, so it does not look like a real bad year. It keeps the filed figure too, and records what it did.
4. `chart.js` draws ₹8.91 crore with stripes and a star. "As first filed" shows the original.

## Problems found in the example

| Problem | What the page does |
|---|---|
| Loan repaid (June 2019) before it was registered (January 2020) | Does not guess. Keeps the repayment outside the timeline. |
| No accounts for 2020-21 | Leaves the year blank. |
| Six annual returns missing | Shows shareholders only for years that have a return. |
| 2023-24 accounts in the wrong unit | Reads lakh as crore, and marks it. |
| 2021-22 accounts filed twice | Uses the revised version. |
| S1081 listed twice | Counts it once. |
| Rupees, lakhs and crores mixed | Changes everything to rupees first. |
| One date written as 29/10/2019 | Reads the day first. |
| 2019-20 accounts filed in January 2021 | Only notes it. The [yearly meeting date was extended to 31 December 2020](https://www.scconline.com/blog/post/2020/09/09/mca-timeline-for-holding-annual-general-meeting-extended-till-december-31st-from-september-30th/) that year. |

## Limits

- The wrong-unit rule needs at least two other years to compare with.
- The wrong-unit rule leaves a real shutdown alone, because its profit share is not normal. A real collapse that keeps a normal profit share would still be changed by mistake. That is why every correction is marked and the filed figure is kept.
- The filings do not say why something happened, so the page does not either.
- It knows the form names in the example file. Any other form is shown by its own name.

## Design

One colour field (FileSure’s lavender, turned up), one ink and one red for trouble. The chart runs edge to edge because it is the story. Each problem opens with the evidence itself, then the explanation.

Fonts: Archivo and Geist, both under the Open Font License (`fonts/OFL.txt`).
