import { test } from 'node:test'
import assert from 'node:assert/strict'
import { band, charging, conduction, diodeCurrent, dimensions, gauge, GATES, mix, operating, pendulumError, planck, QUANTITIES, rectify, wire } from './labs-new.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)

test('gauges read back the size once zero error is removed', () => {
  near(gauge({ tool: 0, length: 7.3, zero: 2 }).corrected, 7.3, 1e-9)
  const screw = gauge({ tool: 1, length: 3.725, zero: -3 })
  near(screw.corrected, 3.725, 1e-9)
  assert.equal(gauge({ tool: 1, length: 3.725, zero: 0 }).division, 45)
})

test('pendulum errors: ΔL/L + 2Δt/t', () => near(pendulumError({ L: 100, dL: 1, n: 20, t: 40, dt: 0.1 }).fraction, 0.001 + 0.005, 1e-9))

test('dimensions are consistent: V = IR and F = qvB', () => {
  const d = (name: string) => QUANTITIES.find(q => q[0] === name)![1]
  assert.deepEqual(d('Potential difference'), d('Resistance').map((v, i) => v + (i === 3 ? 1 : 0)))
  assert.deepEqual(d('Force'), d('Charge').map((v, i) => v + d('Velocity')[i] + d('Magnetic field B')[i]))
  assert.equal(dimensions(d('Force')), 'M^{1} L^{1} T^{-2}')
})

test('wire: ΔL = FL/AY', () => near(wire({ metal: 0, L: 2, d: 1, load: 10 }).dL * 1000, ((98 * 2) / (Math.PI * 0.25e-6 * 200e9)) * 1000))

test('calorimetry conserves heat, with ice that may not all melt', () => {
  const p = { sample: 0, ms: 200, Ts: 100, mw: 300, Tw: 25 }
  const T = mix(p).T
  near(0.2 * 385 * (100 - T), 0.3 * 4186 * (T - 25))
  const ice = mix({ ...p, sample: 4, ms: 500 })
  assert.equal(ice.T, 0)
  near(ice.melted * 334000, 0.3 * 4186 * 25, 0.1)
})

test('series slabs: the same heat flows through both', () => {
  const p = { m1: 0, m2: 2, L1: 20, L2: 20, Th: 100, Tc: 0 }
  const c = conduction(p)
  near((p.Th - c.mid) / c.R1, (c.mid - p.Tc) / c.R2)
})

test('Planck peak obeys Wien', () => {
  const T = 3000, peak = 2.898e6 / T
  assert.ok(planck(peak, T) > planck(peak * 0.98, T) && planck(peak, T) > planck(peak * 1.02, T))
})

test('displacement current equals the conduction current', () => {
  const p = { V: 100, R: 10, radius: 10, gap: 2 }
  const t = charging(p, 0).tau, h = t * 1e-5
  const flux = (time: number) => charging(p, time).E * Math.PI * 0.01
  near((8.854e-12 * (flux(t + h) - flux(t - h))) / (2 * h), charging(p, t).I, 1e-6)
})

test('spectrum bands', () => {
  assert.equal(band(5e14)[0], 'Visible light')
  assert.equal(band(1e6)[0], 'Radio waves')
  assert.equal(band(1e21)[0], 'Gamma rays')
})

test('diode: conducts forward, blocks reverse; Zener holds near 5.1 V', () => {
  const on = operating({ kind: 0, V: 5, R: 330 })
  assert.ok(on.v > 0.5 && on.v < 0.75)
  near(on.i, diodeCurrent(0, on.v), 1e-5)
  near(operating({ kind: 0, V: -5, R: 330 }).i, 0, 1e-8)
  near(operating({ kind: 3, V: -12, R: 330 }).v, -5.4, 0.15)
})

test('rectifier: half wave idles half the time; a capacitor smooths', () => {
  const p = { kind: 0, V: 12, f: 50, R: 1000, C: 0 }
  near(Math.max(...rectify(p)), 11.3)
  assert.ok(rectify(p).filter(v => v === 0).length > 390)
  assert.ok(Math.min(...rectify({ ...p, kind: 1, C: 500 }).slice(400)) > 9)
})

test('gates', () => {
  const table = (name: string) => [[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => GATES.find(g => g[0] === name)![1](a, b)).join('')
  assert.deepEqual(['AND', 'OR', 'NAND', 'NOR', 'XOR'].map(table), ['0001', '0111', '1110', '1000', '0110'])
})

test('conduction draws without NaN when both faces are at the same temperature', async () => {
  const { MODULES } = await import('./modules.ts')
  const { defaults } = await import('./lab.ts')
  const lab = MODULES.find(m => m.id === 'solids')!.experiments.find(e => e.id === 'conduction')!.lab!
  const v = lab.view({ ...defaults(lab), Th: 20, Tc: 20 }, 0)
  assert.ok(JSON.stringify(v).indexOf('null') < 0)
})
