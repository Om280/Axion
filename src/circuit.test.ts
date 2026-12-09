import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EXAMPLES, expand, laws, newPart, parseCircuit, phasor, solve, stateAt, type Circuit, type Kind, type Part } from './circuit.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)
const of = (c: Circuit, kind: Kind, n = 0): Part => c.parts.filter(p => p.kind === kind)[n]

test('series and parallel: 12 V, r 1, 3 + (6 ∥ 12)', () => {
  const c = EXAMPLES['Series and parallel']()
  const s = solve(c)
  near(s.traces[of(c, 'cell').id].i[0], 1.5)
  near(s.traces[of(c, 'resistor', 1).id].i[0], 1)
  near(s.traces[of(c, 'resistor', 2).id].i[0], 0.5)
  assert.equal(s.duration, 0)
})

test('two cells: Kirchhoff by hand, with the second cell being charged', () => {
  const c = EXAMPLES['Two cells (Kirchhoff)']()
  const s = solve(c)
  // junction potential V: (10 − V)/2 = V/4 + (V − 4)/1
  const V = 36 / 7
  near(s.traces[of(c, 'resistor', 0).id].i[0], (10 - V) / 2)
  near(s.traces[of(c, 'resistor', 1).id].i[0], V / 4)
  near(s.traces[of(c, 'cell', 1).id].i[0], -(V - 4))
  const k = laws(c, s, 0)
  assert.equal(k.junctions.length, 2)
  assert.equal(k.loops.length, 2)
})

test('a balanced bridge draws nothing through its galvanometer', () => {
  const c = EXAMPLES['Wheatstone / metre bridge']()
  near(solve(c).traces[of(c, 'ammeter').id].i[0], 0, 1e-6)
})

test('RC: 63 % of the EMF after one time constant', () => {
  const c = EXAMPLES['RC charging']()
  const s = solve(c)
  const at = Math.round(1 / s.dt) // τ = 1000 Ω × 1000 µF = 1 s
  near(s.traces[of(c, 'capacitor').id].v[at], 12 * (1 - Math.exp(-1)), 0.01)
  near(s.traces[of(c, 'capacitor').id].i[0], 0.012, 1e-5)
})

test('LR: current rises to ε/R with τ = L/R', () => {
  const c = EXAMPLES['LR growth']()
  const s = solve(c)
  near(s.traces[of(c, 'inductor').id].i[Math.round(0.5 / s.dt)], 3 * (1 - Math.exp(-1)), 0.01)
})

test('LC: period 2π√(LC), and the amplitude does not die away', () => {
  const c = EXAMPLES['LC oscillation']()
  const s = solve(c)
  const v = s.traces[of(c, 'capacitor').id].v
  const T = 2 * Math.PI * Math.sqrt(1e-3)
  near(v[Math.round(T / s.dt)], 10, 0.05)
  near(v[Math.round(T / 2 / s.dt)], -10, 0.05)
  near(Math.max(...v.slice(-500)), 10, 0.05)
})

test('shorts are reported, loose parts and open switches are harmless', () => {
  const short = { v: 1 as const, parts: [newPart('cell', [0, 0], [4, 0]), newPart('wire', [4, 0], [0, 0])] }
  assert.match(solve(short).problem, /Short/)
  const loose = { v: 1 as const, parts: [newPart('resistor', [0, 0], [2, 0]), newPart('cell', [5, 5], [7, 5]), newPart('switch', [9, 9], [11, 9], { closed: false })] }
  const s = solve(loose)
  assert.equal(s.problem, '')
  assert.ok(Object.values(s.traces).every(t => t.i.every(i => Math.abs(i) < 1e-6) && t.v.every(Number.isFinite)))
})

test('every example survives a save and load, and bad files are refused', () => {
  for (const make of Object.values(EXAMPLES)) {
    const c = make()
    assert.deepEqual(parseCircuit(JSON.stringify(c)), c)
    assert.equal(solve(c).problem, '')
    laws(c, solve(c), 0)
  }
  for (const bad of ['{}', '{"v":1,"parts":[{"kind":"toString"}]}', JSON.stringify({ v: 1, parts: [{ ...newPart('resistor', [0, 0], [1, 0]), value: -1 }] })])
    assert.throws(() => parseCircuit(bad))
})

const circuit = (...parts: Part[]): Circuit => ({ v: 1, parts })
const set = (c: Circuit, kind: Kind, o: Partial<Part>) => { Object.assign(of(c, kind), o); return c }

