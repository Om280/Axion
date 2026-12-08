import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DURATION, EXAMPLES, fieldAt, K, parseWorld, run, type World } from './fields.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)

test('cyclotron: radius mv/qB, period 2πm/qB, speed unchanged', () => {
  const w = EXAMPLES['Circle in a magnetic field']()
  const s = run(w, w.particles[0])
  const r = 2 / 2 // mv/qB with v = 2 m/s, q/m = 1, B = 2 T
  // B out of the page turns a positive charge moving right downwards: centre one radius below
  for (const q of s) near(Math.hypot(q.x - 4, q.y - (3.5 - r)), r, 0.002)
  for (const q of s) near(Math.hypot(q.vx, q.vy), 2, 1e-9)
  const half = s[Math.round(Math.PI / 2 * 60)]
  near(half.y, 3.5 - 2 * r, 0.01)
})

test('between plates the path is a parabola, a = qE/m', () => {
  const w = EXAMPLES['Deflection between plates']()
  const s = run(w, w.particles[0])
  const t = 1.5 // 0.5 s outside the plates, then 1 s inside
  near(s[t * 60].y, 3.5 - 0.5 * 2 * 1 ** 2, 0.02)
  near(s[t * 60].vy, -2, 0.01)
})

test('velocity selector: only v = E/B goes straight', () => {
  const w = EXAMPLES['Velocity selector']()
  const straight = run(w, w.particles[0])
  for (const q of straight) near(q.y, 2.5, 1e-6)
  assert.ok(run(w, w.particles[1]).some(q => Math.abs(q.y - 2) > 0.2))
})

test('mass spectrometer: radius in proportion to mass', () => {
  const w = EXAMPLES['Mass spectrometer']()
  const [light, heavy] = w.particles.map(p => run(w, p))
  const drop = (s: typeof light) => 4.5 - Math.min(...s.filter(q => q.x >= 2).map(q => q.y))
  near(drop(light), 2, 0.02)
  near(drop(heavy), 4, 0.02)
})

test('near a point charge, kinetic plus potential energy stays put', () => {
  const energy = (w: World, q: { x: number; y: number; vx: number; vy: number }) =>
    0.5 * (q.vx ** 2 + q.vy ** 2) + fieldAt(w, q.x, q.y).V // q/m = 1
  for (const name of ['Orbit round a charge', 'Rutherford scattering']) {
    const w = EXAMPLES[name]()
    for (const p of w.particles) {
      const s = run(w, p)
      for (const q of s) near(energy(w, q), energy(w, s[0]), 0.2)
    }
  }
  const orbit = EXAMPLES['Orbit round a charge']()
  const s = run(orbit, orbit.particles[0])
  assert.equal(s.length, DURATION * 60 + 1)
  for (const q of s) near(Math.hypot(q.x - 4, q.y - 2.5), 1.5, 0.01)
})

test('dipole: zero potential on the bisector, field along the axis', () => {
  const f = fieldAt(EXAMPLES['Dipole field'](), 4, 2.5)
  near(f.V, 0)
  near(f.Ex, 2 * K * 5e-9, 0.1)
})

test('examples save and load; bad files are refused', () => {
  for (const make of Object.values(EXAMPLES)) {
    const w = make()
    assert.deepEqual(parseWorld(JSON.stringify(w)), w)
  }
  assert.throws(() => parseWorld('{"v":1}'))
  assert.throws(() => parseWorld(JSON.stringify({ v: 1, charges: [{ id: 'a', x: 1, y: 1, q: 1e9 }], regions: [], particles: [] })))
})
