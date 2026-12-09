// Circuits on a grid: modified nodal analysis, with trapezoidal companion models for C and L (no numerical damping).

export type Kind = 'wire' | 'cell' | 'ac' | 'resistor' | 'rheostat' | 'bulb' | 'diode' | 'capacitor' | 'inductor' | 'switch' | 'spdt' | 'ammeter' | 'voltmeter' | 'galvanometer' | 'ground'
export type Dot = [number, number]
/**
 * value: EMF or peak EMF (V), resistance (Ω; a rheostat's maximum), capacitance (µF), inductance (H) or a diode's threshold (V).
 * set: a second setting: AC frequency (Hz), bulb rated power (W) or rheostat slider (0 to 1). A source's + terminal is at b.
 * A two-way switch (spdt) has its common terminal at a and throws at b and c; closed means a is joined to b, else to c.
 */
export type Part = { id: string; kind: Kind; a: Dot; b: Dot; c?: Dot; value: number; r: number; v0: number; closed: boolean; set: number }
export type Circuit = { v: 1; parts: Part[] }

export const COLS = 20, ROWS = 12
type Setting = { label: string; unit: string; value: number; min: number; max: number }
export const KINDS: Record<Kind, { label: string; letter: string; value: number; unit: string; min: number; max: number; set?: Setting }> = {
  wire: { label: 'Wire', letter: 'W', value: 0, unit: '', min: 0, max: 0 },
  cell: { label: 'Cell', letter: 'ε', value: 12, unit: 'V', min: -1000, max: 1000 },
  ac: { label: 'AC source', letter: 'e', value: 10, unit: 'V', min: 0, max: 1000, set: { label: 'frequency', unit: 'Hz', value: 50, min: 0.01, max: 1e5 } },
  resistor: { label: 'Resistor', letter: 'R', value: 10, unit: 'Ω', min: 0.01, max: 1e7 },
  rheostat: { label: 'Rheostat', letter: 'H', value: 100, unit: 'Ω', min: 0.01, max: 1e7, set: { label: 'slider', unit: '', value: 0.5, min: 0, max: 1 } },
  bulb: { label: 'Bulb', letter: 'B', value: 12, unit: 'Ω', min: 0.01, max: 1e7, set: { label: 'rated power', unit: 'W', value: 3, min: 0.001, max: 1e4 } },
  diode: { label: 'Diode', letter: 'D', value: 0.7, unit: 'V', min: 0, max: 100 },
  capacitor: { label: 'Capacitor', letter: 'C', value: 100, unit: 'µF', min: 0.001, max: 1e6 },
  inductor: { label: 'Inductor', letter: 'L', value: 1, unit: 'H', min: 1e-6, max: 1000 },
  switch: { label: 'Switch', letter: 'S', value: 0, unit: '', min: 0, max: 0 },
  spdt: { label: 'Two-way switch', letter: 'K', value: 0, unit: '', min: 0, max: 0 },
  ammeter: { label: 'Ammeter', letter: 'A', value: 0, unit: '', min: 0, max: 0 },
  voltmeter: { label: 'Voltmeter', letter: 'V', value: 0, unit: '', min: 0, max: 0 },
  galvanometer: { label: 'Galvanometer', letter: 'G', value: 100, unit: 'Ω', min: 0.01, max: 1e7 },
  ground: { label: 'Ground', letter: 'E', value: 0, unit: '', min: 0, max: 0 },
}

let count = 0
/** the second throw of a two-way switch, two rows from the first */
export const throwTwo = (b: Dot): Dot => [b[0], b[1] + 2 <= ROWS ? b[1] + 2 : b[1] - 2]
export const newPart = (kind: Kind, a: Dot, b: Dot, o: Partial<Part> = {}): Part =>
  ({ id: `p${Date.now().toString(36)}${count++}`, kind, a, b, ...(kind === 'spdt' ? { c: throwTwo(b) } : {}), value: KINDS[kind].value, r: 0, v0: 0, closed: true, set: KINDS[kind].set?.value ?? 0, ...o })

export type Toggle = { id: string; t: number }
const isSwitch = (p: Part) => p.kind === 'switch' || p.kind === 'spdt'
const flipped = (id: string, t: number, toggles: Toggle[]) => toggles.reduce((n, x) => n + (x.id === id && x.t <= t + 1e-12 ? 1 : 0), 0) % 2 === 1
/** the circuit at time t of a run: every switch flipped as many times as it was toggled by then (the part itself is not edited) */
export const stateAt = (c: Circuit, toggles: Toggle[], t: number): Circuit =>
  toggles.length ? { v: 1, parts: c.parts.map(p => (isSwitch(p) && flipped(p.id, t, toggles) ? { ...p, closed: !p.closed } : p)) } : c
