import trade from '../data/trade.json'

export { trade }
export const { economies, products, countries, year } = trade
export const economy = (id) => economies.find((e) => e.id === id)
export const product = (id) => products.find((p) => p.id === id)
export const selection = (eco, prod) => trade.selections[`${eco}/${prod}`]
export const supplierOf = (sel, key) => sel.suppliers.find((s) => s.key === key)
export const own = (e) => (e.id === 'uae' ? 'the UAE’s' : `${e.name}’s`)
export const Own = (e) => (e.id === 'uae' ? 'The UAE’s' : `${e.name}’s`)
export const The = (e) => (e.id === 'uae' ? 'The UAE' : e.name)
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** What a map needs to draw one importer's suppliers. */
export const mapGroup = (ecoId, prodId, dashed = false) => {
  const e = economy(ecoId), sel = selection(ecoId, prodId)
  return {
    id: e.id, iso: e.iso, name: e.short, at: countries[e.iso].at, dashed,
    suppliers: sel.suppliers.filter((s) => s.mapped).map((s) => ({ key: s.key, name: s.name, at: countries[s.key].at, share: s.share, valueK: s.valueK })),
  }
}