test('galvanometer: null in a balanced Wheatstone bridge, a deflection when it is not', () => {
  const c = EXAMPLES['Wheatstone bridge with galvanometer']()
  near(solve(c).traces[of(c, 'galvanometer').id].i[0], 0, 1e-9)
  const r = c.parts.filter(p => p.kind === 'resistor')[3]
  r.value = 40
  assert.ok(Math.abs(solve(c).traces[of(c, 'galvanometer').id].i[0]) > 1e-3)
})

test('potential divider: 12 V across 20 Ω and 40 Ω gives 8 V, measured from the ground', () => {
  const c = EXAMPLES['Potential divider']()
  const s = solve(c)
  near(s.traces[of(c, 'voltmeter').id].v[0], 8, 1e-6)
  near(s.nodes['10,6'][0], 8, 1e-6)
  near(s.nodes['4,9'][0], 0, 1e-9)
  near(s.nodes['10,3'][0], 12, 1e-6)
})

test('two cells in parallel with internal resistance, by hand', () => {
  const c = EXAMPLES['Two cells in parallel (internal r)']()
  const s = solve(c)
  const V = (12 / 2 + 6 / 1) / (1 / 2 + 1 + 1 / 4)
  near(s.traces[of(c, 'cell', 0).id].i[0], (12 - V) / 2, 1e-4)
  near(s.traces[of(c, 'cell', 1).id].i[0], 6 - V, 1e-4)
  near(s.traces[of(c, 'resistor').id].i[0], V / 4, 1e-4)
})

test('bulb and rheostat: current ε/(R·slider + bulb), glow is its power', () => {
  const c = EXAMPLES['Bulb and rheostat']()
  const s = solve(c)
  near(s.traces[of(c, 'bulb').id].i[0], 6 / 62, 1e-6)
  set(c, 'rheostat', { set: 0 }) // slider at the end: only the 0.01 Ω floor remains
  near(solve(c).traces[of(c, 'bulb').id].i[0], 6 / 12.01, 1e-6)
})

// the peak of the last cycles, from the traces
const peak = (x: number[], T: number, dt: number) => Math.max(...x.slice(-Math.round((2 * T) / dt)).map(Math.abs))

test('series LCR: current V0/R at resonance, V0/Z away from it, phase of the current', () => {
  const c = EXAMPLES['Series LCR at resonance']()
  const R = 10, L = 0.1, C0 = 101.3e-6, V0 = 10
  let s = solve(c)
  assert.equal(s.problem, '')
  near(s.period, 1 / 50, 1e-12)
  near(1 / (2 * Math.PI * Math.sqrt(L * C0)), 50, 0.05)
  const res = of(c, 'resistor')
  near(peak(s.traces[res.id].i, s.period, s.dt), V0 / R, 0.02)
  near(phasor(s, res)!.i.phase - phasor(s, res)!.v.phase, 0, 0.01) // in phase at resonance
  // at 100 Hz: Z = √(R² + (ωL − 1/ωC)²), and the current lags the EMF
  set(c, 'ac', { set: 100 })
  s = solve(c)
  const w = 2 * Math.PI * 100, X = w * L - 1 / (w * C0)
  near(peak(s.traces[res.id].i, s.period, s.dt), V0 / Math.hypot(R, X), 0.01)
  const ph = phasor(s, of(c, 'ac'))!
  near(ph.v.amp, V0, 0.05)
  near(ph.i.phase - ph.v.phase, -Math.atan2(X, R), 0.05) // current phase relative to the EMF
})

test('half-wave rectifier: the load sees only the positive half, less the threshold', () => {
  const c = EXAMPLES['Half-wave rectifier']()
  const s = solve(c)
  const v = s.traces[of(c, 'resistor').id].v
  assert.ok(Math.min(...v) > -1e-3)
  near(Math.max(...v), 11.3, 0.01)
  const d = s.traces[of(c, 'diode').id]
  assert.ok(d.i.every(i => i > -1e-6))
})

test('saved circuits from before AC, diodes and rheostats still open', () => {
  const old = '{"v":1,"parts":[{"id":"a","kind":"resistor","a":[0,0],"b":[2,0],"value":5,"r":0,"v0":0,"closed":true}]}'
  const c = parseCircuit(old)
  assert.equal(c.parts[0].set, 0)
  assert.equal(parseCircuit(old.replace('resistor', 'rheostat')).parts[0].set, 0.5)
  assert.throws(() => parseCircuit(old.replace('"closed"', '"set":5,"closed"')))
})

