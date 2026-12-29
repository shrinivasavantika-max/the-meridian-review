import { count, pct, thousands } from '../shared/format.js'
import { economies, products, selection, trade, year } from './model.js'
import { ShareStrip } from './parts.jsx'

const q = trade.quality
const equal = (n) => Array.from({ length: n }, (_, i) => ({ key: `s${i}`, name: '', share: 100 / n }))
const eco = (name) => (name === 'Singapore' ? 'Singapore' : 'UAE')
const SHEET = 'https://docs.google.com/spreadsheets/d/1w9ULzwdlpxfARh4urfml6r9Q54xTDk-xX53bwtvgTPI/edit?usp=sharing'
const WITS = 'https://wits.worldbank.org/Default.aspx?lang=en'

export default function MethodView() {
  return (
    <div className="method">
      <article>
        <h2>How Supply Signal works</h2>

        <section id="question"><h3>The question</h3>
          <p className="first">How vulnerable are Singapore and the UAE to disruptions in the countries they depend on for essential food imports?</p>
          <p>This project answers one part of that. It measures who the suppliers are and how heavily imports lean on a few of them.</p>
        </section>

        <section id="data"><h3>The data</h3>
          <p>Every figure is for <b>{year}</b>. It should not be read as current trade.</p>
          <p>The numbers come from <a href={WITS}>World Integrated Trade Solution (WITS)</a>, the World Bank’s trade database. They fill {count(q.rows)} rows listing what each economy imported, from whom, and what it was worth.</p>
          <p>Trade value is in thousands of US dollars. Nothing has been estimated or filled in.</p>
        </section>

        <section id="foods"><h3>Foods and HS codes</h3>
          <p>Customs offices worldwide label goods with Harmonized System (HS) codes. These are the ones used here.</p>
          <div className="scroll" tabIndex={0} role="region" aria-label="HS code table, scrollable"><table>
            <thead><tr><th scope="col">Food</th><th scope="col">HS code</th><th scope="col">What it covers</th>{economies.map((e) => <th key={e.id} scope="col" className="num">{e.short} (1000 USD)</th>)}</tr></thead>
            <tbody>{products.flatMap((p) => p.codes.map((c, i) => <tr key={c.code} className={i ? 'cont' : ''}><th scope="row">{i ? <span className="sr">{p.name}</span> : p.name}</th><td>{c.code}</td><td>{c.label}</td>{economies.map((e) => <td key={e.id} className="num">{thousands(selection(e.id, p.id).codes[i].totalK)}</td>)}</tr>))}</tbody>
          </table></div>
          <p><b>“Dairy” here means one product:</b> unsweetened milk powder with more than 1.5% fat. Fresh milk, cheese, butter and skimmed powder are not in the data.</p>
        </section>

        <section id="shares"><h3>Working out shares</h3>
          <p className="equation" role="math" aria-label="Share equals the supplier's trade value divided by the economy's total imports of that food, times 100">
            <span>Share (%) =</span>
            <span className="over"><span>Supplier’s trade value</span><span>Total imports of that food</span></span>
            <span>× 100</span>
          </p>
        </section>

        <section id="hhi"><h3>Working out HHI</h3>
          <p>The Herfindahl-Hirschman Index (HHI) turns a list of shares into one number. Square each supplier’s percentage share, then add them all up. Squaring makes big suppliers count for much more than small ones.</p>
          <div className="examples">{[[10, '1,000'], [4, '2,500'], [2, '5,000'], [1, '10,000']].map(([n, h]) => <div key={n}><ShareStrip parts={equal(n).map((s) => ({ ...s, tone: 25 }))} label={`${n} equal suppliers`} /><p><span>{n === 1 ? 'One supplier' : `${n} equal suppliers`}</span><b>{h}</b></p></div>)}</div>
          <ul className="bands"><li><b>Below 1,500</b> relatively unconcentrated</li><li><b>1,500 to 2,500</b> moderately concentrated</li><li><b>Above 2,500</b> highly concentrated</li></ul>
          <p>These bands are general concentration benchmarks. They were not designed to classify food security. HHI here is worked out from the full trade values, never from rounded percentages.</p>
        </section>

        <section id="limits"><h3>What it cannot tell you</h3>
          <p>A high HHI means imports come from fewer suppliers. It does not, by itself, show that an economy is food insecure.</p>
          <ol className="limits">
            <li><b>Partners are not always producers.</b> The supplier is the trading partner on record, which may not be where the food was grown. Re-exports and trading hubs can change the picture. Singapore and the UAE even appear as suppliers to each other.</li>
            <li><b>Concentration is one part of vulnerability.</b> A few reliable suppliers may be safer than many unreliable ones.</li>
            <li><b>Much is not counted.</b> Home production, strategic reserves, inventories, transport routes, substitutes and trade agreements are not in this data.</li>
            <li><b>It is a snapshot of {year}.</b> Trade shifts with harvests, prices and politics.</li>
          </ol>
        </section>

        <section id="quality"><h3>Data quality</h3>
          <p>All {count(q.rows)} rows were checked and all are used. These are some things to know about them.</p>
          <dl className="issues">
            <div><dt>Tiny gaps between totals and suppliers</dt><dd>Suppliers never add up to more than {q.maxGapK.toFixed(2)} (1000 USD), about ${Math.round(q.maxGapK * 1000)}, away from the World total. This is rounding.</dd></div>
            <div><dt>Suppliers that are not one country</dt><dd>{q.unmapped.length} rows cannot be placed on the map: {q.unmapped.map((u) => `${u.supplier} (${eco(u.economy)}, HS ${u.hs}, ${pct(u.share)})`).join('; ')}. They count in every total and are listed under the map.</dd></div>
            <div><dt>Missing quantities</dt><dd>{q.missingQty.length} rows have no weight: {q.missingQty.map((m) => `${m.supplier} (${eco(m.economy)}, HS ${m.hs})`).join('; ')}. Shown as “not in file”. Shares are unaffected.</dd></div>
            <div><dt>Trade recorded at 0.00</dt><dd>{q.zeroValue.length} rows have a weight or an entry but a value that rounds to zero. They stay in the tables and are striped on the map, but are not counted as supplier countries unless another HS code gives them a value.</dd></div>
            <div><dt>Rounded weights</dt><dd>{q.roundedQty} large quantities are given to three significant figures (for example 5.53E+08). They are shown as written, so the last digits are not exact.</dd></div>
            <div><dt>Names standardised</dt><dd>{q.renamed.map((r) => `“${r.written}” is shown as ${r.name}`).join('; ')}. The Serbia label is an old one that also covered Montenegro. The file does not split the two.</dd></div>
            <div><dt>Dairy codes missing a zero</dt><dd>HS 040221 is written as 40221, which is what spreadsheets do to a leading zero.</dd></div>
          </dl>
        </section>

        <section id="download"><h3>Download the data</h3>
          <ul className="files">
            <li><a href={SHEET} target="_blank" rel="noreferrer"><b>Our spreadsheet</b><span>The data behind Supply Signal, in Google Sheets</span></a></li>
            <li><a href={WITS} target="_blank" rel="noreferrer"><b>World Integrated Trade Solution (WITS)</b><span>The World Bank database all of our data came from</span></a></li>
          </ul>
        </section>
      </article>
    </div>
  )
}
