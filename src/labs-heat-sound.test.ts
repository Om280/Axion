import { test } from 'node:test'
import assert from 'node:assert/strict'
import { carnot, cycleAt, doppler, kinetic, mode, shm, standing } from './labs-heat-sound.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)

test('Carnot: η = 1 − Tc/Th, and the cycle closes with continuous temperature', () => {
  const p = { gas: 1, Th: 500, Tc: 300, ratio: 2 }
  const c = carnot(p)
  near(c.W / c.Qh, 0.4)
  for (const s of [0.25, 0.5, 0.75]) near(cycleAt(p, s - 1e-9).T, cycleAt(p, s + 1e-9).T, 0.001)
  near(cycleAt(p, 0.999999).V, cycleAt(p, 0).V, 0.001)
})

test('nitrogen at 300 K: rms speed 517 m/s; distribution integrates to 1', () => {
  const c = kinetic({ gas: 2, T: 300, P: 101.3 })
  near(c.vrms, 516.8, 1)
  let area = 0
  for (let v = 0; v < 4000; v += 2) area += c.maxwell(v + 1) * 2
  near(area, 1, 0.001)
  near(c.path * 1e9, 67, 3)
})

test('undamped energy is constant; damped and overdamped never overshoot the start', () => {
  const base = { kind: 0, m: 1, k: 20, L: 1, A: 0.2, b: 0 }
  const c = shm(base)
  const E = (t: number) => 0.5 * 20 * c.x(t) ** 2 + 0.5 * c.v(t) ** 2
  near(E(3.3), E(0), 1e-6)
  for (const b of [1, 2 * Math.sqrt(20), 10]) {
    const d = shm({ ...base, b })
    near(d.x(0), 0.2, 1e-9)
    for (let t = 0; t < 10; t += 0.1) assert.ok(Math.abs(d.x(t)) <= 0.2 + 1e-9, `b=${b} t=${t}`)
  }
})

test('standing waves: ends obey their boundary conditions and closed pipes skip even harmonics', () => {
  near(mode(0, 3, 0), 0); near(mode(0, 3, 1), 0)
  near(Math.abs(mode(1, 3, 0)), 1); near(Math.abs(mode(1, 3, 1)), 1)
  near(mode(2, 5, 0), 0); near(Math.abs(mode(2, 5, 1)), 1)
  const p = { kind: 2, n: 2, L: 1, T: 100, mu: 5, temp: 0, r: 2 }
  near(standing(p).f, (3 * 331) / (4 * 1.012))
  near(standing({ ...p, kind: 0, n: 1 }).f, Math.sqrt(20000) / 2)
})

test('Doppler: approaching raises the pitch, observer behind hears the other sign', () => {
  const p = { f: 500, vs: 40, vo: 0, c: 340, xo: 200 }
  near(doppler(p).f, (500 * 340) / 300)
  near(doppler({ ...p, xo: -300 }).f, (500 * 340) / 380)
  near(doppler({ ...p, vs: 0, vo: -34 }).f, 550)
})