test('two-way switches: the lamp is on when both agree, and a file keeps the third terminal', () => {
  const c = EXAMPLES['Two-way switches (staircase light)']()
  const [k1, k2] = c.parts.filter(p => p.kind === 'spdt')
  const lamp = (toggles: { id: string; t: number }[]) => Math.abs(solve(c, toggles).traces[of(c, 'bulb').id].i[0])
  near(lamp([]), 6 / 12, 1e-6)
  near(lamp([{ id: k1.id, t: 0 }]), 0, 1e-9)
  near(lamp([{ id: k1.id, t: 0 }, { id: k2.id, t: 0 }]), 6 / 12, 1e-6)
  assert.deepEqual(parseCircuit(JSON.stringify(c)).parts.find(p => p.id === k1.id)!.c, [8, 5])
  assert.equal(expand(c).length, c.parts.length + 2)
  assert.equal(stateAt(c, [{ id: k1.id, t: 1 }], 0.5).parts.find(p => p.id === k1.id)!.closed, true)
  assert.equal(stateAt(c, [{ id: k1.id, t: 1 }], 1).parts.find(p => p.id === k1.id)!.closed, false)
  assert.throws(() => parseCircuit(JSON.stringify({ v: 1, parts: [{ ...k1, c: k1.b }] })))
})

test('switching mid-run keeps the capacitor charge: open at τ holds v_C, closing again resumes charging', () => {
  const c = circuit(
    newPart('cell', [4, 8], [4, 3]), newPart('switch', [4, 3], [7, 3]), newPart('resistor', [7, 3], [10, 3], { value: 1000 }),
    newPart('capacitor', [10, 3], [10, 8], { value: 1000 }), newPart('wire', [10, 8], [4, 8]),
  )
  const sw = of(c, 'switch'), cap = solve(c).traces[of(c, 'capacitor').id]
  const s = solve(c, [{ id: sw.id, t: 1 }, { id: sw.id, t: 3 }])
  const v = s.traces[of(c, 'capacitor').id].v, i = s.traces[of(c, 'capacitor').id].i
  const at = (t: number) => Math.round(t / s.dt)
  near(v[at(1)], 12 * (1 - Math.exp(-1)), 0.02) // same as the uninterrupted run until the switch opens
  near(v[at(0.5)], cap.v[at(0.5)], 1e-9)
  for (const t of [1.2, 2, 2.9]) near(v[at(t)], v[at(1)], 0.005) // held while open
  assert.ok(i.slice(at(1.1), at(2.9)).every(x => Math.abs(x) < 1e-6))
  assert.ok(Math.max(...v.slice(at(1) - 1, at(3)).map((x, k, a) => (k ? Math.abs(x - a[k - 1]) : 0))) < 0.01) // no jump at the toggle
  near(v[at(4)], 12 - (12 - v[at(1)]) * Math.exp(-1), 0.02) // resumes from where it stopped, with the same τ
  assert.equal(s.problem, '')
})

test('two AC sources at different frequencies: the resistor sees the sum, and phasors are not offered', () => {
  const c = circuit(
    newPart('ac', [2, 6], [2, 3], { value: 10, set: 50 }), newPart('ac', [2, 3], [5, 3], { value: 6, set: 55 }),
    newPart('resistor', [5, 3], [5, 6], { value: 100 }), newPart('wire', [5, 6], [2, 6]),
  )
  const s = solve(c)
  assert.deepEqual(s.freqs, [50, 55])
  assert.equal(s.period, 0)
  assert.equal(phasor(s, of(c, 'resistor')), null)
  assert.ok(s.duration >= 0.4 - 1e-9) // two beats of 5 Hz
  const v = s.traces[of(c, 'resistor').id].v
  let worst = 0
  v.forEach((x, k) => { worst = Math.max(worst, Math.abs(x - (10 * Math.sin(2 * Math.PI * 50 * k * s.dt) + 6 * Math.sin(2 * Math.PI * 55 * k * s.dt)))) })
  assert.ok(worst < 1e-3, `${worst}`)
  assert.ok(Math.max(...v) > 15.5 && Math.min(...v) < -15.5) // the beat envelope reaches V1 + V2
  assert.equal(solve(EXAMPLES['Series LCR at resonance']()).freqs.length, 1)
})

test('a diode threshold moves what depends on it, so that marking it as a variable has something to mask', () => {
  const peak = (vth: number) => {
    const c = EXAMPLES['Half-wave rectifier']()
    const s = solve({ ...c, parts: c.parts.map(p => (p.kind === 'diode' ? { ...p, value: vth } : p)) })
    return Math.max(...s.traces[of(c, 'resistor').id].v)
  }
  near(peak(0.7), 11.3, 0.01)
  near(peak(3), 9, 0.01)
})
