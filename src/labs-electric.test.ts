import { test } from 'node:test'
import assert from 'node:assert/strict'
import { capacitor, coil, dipole, drift, EPS, field, gauss, generator, magnet, meter, MU0, rod, transformer, wiresForce } from './labs-electric.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} != ${b}`)
const rel = (a: number, b: number) => assert.ok(Math.abs(a / b - 1) < 0.01, `${a} != ${b}`)

test('Gauss: nothing inside a shell; sphere field is continuous at its surface', () => {
  assert.equal(gauss({ shape: 2, q: 5 }, 0.05).E, 0)
  rel(gauss({ shape: 3, q: 5 }, 0.0999999).E, gauss({ shape: 2, q: 5 }, 0.1).E)
  rel(gauss({ shape: 1, q: 5 }, 0.2).E, 5e-9 / (2 * EPS))
})

test('capacitor: battery holds V, isolated holds Q', () => {
  const p = { V: 100, A: 200, d: 2, K: 4, fill: 100 }
  const on = capacitor({ ...p, battery: 0 }), off = capacitor({ ...p, battery: 1 })
  rel(on.U, 4 * on.U0); rel(off.U, off.U0 / 4); rel(off.V, 25)
})

test('dipole released from rest keeps its energy', () => {
  const p = { p: 5, E: 2, theta: 90, I: 10 }
  const a = dipole(p, 0), b = dipole(p, 5)
  const E = (c: typeof a) => 0.5 * p.I * 1e-6 * c.w ** 2 + c.U
  assert.ok(Math.abs(E(b) - E(a)) < 0.02 * a.pE, `${E(a)} ${E(b)}`)
})

test('copper: drift speed is tiny and mobility is about 4e-3', () => {
  const c = drift({ metal: 0, L: 10, d: 1, V: 2, T: 20 })
  rel(c.mobility, 1 / (c.m.n * 1.602e-19 * c.rho))
  assert.ok(c.mobility > 4e-3 && c.mobility < 5e-3)
})

test('shunt and series resistances give full scale at the wanted range', () => {
  const p = { G: 100, Ig: 1, I: 1, V: 10 }
  const c = meter(p)
  rel((1 * c.shunt) / (c.shunt + 100), 0.001)
  rel(10 / (100 + c.series), 0.001)
})

test('fields of currents', () => {
  rel(field({ kind: 0, I: 5, N: 1 }, 0.1), 1e-5)
  rel(field({ kind: 1, I: 5, N: 1 }, 0), (MU0 * 5) / 0.2)
  rel(field({ kind: 2, I: 5, N: 5 }, 0), MU0 * 1000 * 5 * (0.25 / Math.hypot(0.25, 0.03)))
  rel(wiresForce({ I1: 1, I2: 1, d: 100 }), 2e-7)
  rel(magnet({ m: 1, r: 10, BH: 36, I: 50, theta: 30 }).axial, 2e-4)
})

test('radial galvanometer deflects in proportion to current', () => {
  const p = { N: 100, I: 2, A: 4, B: 0.2, theta: 60, k: 20 }
  rel(coil({ ...p, I: 4 }).deflection, 2 * coil(p).deflection)
})

test('rod on rails: kinetic energy lost equals heat made', () => {
  const p = { mode: 1, B: 1, L: 0.5, R: 2, v: 2, m: 0.2 }
  let heat = 0
  for (let t = 0; t < 5; t += 0.001) heat += rod(p, t + 0.0005).P * 0.001
  near(heat, 0.5 * 0.2 * (2 ** 2 - rod(p, 5).v ** 2), 0.001)
})

test('generator and transformer', () => {
  const g = generator({ N: 100, B: 0.2, A: 200, f: 50 }, 0.005)
  rel(g.emf, 100 * 0.2 * 0.02 * 2 * Math.PI * 50)
  const t = transformer({ Vp: 230, Np: 200, Ns: 2000, P: 5, eff: 100, r: 2 })
  rel(t.Vs, 2300); rel(t.Ip * 230, t.Is * t.Vs)
})
