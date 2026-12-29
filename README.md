# The Meridian Review

Independent student research into how economies depend on one another.

## Supply Signal

*Mapping the hidden dependencies behind essential food imports.*

The first project asks: **how vulnerable are Singapore and the UAE to disruptions in the countries they depend on for essential food imports?** It covers rice, wheat, maize, dairy (whole milk powder) and palm oil, for 2023.

- **Map**: every supplier, drawn to the size of its share, on a flat map or a globe
- **Compare**: Singapore and the UAE side by side for each food
- **Disruption**: a hypothetical cut to any one supplier
- **Method**: how it is worked out, its limits, and every data problem found

## Run it

Needs [Node.js](https://nodejs.org) 22 or newer. No API keys.

```bash
npm install
npm run dev
```

`npm test` checks the figures against the source rows. `npm run build` writes the finished site to `dist/`.

## Add a project

1. Make a folder with its own `index.html`, like `supply-signal/`.
2. Add that page to `input` in `vite.config.js`.
3. Add an entry to `src/shared/projects.js`. That gives it a tab, a labelled drawer on the wall and search results. `place` is the longitude and latitude it is filed under. If that drawer is taken it gets the nearest free one.
4. Optional: draw its sheets in `src/home/sheets.js` and add a headline result and route lines in `src/home/content.js`. Without these it gets plain titled sheets.

## Add a research paper

1. Put the PDF in `public/papers/`.
2. Add an entry to the list in `src/shared/papers.js`. The comment at the top shows what goes in it.

## Data

| File | What it is |
| --- | --- |
| `data/source/rows-as-written.csv` | All 365 rows from the source file, errors included, with page numbers |
| `data/source/world-totals.csv` | The World totals given in the source file |
| `data/source/hhi-as-written.csv` | The source file's own HHI table, used only as a cross-check |
| `data/clean/suppliers-2023.csv` | Cleaned data with recalculated shares |

`scripts/build-data.mjs` turns the first three into the last one and into the dataset the site reads. The figures come from the World Bank's [World Integrated Trade Solution (WITS)](https://wits.worldbank.org/Default.aspx?lang=en).

Country shapes are from [Natural Earth](https://www.naturalearthdata.com) through [world-atlas](https://github.com/topojson/world-atlas).