/** a two-way switch is two switches sharing a (the second is `id~`, to c); everything is copied so solving may flip them */
export const expand = (c: Circuit): Part[] =>
  c.parts.flatMap(p => (p.kind === 'spdt' ? [{ ...p, kind: 'switch' as Kind }, { ...p, id: `${p.id}~`, kind: 'switch' as Kind, b: p.c!, closed: !p.closed }] : [{ ...p }]))

export const nameOf = (c: Circuit, p: Part) => `${KINDS[p.kind].letter}${c.parts.filter(q => q.kind === p.kind).findIndex(q => q.id === p.id) + 1}`

const TINY = 1e-6 // ohms in a wire, and the least internal resistance of a cell
const RD = 1e-3 // ohms in a conducting diode
const SHORT = 1e4 // amps beyond which something is shorted

export const key = (d: Dot) => `${d[0]},${d[1]}`
const conducts = (p: Part) => p.kind === 'wire' || p.kind === 'ammeter' || p.kind === 'ground' || (p.kind === 'switch' && p.closed)
const RESISTIVE = new Set<Kind>(['resistor', 'rheostat', 'bulb', 'galvanometer'])
const driven = (p: Part) => p.kind === 'cell' || p.kind === 'ac'
export const resistance = (p: Part) => (p.kind === 'rheostat' ? Math.max(p.value * p.set, 0.01) : p.value)
/** the EMF of a source at time t; an AC source starts at zero */
const emf = (p: Part, t: number) => (p.kind === 'ac' ? p.value * Math.sin(2 * Math.PI * p.set * t) : p.value)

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

/** how long to follow the circuit, in how many steps; period is the AC cycle (0 without an AC source) */
function span(c: Circuit) {
  const R = c.parts.reduce((s, p) => s + (RESISTIVE.has(p.kind) ? resistance(p) : driven(p) ? p.r : 0), 0)
  const C = c.parts.filter(p => p.kind === 'capacitor').map(p => p.value * 1e-6)
  const L = c.parts.filter(p => p.kind === 'inductor').map(p => p.value)
  const times = [
    ...(R > 0 ? C.map(x => R * x) : []),
    ...(R > 0 ? L.map(x => x / R) : []),
    ...C.flatMap(x => L.map(y => 2 * Math.PI * Math.sqrt(x * y))),
  ]
  const ac = c.parts.filter(p => p.kind === 'ac' && p.set > 0)
  const settle = 5 * (times.length ? Math.max(...times) : 0)
  const freqs = [...new Set(ac.map(p => +p.set.toPrecision(9)))].sort((x, y) => x - y)
  if (freqs.length === 1) {
    // whole cycles of the one frequency, 200 steps each: enough to settle, at most 100 cycles
    const T = 1 / freqs[0]
    const cycles = Math.min(100, Math.max(10, Math.ceil(settle / T)))
    return { duration: cycles * T, steps: cycles * 200, period: T, freqs }
  }
  if (freqs.length > 1) {
    // no common period: 200 steps per cycle of the fastest, long enough for two beats of the closest pair and two cycles of the slowest
    const dt = 1 / (200 * freqs[freqs.length - 1])
    const beat = Math.min(...freqs.slice(1).map((f, i) => f - freqs[i]))
    const steps = Math.min(40000, Math.ceil(Math.max(2 / beat, 2 / freqs[0], settle, 10 * 200 * dt) / dt))
    return { duration: steps * dt, steps, period: 0, freqs }
  }
  if (!C.length && !L.length) return { duration: 0, steps: 0, period: 0, freqs }
  const slow = times.length ? Math.max(...times) : 1
  const fast = times.length ? Math.min(...times) : 1
  return { duration: 5 * slow, steps: Math.min(20000, Math.max(2000, Math.ceil((200 * slow) / fast))), period: 0, freqs }
}

/** v = potential at a minus potential at b; i = current through the part from a to b */
export type Trace = { v: number[]; i: number[] }
/** nodes: potential at each grid point a part touches (zero at a ground, else at an arbitrary point of each piece) */
export type Solution = { duration: number; dt: number; period: number; freqs: number[]; traces: Record<string, Trace>; nodes: Record<string, number[]>; problem: string }

