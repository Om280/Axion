import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EXAMPLES, laws, newPart, parseCircuit, solve, type Circuit, type Kind, type Part } from './circuit.ts'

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
