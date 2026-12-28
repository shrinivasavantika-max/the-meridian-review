// Supplier names exactly as written in the source file -> display name + ISO 3166-1 numeric id.
// The id is what joins a supplier to its shape in the world-atlas (Natural Earth) boundaries.
const plain = `Albania 008|Algeria 012|Argentina 032|Australia 036|Austria 040|Azerbaijan 031|Bahrain 048|Bangladesh 050|Belarus 112|Belgium 056|Brazil 076|Bulgaria 100|Cambodia 116|Cameroon 120|Canada 124|China 156|Czech Republic 203|Denmark 208|Estonia 233|Fiji 242|Finland 246|France 250|Georgia 268|Germany 276|Ghana 288|Greece 300|Hungary 348|Iceland 352|India 356|Indonesia 360|Ireland 372|Israel 376|Italy 380|Japan 392|Jordan 400|Kazakhstan 398|Kenya 404|Kuwait 414|Lebanon 422|Lithuania 440|Malaysia 458|Mauritania 478|Mexico 484|Myanmar 104|Nepal 524|Netherlands 528|New Zealand 554|Nigeria 566|Oman 512|Pakistan 586|Papua New Guinea 598|Paraguay 600|Peru 604|Philippines 608|Poland 616|Portugal 620|Qatar 634|Romania 642|Saudi Arabia 682|Singapore 702|Slovenia 705|Solomon Islands 090|Somalia 706|South Africa 710|South Sudan 728|Spain 724|Sri Lanka 144|Sudan 729|Sweden 752|Switzerland 756|Thailand 764|Tunisia 788|Turkey 792|Uganda 800|Ukraine 804|United Arab Emirates 784|United Kingdom 826|United States 840|Uruguay 858|Uzbekistan 860|Vietnam 704|Yemen 887|Zimbabwe 716`

export const COUNTRIES = Object.fromEntries(
  plain.split('|').map((s) => [s.slice(0, -4), { name: s.slice(0, -4), id: s.slice(-3) }]),
)

// Names that were standardised.
Object.assign(COUNTRIES, {
  'Egypt, Arab Rep.': { name: 'Egypt', id: '818' },
  'Ethiopia(excludes Eritrea)': { name: 'Ethiopia', id: '231' },
  'Hong Kong, China': { name: 'Hong Kong', id: '344' },
  'Iran, Islamic Rep.': { name: 'Iran', id: '364' },
  'Korea, Rep.': { name: 'South Korea', id: '410' },
  'Russian Federation': { name: 'Russia', id: '643' },
  'Serbia, FR(Serbia/Montenegro)': { name: 'Serbia', id: '688' },
  'Slovak Republic': { name: 'Slovakia', id: '703' },
  'Syrian Arab Republic': { name: 'Syria', id: '760' },
})

// Not a single country, so never guessed onto the map.
export const UNMAPPED = {
  'Other Asia, nes': 'A catch-all for Asian partners not elsewhere specified. The file does not say which places it covers.',
  Unspecified: 'The file records no partner country for this trade.',
}