export function solve(c: Circuit, toggles: Toggle[] = []): Solution {
  const parts = expand(c)
  const index = new Map<string, number>()
  for (const p of parts) for (const d of [p.a, p.b]) if (!index.has(key(d))) index.set(key(d), index.size)
  const n = index.size
  const ends = parts.map(p => [index.get(key(p.a))!, index.get(key(p.b))!])
  const { duration, steps, period, freqs } = span(c)
  const dt = steps ? duration / steps : 0
  const traces: Record<string, Trace> = Object.fromEntries(parts.map(p => [p.id, { v: [], i: [] }]))
  const nodes: Record<string, number[]> = Object.fromEntries([...index.keys()].map(k => [k, []]))
  const names = [...index.keys()]
  let problem = ''
  if (!n) return { duration, dt, period, freqs, traces, nodes, problem }

  // a diode is a threshold source in series with a small resistance when on, and open when off
  const diodes = parts.flatMap((p, k) => (p.kind === 'diode' ? [k] : []))
  const on = new Set<number>()

  /** the matrix for one phase: capacitors are sources at the first instant, conductances afterwards */
  const build = (start: boolean) => {
    const branch = parts.map((p, k) => driven(p) || (start && p.kind === 'capacitor') || on.has(k))
    let size = n
    const row = branch.map(b => (b ? size++ : -1))
    const A = Array.from({ length: size }, () => new Array<number>(size).fill(0))
    // each separate piece gets one node earthed: no current flows there, and its potentials become definite
    const piece = Array.from({ length: n }, (_, i) => i)
    const root = (i: number): number => (piece[i] === i ? i : (piece[i] = root(piece[i])))
    parts.forEach((p, k) => {
      if (branch[k] || conducts(p) || RESISTIVE.has(p.kind) || p.kind === 'capacitor' || (p.kind === 'inductor' && !start))
        piece[root(ends[k][0])] = root(ends[k][1])
    })
    // a ground picks the earthed node of its piece
    const earthed = new Set(parts.flatMap((p, k) => (p.kind === 'ground' ? [root(ends[k][0])] : [])))
    for (let i = 0; i < n; i++) if (root(i) === i && !earthed.has(i)) A[i][i] += 1
    parts.forEach((p, k) => { if (p.kind === 'ground') A[ends[k][0]][ends[k][0]] += 1 })
    const conductance = (a: number, b: number, g: number) => {
      A[a][a] += g; A[b][b] += g; A[a][b] -= g; A[b][a] -= g
    }
    parts.forEach((p, k) => {
      const [a, b] = ends[k]
      if (branch[k]) {
        // the branch current leaves node a and enters node b
        const j = row[k]
        A[a][j] += 1; A[b][j] -= 1
        if (driven(p)) { A[j][b] += 1; A[j][a] -= 1; A[j][j] += Math.max(p.r, TINY) }
        else { A[j][a] += 1; A[j][b] -= 1; A[j][j] -= p.kind === 'diode' ? RD : TINY }
      } else if (conducts(p)) conductance(a, b, 1 / TINY)
      else if (RESISTIVE.has(p.kind)) conductance(a, b, 1 / resistance(p))
      else if (p.kind === 'capacitor') conductance(a, b, (2 * p.value * 1e-6) / dt)
      else if (p.kind === 'inductor' && !start) conductance(a, b, dt / (2 * p.value))
    })
    return { solve: factor(A), row, size }
  }
  // switches change with time: the matrices depend on which are closed, so that goes into the cache key
  const swk = parts.flatMap((p, k) => (p.kind === 'switch' ? [k] : []))
  const init = parts.map(p => p.closed)
  let sig = '', changed = false
  const cache = new Map<string, ReturnType<typeof build>>()
  const built = (start: boolean) => {
    const id = `${start}${[...on].sort()}|${sig}`
    if (!cache.has(id)) cache.set(id, build(start))
    return cache.get(id)!
  }

  /** the right-hand side at step s: sources, charged capacitors at the start, the memory of C and L afterwards */
  const rhs = (b: ReturnType<typeof build>, s: number) => {
    const out = new Array<number>(b.size).fill(0)
    const history = parts.map((p, k) => {
      const [a, z] = ends[k]
      if (b.row[k] >= 0) out[b.row[k]] = driven(p) ? emf(p, s * dt) : p.kind === 'diode' ? p.value : p.v0
      if (!s) return 0
      const v = traces[p.id].v[s - 1], i = traces[p.id].i[s - 1]
      if (p.kind === 'capacitor') {
        // after a switch the trapezoid's memory of the current is dropped, so a capacitor left open keeps its voltage exactly
        const h = ((2 * p.value * 1e-6) / dt) * v + (changed ? 0 : i)
        out[a] += h; out[z] -= h
        return h
      }
      if (p.kind === 'inductor') {
        const h = i + (dt / (2 * p.value)) * v
        out[a] -= h; out[z] += h
        return h
      }
      return 0
    })
    return { out, history }
  }

  const step = (s: number) => {
    for (const k of swk) parts[k].closed = init[k] !== flipped(parts[k].id.replace(/~$/, ''), s * dt, toggles)
    const was = sig
    sig = swk.map(k => (parts[k].closed ? 1 : 0)).join('')
    changed = s > 0 && sig !== was
    let x: number[] = [], b = built(!s), history: number[] = []
    // settle the diodes one at a time: a conducting one with reverse current turns off, a blocking one above threshold turns on
    for (let guess = 0; guess < 30; guess++) {
      b = built(!s)
      const r = rhs(b, s)
      history = r.history
      x = b.solve(r.out)
      const wrong = diodes.find(k => (on.has(k) ? x[b.row[k]] < -1e-9 : x[ends[k][0]] - x[ends[k][1]] > parts[k].value + 1e-9))
      if (wrong === undefined) break
      if (on.has(wrong)) on.delete(wrong); else on.add(wrong)
    }
    parts.forEach((p, k) => {
      const v = x[ends[k][0]] - x[ends[k][1]]
      const i = b.row[k] >= 0 ? x[b.row[k]]
        : conducts(p) ? v / TINY
          : RESISTIVE.has(p.kind) ? v / resistance(p)
            : !s ? 0
              : p.kind === 'capacitor' ? ((2 * p.value * 1e-6) / dt) * v - history[k]
                : p.kind === 'inductor' ? (dt / (2 * p.value)) * v + history[k] : 0
      traces[p.id].v.push(v)
      traces[p.id].i.push(i)
      if (!(Math.abs(i) < SHORT)) problem = 'Short circuit: some current has almost nothing to limit it. Add resistance in that loop.'
    })
    names.forEach((k, j) => nodes[k].push(x[j]))
  }

  step(0)
  for (let s = 1; s <= steps && !problem; s++) step(s)
  return { duration: problem ? 0 : duration, dt, period, freqs, traces, nodes, problem }
}

