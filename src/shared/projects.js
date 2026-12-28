// Every project on the site. Add one here and it gets a tab, a card on the home page and a search result.
// `path` is its folder, `tools` are the pages inside it, and `place` is the [longitude, latitude] whose drawer it is kept in.
export const projects = [
  {
    id: 'supply-signal',
    name: 'Supply Signal',
    line: 'Mapping the hidden dependencies behind essential food imports.',
    path: 'supply-signal/',
    place: [54, 24],
    tools: [
      { name: 'Map', query: '?view=map', note: 'Every supplier, on a map or globe' },
      { name: 'Compare', query: '?view=compare', note: 'Singapore and the UAE side by side' },
      { name: 'Disruption', query: '?view=disruption', note: 'A hypothetical cut to one supplier' },
      { name: 'Method', query: '?view=method', note: 'How it works, and its limits' },
    ],
  },
]
