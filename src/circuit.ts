// Circuits on a grid: modified nodal analysis, with trapezoidal companion models for C and L (no numerical damping).

export type Kind = 'wire' | 'cell' | 'resistor' | 'capacitor' | 'inductor' | 'switch' | 'ammeter' | 'voltmeter'
export type Dot = [number, number]
/** value: EMF (V), resistance (Ω), capacitance (µF) or inductance (H). A cell's + terminal is at b. */
export type Part = { id: string; kind: Kind; a: Dot; b: Dot; value: number; r: number; v0: number; closed: boolean }
export type Circuit = { v: 1; parts: Part[] }

export const COLS = 20, ROWS = 12
export const KINDS: Record<Kind, { label: string; letter: string; value: number; unit: string; min: number; max: number }> = {
  wire: { label: 'Wire', letter: 'W', value: 0, unit: '', min: 0, max: 0 },
  cell: { label: 'Cell', letter: 'ε', value: 12, unit: 'V', min: -1000, max: 1000 },
  resistor: { label: 'Resistor', letter: 'R', value: 10, unit: 'Ω', min: 0.01, max: 1e7 },
  capacitor: { label: 'Capacitor', letter: 'C', value: 100, unit: 'µF', min: 0.001, max: 1e6 },
  inductor: { label: 'Inductor', letter: 'L', value: 1, unit: 'H', min: 1e-6, max: 1000 },
  switch: { label: 'Switch', letter: 'S', value: 0, unit: '', min: 0, max: 0 },
  ammeter: { label: 'Ammeter', letter: 'A', value: 0, unit: '', min: 0, max: 0 },
  voltmeter: { label: 'Voltmeter', letter: 'V', value: 0, unit: '', min: 0, max: 0 },
}

let count = 0
export const newPart = (kind: Kind, a: Dot, b: Dot, o: Partial<Part> = {}): Part =>
  ({ id: `p${Date.now().toString(36)}${count++}`, kind, a, b, value: KINDS[kind].value, r: 0, v0: 0, closed: true, ...o })

export const nameOf = (c: Circuit, p: Part) => `${KINDS[p.kind].letter}${c.parts.filter(q => q.kind === p.kind).indexOf(p) + 1}`

const TINY = 1e-6 // ohms in a wire, and the least internal resistance of a cell
const SHORT = 1e4 // amps beyond which something is shorted

const key = (d: Dot) => `${d[0]},${d[1]}`
const conducts = (p: Part) => p.kind === 'wire' || p.kind === 'ammeter' || (p.kind === 'switch' && p.closed)

/** LU factorisation with partial pivoting; returns a solver for one right-hand side */
function factor(A: number[][]) {
  const n = A.length
  const order = A.map((_, i) => i)
  for (let k = 0; k < n; k++) {
    let best = k
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[best][k])) best = i
    ;[A[k], A[best]] = [A[best], A[k]]
    ;[order[k], order[best]] = [order[best], order[k]]
    for (let i = k + 1; i < n; i++) {
      if (!A[i][k]) continue
      A[i][k] /= A[k][k]
      for (let j = k + 1; j < n; j++) A[i][j] -= A[i][k] * A[k][j]
    }
  }
  return (b: number[]) => {
    const x = order.map(i => b[i])
    for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) x[i] -= A[i][j] * x[j]
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j < n; j++) x[i] -= A[i][j] * x[j]
      x[i] /= A[i][i]
    }
    return x
  }
}

/** how long to follow the circuit, and in how many steps */
function span(c: Circuit) {
  const R = c.parts.reduce((s, p) => s + (p.kind === 'resistor' ? p.value : p.kind === 'cell' ? p.r : 0), 0)
  const C = c.parts.filter(p => p.kind === 'capacitor').map(p => p.value * 1e-6)
  const L = c.parts.filter(p => p.kind === 'inductor').map(p => p.value)
  const times = [
    ...(R > 0 ? C.map(x => R * x) : []),
    ...(R > 0 ? L.map(x => x / R) : []),
    ...C.flatMap(x => L.map(y => 2 * Math.PI * Math.sqrt(x * y))),
  ]
  if (!C.length && !L.length) return { duration: 0, steps: 0 }
  const slow = times.length ? Math.max(...times) : 1
  const fast = times.length ? Math.min(...times) : 1
  return { duration: 5 * slow, steps: Math.min(20000, Math.max(2000, Math.ceil((200 * slow) / fast))) }
}