/** peak and phase (radians, of sin(ωt + φ)) of a part's voltage and current over the last two cycles of an AC solution; a source's voltage is its EMF */
export function phasor(sol: Solution, p: Part) {
  const tr = sol.traces[p.id]
  if (!sol.period || !tr) return null
  const k = Math.round(sol.period / sol.dt), N = Math.min(2 * k, tr.i.length - 1), last = tr.i.length - 1
  const one = (x: number[], sign: number) => {
    let a = 0, b = 0
    for (let s = last - N + 1; s <= last; s++) {
      a += sign * x[s] * Math.sin((2 * Math.PI * s) / k)
      b += sign * x[s] * Math.cos((2 * Math.PI * s) / k)
    }
    return { amp: (2 / N) * Math.hypot(a, b), phase: Math.atan2(b, a) }
  }
  return { v: one(tr.v, driven(p) ? -1 : 1), i: one(tr.i, 1) }
}

export type Term = { sign: number; math: string }
const ELEMENT = new Set<Kind>(['cell', 'ac', 'resistor', 'rheostat', 'bulb', 'galvanometer', 'diode', 'capacitor', 'inductor'])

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
  for (const p of expand(c)) {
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
      if (driven(e.p))
        return [{ sign: dir, math: `ε${sub(e.name)}` }, ...(e.p.r ? [{ sign: -dir * Math.sign(e.i || 1), math: `${amp(e.name)} r${sub(e.name)}` }] : [])]
      const sign = -dir * Math.sign(e.v || 1)
      if (e.p.kind === 'resistor') return [{ sign, math: `${amp(e.name)} R${sub(e.name)}` }]
      if (RESISTIVE.has(e.p.kind)) return [{ sign, math: `${amp(e.name)} R_{${e.name}}` }]
      if (e.p.kind === 'diode') return [{ sign, math: `V_{${e.name}}` }]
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
    const c = p.kind === 'spdt' ? dot(p.c ?? throwTwo(b)) : undefined
    if (c && (key(c) === key(a) || key(c) === key(b))) throw new Error('a two-way switch needs three different ends')
    // files from before the second setting existed have none: they get its default
    const set = p.set === undefined ? (k.set?.value ?? 0) : num(p.set, k.set?.min ?? 0, k.set?.max ?? 0, 'setting')
    return { id: p.id, kind: p.kind, a, b, ...(c ? { c } : {}), value: num(p.value, k.min, k.max, k.label), r: num(p.r, 0, 1e6, 'internal resistance'), v0: num(p.v0, -1000, 1000, 'charge voltage'), closed: p.closed === true, set }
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
  'Two cells in parallel (internal r)': () => circuit(
    newPart('cell', [4, 9], [4, 3], { value: 12, r: 2 }), newPart('cell', [9, 9], [9, 3], { value: 6, r: 1 }),
    newPart('resistor', [14, 3], [14, 9], { value: 4 }),
    w([4, 3], [9, 3]), w([9, 3], [14, 3]), w([4, 9], [9, 9]), w([9, 9], [14, 9]),
  ),
  'Wheatstone / metre bridge': () => circuit(
    newPart('resistor', [5, 5], [9, 2], { value: 10 }), newPart('resistor', [9, 2], [13, 5], { value: 20 }),
    newPart('resistor', [5, 5], [9, 8], { value: 30 }), newPart('resistor', [9, 8], [13, 5], { value: 60 }),
    newPart('ammeter', [9, 2], [9, 8]), newPart('cell', [5, 10], [13, 10], { value: 6, r: 1 }),
    w([5, 5], [5, 10]), w([13, 5], [13, 10]),
  ),
  'Wheatstone bridge with galvanometer': () => circuit(
    newPart('resistor', [5, 5], [9, 2], { value: 10 }), newPart('resistor', [9, 2], [13, 5], { value: 20 }),
    newPart('resistor', [5, 5], [9, 8], { value: 30 }), newPart('resistor', [9, 8], [13, 5], { value: 60 }),
    newPart('galvanometer', [9, 2], [9, 8]), newPart('cell', [5, 10], [13, 10], { value: 6, r: 1 }),
    w([5, 5], [5, 10]), w([13, 5], [13, 10]),
  ),
  'Two-way switches (staircase light)': () => circuit(
    newPart('cell', [2, 9], [2, 3], { value: 6 }), w([2, 3], [5, 3]),
    newPart('spdt', [5, 3], [8, 3], { c: [8, 5] }), w([8, 3], [11, 3]), w([8, 5], [11, 5]),
    newPart('spdt', [14, 3], [11, 3], { c: [11, 5] }),
    newPart('bulb', [14, 3], [14, 9], { value: 12, set: 3 }), w([14, 9], [2, 9]),
  ),
  'Potential divider': () => circuit(
    newPart('cell', [4, 9], [4, 3]), w([4, 3], [10, 3]),
    newPart('resistor', [10, 3], [10, 6], { value: 20 }), newPart('resistor', [10, 6], [10, 9], { value: 40 }),
    w([10, 9], [4, 9]), newPart('ground', [4, 9], [4, 11]),
    newPart('voltmeter', [14, 6], [14, 9]), w([10, 6], [14, 6]), w([10, 9], [14, 9]),
  ),
  'Bulb and rheostat': () => circuit(
    newPart('cell', [4, 9], [4, 3], { value: 6 }), newPart('rheostat', [4, 3], [10, 3], { value: 100, set: 0.5 }),
    newPart('bulb', [10, 3], [10, 9], { value: 12, set: 3 }), w([10, 9], [4, 9]),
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
  'Series LCR at resonance': () => circuit(
    newPart('ac', [4, 9], [4, 3], { value: 10, set: 50 }), newPart('resistor', [4, 3], [8, 3], { value: 10 }),
    newPart('inductor', [8, 3], [14, 3], { value: 0.1 }), newPart('capacitor', [14, 3], [14, 9], { value: 101.3 }), w([14, 9], [4, 9]),
  ),
  'Half-wave rectifier': () => circuit(
    newPart('ac', [4, 9], [4, 3], { value: 12, set: 50 }), newPart('diode', [4, 3], [10, 3]),
    newPart('resistor', [10, 3], [10, 9], { value: 100 }), w([10, 9], [4, 9]),
  ),
}
