import { test } from 'node:test'
import assert from 'node:assert/strict'
import { balance, binary, capillary, centre, drain, float, inertia, lift, sphere, spin, terminal, tilt, topple } from './labs-bodies.ts'
import { G } from './lab.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)

test('centre of mass of three masses', () => {
  const c = centre({ m1: 1, m2: 1, m3: 2, x1: 0, y1: 0, x2: 4, y2: 0, x3: 2, y3: 4 })
  near(c.x, 2); near(c.y, 2)
})

test('parallel axis theorem: rod about its end is ML²/3', () => near(inertia({ body: 0, M: 3, size: 2, d: 1, torque: 0 }).I, 4))

test('metre scale balances by moments and the needed mass is right', () => {
  const p = { pivot: 40, x1: 10, m1: 100, x2: 70, m2: 0, ms: 100 }
  const need = balance(p).need
  assert.ok(balance({ ...p, m2: need }).level)
  assert.ok(tilt(p, 2) > 0, 'heavier left side goes down: anticlockwise')
})

test('angular momentum is kept while energy rises', () => {
  const p = { I0: 2, m: 3, r1: 0.9, r2: 0.2, w: 2 }
  near(spin(p, 0).I * spin(p, 0).w, spin(p, 6).I * spin(p, 6).w)
  assert.ok(spin(p, 6).K > spin(p, 0).K)
})

test('tall narrow block topples, low push slides', () => {
  const p = { m: 5, b: 0.4, h: 0.8, mu: 0.5, F: 20 }
  assert.equal(topple(p).mode, 'topples')
  assert.equal(topple({ ...p, h: 0.1, F: 30 }).mode, 'slides')
  assert.equal(topple({ ...p, F: 5 }).mode, 'stays at rest')
})

test('sphere field and potential are continuous at the surface; shell is empty inside', () => {
  near(sphere(false, 0.9999).g, 1, 0.001); near(sphere(false, 0.9999).V, -1, 0.001)
  assert.equal(sphere(true, 0.5).g, 0)
  near(sphere(false, 0).V, -1.5)
})

test('Earth-Sun sized pair takes about a year', () => near(binary({ m1: 1, m2: 0.5, d: 1 }).T / 86400, 365.25 / Math.sqrt(1.5), 1))

test('hydraulic lift and buoyancy', () => {
  near(lift({ F1: 100, A1: 10, A2: 200, rho: 1000, h: 2 }).F2, 2000)
  const ice = float({ rhos: 900, rhol: 1000, side: 0.2 })
  near(ice.fraction, 0.9); near(ice.buoyant, ice.weight)
})

test('terminal velocity balances weight, upthrust and drag', () => {
  const c = terminal({ liquid: 0, r: 2, rhos: 7800 })
  near((4 / 3) * Math.PI * c.r ** 3 * (7800 - c.l.rho) * G, 6 * Math.PI * c.l.eta * c.r * c.vt, 1e-9)
})

test('water rises about 29 mm in a 0.5 mm tube; the tank empties on time', () => {
  near(capillary({ T: 0.072, angle: 0, rho: 1000, r: 0.5, R: 5 }).h * 1000, 29.4, 0.1)
  const d = drain({ h0: 2, A: 1, a: 10 })
  near(d.height(d.empty), 0, 1e-9); assert.ok(d.height(d.empty * 0.9) > 0)
})