/** v = potential at a minus potential at b; i = current through the part from a to b */
export type Trace = { v: number[]; i: number[] }
export type Solution = { duration: number; dt: number; traces: Record<string, Trace>; problem: string }

export function solve(c: Circuit): Solution {
  const index = new Map<string, number>()
  for (const p of c.parts) for (const d of [p.a, p.b]) if (!index.has(key(d))) index.set(key(d), index.size)
  const n = index.size
  const ends = c.parts.map(p => [index.get(key(p.a))!, index.get(key(p.b))!])
  const { duration, steps } = span(c)
  const dt = steps ? duration / steps : 0
  const traces: Record<string, Trace> = Object.fromEntries(c.parts.map(p => [p.id, { v: [], i: [] }]))
  let problem = ''
  if (!n) return { duration, dt, traces, problem }

  /** the matrix for one phase: capacitors are sources at the first instant, conductances afterwards */
  const build = (start: boolean) => {
    const branch = c.parts.map(p => p.kind === 'cell' || (start && p.kind === 'capacitor'))
    let size = n
    const row = branch.map(b => (b ? size++ : -1))
    const A = Array.from({ length: size }, () => new Array<number>(size).fill(0))
    // each separate piece gets one node earthed: no current flows there, and its potentials become definite
    const piece = Array.from({ length: n }, (_, i) => i)
    const root = (i: number): number => (piece[i] === i ? i : (piece[i] = root(piece[i])))
    c.parts.forEach((p, k) => {
      if (branch[k] || conducts(p) || p.kind === 'resistor' || p.kind === 'capacitor' || (p.kind === 'inductor' && !start))
        piece[root(ends[k][0])] = root(ends[k][1])
    })
    for (let i = 0; i < n; i++) if (root(i) === i) A[i][i] += 1
    const conductance = (a: number, b: number, g: number) => {
      A[a][a] += g; A[b][b] += g; A[a][b] -= g; A[b][a] -= g
    }
    c.parts.forEach((p, k) => {
      const [a, b] = ends[k]
      if (branch[k]) {
        // the branch current leaves node a and enters node b
        const j = row[k]
        A[a][j] += 1; A[b][j] -= 1
        if (p.kind === 'cell') { A[j][b] += 1; A[j][a] -= 1; A[j][j] += Math.max(p.r, TINY) }
        else { A[j][a] += 1; A[j][b] -= 1; A[j][j] -= TINY }
      } else if (conducts(p)) conductance(a, b, 1 / TINY)
      else if (p.kind === 'resistor') conductance(a, b, 1 / p.value)
      else if (p.kind === 'capacitor') conductance(a, b, (2 * p.value * 1e-6) / dt)
      else if (p.kind === 'inductor' && !start) conductance(a, b, dt / (2 * p.value))
    })
    return { solve: factor(A), row, size }
  }

  const record = (x: number[], row: number[], current: (p: Part, v: number, k: number) => number) => {
    c.parts.forEach((p, k) => {
      const v = x[ends[k][0]] - x[ends[k][1]]
      const i = row[k] >= 0 ? x[row[k]]
        : conducts(p) ? v / TINY
          : p.kind === 'resistor' ? v / p.value
            : p.kind === 'capacitor' || p.kind === 'inductor' ? current(p, v, k) : 0
      traces[p.id].v.push(v)
      traces[p.id].i.push(i)
      if (!(Math.abs(i) < SHORT)) problem = 'Short circuit: some current has almost nothing to limit it. Add resistance in that loop.'
    })
  }

  const first = build(true)
  const rhs = new Array<number>(first.size).fill(0)
  c.parts.forEach((p, k) => { if (first.row[k] >= 0) rhs[first.row[k]] = p.kind === 'cell' ? p.value : p.v0 })
  record(first.solve(rhs), first.row, () => 0)

  if (steps && !problem) {
    const next = build(false)
    for (let s = 1; s <= steps; s++) {
      const b = new Array<number>(next.size).fill(0)
      const history = c.parts.map((p, k) => {
        const [a, z] = ends[k]
        const v = traces[p.id].v[s - 1], i = traces[p.id].i[s - 1]
        if (p.kind === 'cell') b[next.row[k]] = p.value
        if (p.kind === 'capacitor') {
          const h = ((2 * p.value * 1e-6) / dt) * v + i
          b[a] += h; b[z] -= h
          return h
        }
        if (p.kind === 'inductor') {
          const h = i + (dt / (2 * p.value)) * v
          b[a] -= h; b[z] += h
          return h
        }
        return 0
      })
      record(next.solve(b), next.row, (p, v, k) =>
        p.kind === 'capacitor' ? ((2 * p.value * 1e-6) / dt) * v - history[k] : (dt / (2 * p.value)) * v + history[k])
      if (problem) break
    }
  }
  return { duration: problem ? 0 : duration, dt, traces, problem }
}

