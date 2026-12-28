// The sums behind every figure on the site. Shares are always 0-100, never 0-1.

/** Herfindahl-Hirschman Index: every supplier's percentage share, squared, then added up. */
export const hhi = (shares) => shares.reduce((a, s) => a + s * s, 0)

export const BANDS = [
  { max: 1500, name: 'Relatively unconcentrated' },
  { max: 2500, name: 'Moderately concentrated' },
  { max: Infinity, name: 'Highly concentrated' },
]
/** Below 1,500 / 1,500 to 2,500 / above 2,500. */
export const band = (h) => (h < 1500 ? BANDS[0] : h <= 2500 ? BANDS[1] : BANDS[2])

/**
 * What a hypothetical cut to one supplier would touch.
 * `percent` is how much of that supplier's trade stops (0-100). Whatever is left is
 * rescaled to 100% so the new concentration can be compared with the old one.
 */
export function disrupt(selection, key, percent) {
  const cut = Math.min(100, Math.max(0, percent)) / 100
  const hit = selection.suppliers.find((s) => s.key === key)
  const lostShare = hit.share * cut
  const lostK = hit.valueK * cut
  const left = selection.suppliers.map((s) => ({ ...s, kept: s === hit ? s.share * (1 - cut) : s.share }))
  const leftTotal = left.reduce((a, s) => a + s.kept, 0)
  const after = left.map((s) => ({ ...s, after: leftTotal > 0 ? (s.kept / leftTotal) * 100 : 0 }))
  return {
    hit, lostShare, lostK,
    othersShare: selection.shareSum - hit.share,
    arrivingShare: leftTotal,
    arrivingK: selection.totalK - lostK,
    hhiBefore: selection.hhi,
    hhiAfter: hhi(after.map((s) => s.after)),
    after,
  }
}
