// The wall is a map: 18 columns of 20 degrees, 14 rows of 10. This works out which drawer each project gets.
export const COLS = 18, ROWS = 14, STEP = 360 / COLS, TALL = 10, NORTH = 80

const mod = (n, m) => ((n % m) + m) % m
/** The shortest way round, in columns. */
export const wrap = (c) => mod(c + COLS / 2, COLS) - COLS / 2

const cellAt = ([lon, lat]) => Math.min(ROWS - 1, Math.max(0, Math.floor((NORTH - lat) / TALL))) * COLS + mod(Math.floor((lon + 180) / STEP), COLS)
const apart = (a, b) => Math.hypot(wrap((a % COLS) - (b % COLS)) * 2, Math.floor(a / COLS) - Math.floor(b / COLS))

/** One drawer per project, at its `place` or as near to it as there is room. A project without one is spread out along the wall. */
export function fileAll(projects) {
  const taken = []
  projects.forEach((p, i) => {
    const want = cellAt(p.place ?? [54 + i * 47, 24 - (i % 4) * 17])
    // Neighbours are kept a drawer apart where possible, so names never run together.
    const free = [...Array(COLS * ROWS).keys()].filter((c) => !taken.includes(c)), roomy = free.filter((c) => taken.every((t) => apart(c, t) > 1.5))
    taken.push((roomy.length ? roomy : free).sort((a, b) => apart(a, want) - apart(b, want) || a - b)[0])
  })
  return taken
}

const side = (n, plus, minus) => `${Math.abs(n)}°${n > 0 ? plus : n < 0 ? minus : ''}`
/** A drawer's place on the map, by its middle. */
export const nameOf = (cell) => `${side(NORTH - (Math.floor(cell / COLS) + 0.5) * TALL, 'N', 'S')}, ${side((cell % COLS + 0.5) * STEP - 180, 'E', 'W')}`