export type Term = { sign: number; math: string }
const ELEMENT = new Set<Kind>(['cell', 'resistor', 'capacitor', 'inductor'])

const sub = (name: string) => `_{${name.slice(1)}}`

/** Kirchhoff's two laws in symbols, at step s: a line per junction and per independent loop */
export function laws(c: Circuit, sol: Solution, s: number) {
  const parent = new Map<string, string>()
  const find = (k: string): string => {
    const p = parent.get(k) ?? k
    if (p === k) return k
    const root = find(p)
    parent.set(k, root)
    return root
  }
  for (const p of c.parts) {
    if (!conducts(p)) continue
    const a = find(key(p.a)), b = find(key(p.b))
    if (a !== b) parent.set(a, b)
  }
  const elements = c.parts.filter(p => ELEMENT.has(p.kind)).map(p => ({
    p, a: find(key(p.a)), b: find(key(p.b)), name: nameOf(c, p), i: sol.traces[p.id].i[s] ?? 0, v: sol.traces[p.id].v[s] ?? 0,
  }))
  const amp = (name: string) => `I_{${name}}`

  const junctions: string[] = []
  for (const node of new Set(elements.flatMap(e => [e.a, e.b]))) {
    const here = elements.filter(e => (e.a === node) !== (e.b === node))
    if (here.length < 3) continue
    const into = (e: (typeof here)[number]) => (e.b === node ? e.i : -e.i)
    const list = (es: typeof here) => es.map(e => amp(e.name)).join(' + ') || '0'
    junctions.push(`${list(here.filter(e => into(e) > 1e-9))} = ${list(here.filter(e => into(e) < -1e-9))}`)
  }

  // spanning forest; every element left over closes one independent loop
  type Edge = (typeof elements)[number]
  const up = new Map<string, { e: Edge; to: string } | null>()
  const used = new Set<Edge>()
  for (const start of elements.map(e => e.a)) {
    if (up.has(start)) continue
    up.set(start, null)
    const queue = [start]
    while (queue.length) {
      const node = queue.shift()!
      for (const e of elements) {
        const other = e.a === node ? e.b : e.b === node ? e.a : null
        if (other === null || up.has(other)) continue
        up.set(other, { e, to: node })
        used.add(e)
        queue.push(other)
      }
    }
  }
  const toRoot = (node: string) => {
    const path: { e: Edge; from: string }[] = []
    for (let k = node; up.get(k); k = up.get(k)!.to) path.push({ e: up.get(k)!.e, from: k })
    return path
  }

  const loops = elements.filter(e => !used.has(e)).map(chord => {
    const down = toRoot(chord.b), back = toRoot(chord.a)
    while (down.length && back.length && down[down.length - 1].e === back[back.length - 1].e) { down.pop(); back.pop() }
    // go a → b through the chord, up the tree from b, then down to a again
    const walk = [
      { e: chord, forward: true },
      ...down.map(({ e, from }) => ({ e, forward: e.a === from })),
      ...back.reverse().map(({ e, from }) => ({ e, forward: e.b === from })),
    ]
    const terms: Term[] = walk.flatMap(({ e, forward }) => {
      const dir = forward ? 1 : -1
      if (e.p.kind === 'cell')
        return [{ sign: dir, math: `ε${sub(e.name)}` }, ...(e.p.r ? [{ sign: -dir * Math.sign(e.i || 1), math: `${amp(e.name)} r${sub(e.name)}` }] : [])]
      const sign = -dir * Math.sign(e.v || 1)
      if (e.p.kind === 'resistor') return [{ sign, math: `${amp(e.name)} R${sub(e.name)}` }]
      if (e.p.kind === 'capacitor') return [{ sign, math: `[q${sub(e.name)}|C${sub(e.name)}]` }]
      return [{ sign, math: `L${sub(e.name)} [d ${amp(e.name)}|d t]` }]
    })
    return terms.map((t, i) => `${t.sign < 0 ? '−' : i ? '+' : ''} ${t.math}`).join(' ') + ' = 0'
  })
  return { junctions, loops }
}

