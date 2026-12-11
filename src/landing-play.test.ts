import test from 'node:test'
import assert from 'node:assert/strict'
import { step, type World } from './landing-play.ts'

const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`)

test('a head-on collision keeps momentum, and an elastic one keeps kinetic energy', () => {
  const w: World = { g: 0, e: 1, w: 2000, h: 2000, springs: [], balls: [
    { x: 900, y: 1000, vx: 300, vy: 0, r: 20, m: 1 },
    { x: 1000, y: 1000, vx: -100, vy: 0, r: 30, m: 3 },
  ] }
  const p = () => w.balls.reduce((s, b) => s + b.m * b.vx, 0)
  const ke = () => w.balls.reduce((s, b) => s + 0.5 * b.m * b.vx ** 2, 0)
  const p0 = p(), k0 = ke()
  for (let i = 0; i < 30; i++) step(w, 1 / 60)
  near(p(), p0, 1e-6)
  near(ke(), k0, k0 * 1e-6)
  assert.ok(w.balls[0].vx < 0, 'the light ball bounces back')
})

test('a dropped ball comes to rest on the floor, inside the box', () => {
  const w: World = { g: 980, e: 0.7, w: 400, h: 300, springs: [], balls: [{ x: 50, y: 20, vx: 500, vy: 0, r: 15, m: 1 }] }
  for (let i = 0; i < 600; i++) step(w, 1 / 60)
  const b = w.balls[0]
  near(b.y, 285, 0.5)
  assert.ok(b.x >= 15 && b.x <= 385)
  near(b.vy, 0, 1e-9)
})

test('a ball on a spring settles where the spring holds its weight: stretch = mg / k', () => {
  const w: World = { g: 980, e: 0.7, w: 1000, h: 1000, balls: [{ x: 500, y: 200, vx: 0, vy: 0, r: 10, m: 2 }], springs: [{ ax: 500, ay: 0, b: 0, k: 40, rest: 150 }] }
  for (let i = 0; i < 6000; i++) step(w, 1 / 60)
  near(w.balls[0].y, 150 + (2 * 980) / 40, 0.5)
})
