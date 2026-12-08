import { test } from 'node:test'
import assert from 'node:assert/strict'
import { banked, collision, crossing, loop, projectile, pushed, straight } from './labs-energy.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)

test('projectile: 45° from the ground ranges u²/g', () => near(projectile({ u: 20, angle: 45, h: 0 }).range, 400 / 9.8))

test('straight line: distance counts the way back, displacement does not', () => {
  const c = straight({ u: 12, a: -4, T: 5 })
  near(c.displacement, 10)
  near(c.distance, 26)
})

test('river: heading cos θ = −v_r/v_b gives no drift', () => {
  near(crossing({ boat: 5, river: 3, heading: 126.8699, width: 100 }).drift, 0)
})

test('banked road: no friction needed at √(rg tanθ)', () => {
  const p = { v: Math.sqrt(80 * 9.8 * Math.tan(Math.PI / 12)), r: 80, theta: 15, mu: 0.3 }
  near(banked(p).f, 0)
  assert.equal(banked({ ...p, v: banked(p).vmax + 0.1 }).holds, false)
  assert.equal(banked({ ...p, v: banked(p).vmax - 0.1 }).holds, true)
})

test('work: the work–energy theorem, and a push too weak to start', () => {
  const p = { a: 20, b: 4, m: 2, mu: 0.2, v0: 0, X: 6 }
  near(pushed(p).K, 20 * 6 + 2 * 36 - 0.2 * 2 * 9.8 * 6)
  assert.equal(pushed({ ...p, a: 3 }).reach, 0)
})

test('vertical circle: √(5gR) is the threshold', () => {
  assert.equal(loop({ u: Math.sqrt(5 * 9.8), R: 1 }).kind, 'full')
  assert.equal(loop({ u: 6, R: 1 }).kind, 'slack')
  near(loop({ u: Math.sqrt(2 * 9.8), R: 1 }).angle, Math.PI / 2)
})

test('collisions: equal masses swap head-on; 90° apart off-centre', () => {
  const p = { m1: 2, u1: 4, m2: 2, u2: 0, e: 1, offset: 0 }
  near(collision(p).v1.x, 0)
  near(collision(p).v2.x, 4)
  const glancing = collision({ ...p, offset: 0.5 })
  near(glancing.v1.x * glancing.v2.x + glancing.v1.y * glancing.v2.y, 0)
  near(glancing.after, glancing.before)
})