// ---- files and examples ----

const dot = (d: unknown): Dot => {
  if (!Array.isArray(d) || d.length !== 2 || !d.every(v => Number.isInteger(v))) throw new Error('bad position')
  const [x, y] = d as Dot
  if (x < 0 || x > COLS || y < 0 || y > ROWS) throw new Error('position off the board')
  return [x, y]
}
const num = (v: unknown, lo: number, hi: number, what: string) => {
  if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw new Error(`bad ${what}`)
  return v
}

export function parseCircuit(text: string): Circuit {
  const raw = JSON.parse(text) as { v?: unknown; parts?: unknown }
  if (raw?.v !== 1 || !Array.isArray(raw.parts) || raw.parts.length > 80) throw new Error('not an Axion circuit (or more than 80 parts)')
  const ids = new Set<string>()
  const parts = (raw.parts as Part[]).map(p => {
    if (!Object.hasOwn(KINDS, p?.kind)) throw new Error('unknown part')
    if (typeof p.id !== 'string' || ids.has(p.id)) throw new Error('bad id')
    ids.add(p.id)
    const a = dot(p.a), b = dot(p.b)
    if (key(a) === key(b)) throw new Error('a part needs two different ends')
    const k = KINDS[p.kind]
    return { id: p.id, kind: p.kind, a, b, value: num(p.value, k.min, k.max, k.label), r: num(p.r, 0, 1e6, 'internal resistance'), v0: num(p.v0, -1000, 1000, 'charge voltage'), closed: p.closed === true }
  })
  return { v: 1, parts }
}

const circuit = (...parts: Part[]): Circuit => ({ v: 1, parts })
const w = (a: Dot, b: Dot) => newPart('wire', a, b)

export const EXAMPLES: Record<string, () => Circuit> = {
  'Series and parallel': () => circuit(
    newPart('cell', [4, 9], [4, 3], { r: 1 }), newPart('resistor', [4, 3], [9, 3], { value: 3 }),
    newPart('resistor', [9, 3], [14, 3], { value: 6 }), newPart('resistor', [9, 6], [14, 6], { value: 12 }),
    w([9, 3], [9, 6]), w([14, 3], [14, 6]), w([14, 6], [14, 9]), w([14, 9], [4, 9]),
  ),
  'Two cells (Kirchhoff)': () => circuit(
    newPart('cell', [4, 8], [4, 3], { value: 10 }), newPart('resistor', [4, 3], [9, 3], { value: 2 }),
    newPart('resistor', [9, 3], [9, 8], { value: 4 }), newPart('resistor', [9, 3], [14, 3], { value: 1 }),
    newPart('cell', [14, 8], [14, 3], { value: 4 }), w([4, 8], [9, 8]), w([9, 8], [14, 8]),
  ),
  'Wheatstone / metre bridge': () => circuit(
    newPart('resistor', [5, 5], [9, 2], { value: 10 }), newPart('resistor', [9, 2], [13, 5], { value: 20 }),
    newPart('resistor', [5, 5], [9, 8], { value: 30 }), newPart('resistor', [9, 8], [13, 5], { value: 60 }),
    newPart('ammeter', [9, 2], [9, 8]), newPart('cell', [5, 10], [13, 10], { value: 6, r: 1 }),
    w([5, 5], [5, 10]), w([13, 5], [13, 10]),
  ),
  'RC charging': () => circuit(
    newPart('cell', [4, 8], [4, 3]), newPart('resistor', [4, 3], [10, 3], { value: 1000 }),
    newPart('capacitor', [10, 3], [10, 8], { value: 1000 }), w([10, 8], [4, 8]),
    newPart('voltmeter', [13, 3], [13, 8]), w([10, 3], [13, 3]), w([10, 8], [13, 8]),
  ),
  'LR growth': () => circuit(
    newPart('cell', [4, 8], [4, 3]), newPart('resistor', [4, 3], [10, 3], { value: 4 }),
    newPart('inductor', [10, 3], [10, 8], { value: 2 }), w([10, 8], [4, 8]),
  ),
  'LC oscillation': () => circuit(
    newPart('capacitor', [6, 8], [6, 3], { value: 1000, v0: 10 }), newPart('inductor', [12, 3], [12, 8], { value: 1 }),
    w([6, 3], [12, 3]), w([12, 8], [6, 8]),
  ),
}
