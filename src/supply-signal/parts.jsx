import { shadeOf } from '../shared/geo.js'
import { pct, pct1, count } from '../shared/format.js'
import { band } from '../shared/metrics.js'

export function Choice({ label, options, value, onChange, className = '' }) {
  return (
    <div className={`choice ${className}`} role="group" aria-label={label}>
      <span className="choice-label" aria-hidden="true">{label}</span>
      <div className="choice-row">
        {options.map((o) => (
          <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.name}</button>
        ))}
      </div>
    </div>
  )
}

/** Solid for Singapore, hatched for the UAE. Used wherever the two appear together. */
export const Swatch = ({ eco }) => <i className={`swatch ${eco}`} aria-hidden="true" />

/** HHI on a line, with the 1,500 and 2,500 reference marks. */
export function HhiScale({ values, max = 10000 }) {
  return (
    <div className="scale" role="img" aria-label={values.map((v) => `${v.name}: ${count(v.value)}, ${band(v.value).name.toLowerCase()}`).join('. ')}>
      <span className="scale-zone" style={{ left: 0, width: `${(1500 / max) * 100}%` }} />
      <span className="scale-zone" style={{ left: `${(1500 / max) * 100}%`, width: `${(1000 / max) * 100}%` }} />
      <span className="scale-zone" style={{ left: `${(2500 / max) * 100}%`, right: 0 }} />
      {values.map((v) => <span key={v.name} className={`scale-mark ${v.kind ?? ''}`} style={{ left: `${Math.min(100, (v.value / max) * 100)}%` }} />)}
    </div>
  )
}

/** Suppliers as slices of one bar. Everything under `floor` percent is grouped at the end. */
export function ShareStrip({ parts, floor = 2, label, lost }) {
  const big = parts.filter((p) => p.share >= floor || p.key === lost?.key)
  const rest = parts.filter((p) => !big.includes(p) && p.share > 0)
  const restShare = rest.reduce((a, p) => a + p.share, 0)
  const slices = big.filter((p) => p.share > 0.05).map((p) => ({ ...p, fill: shadeOf(p.tone ?? p.share) }))
  if (rest.length) slices.push({ key: 'rest', name: `${rest.length} others`, share: restShare, fill: '#333' })
  if (lost?.share > 0.05) slices.splice(big.findIndex((p) => p.key === lost.key) + (slices.some((s) => s.key === lost.key) ? 1 : 0), 0, { key: 'lost', name: 'Interrupted', share: lost.share, gap: true })
  return (
    <div className="strip" role="img" aria-label={`${label}: ${slices.map((s) => `${s.name} ${pct1(s.share)}`).join(', ')}`}>
      {slices.map((s) => (
        <span key={s.key} className={s.gap ? 'gap' : ''} title={`${s.name}: ${pct(s.share)}`}
          style={{ flexGrow: s.share, background: s.gap ? undefined : s.fill, color: s.gap || ['#333', '#454545', '#626262'].includes(s.fill) ? '#fff' : '#070707' }}>
          {s.share >= 7 && <b>{s.name}</b>}
          {s.share >= 4 && <em>{pct1(s.share)}</em>}
        </span>
      ))}
    </div>
  )
}

export const Arrow = () => <svg className="arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8h10M8.5 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
