import { test } from 'node:test'
import assert from 'node:assert/strict'
import { broglie, decay, energy, polarised, prism, REACTIONS, single, slab, snell, surface, transition, xray } from './labs-light.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)

test('Snell, critical angle and slab', () => {
  near(snell(1, 1.5, 45).r, 28.13)
  near(snell(1.5, 1, 30).critical, 41.81)
  assert.ok(snell(1.5, 1, 45).tir)
  near(slab({ n1: 1, n2: 1, i: 50, t: 5 }), 0, 1e-9)
})

test('prism: deviation is least when the ray is symmetric', () => {
  const p = { A: 60, n: 1.5, i: 50 }
  const min = prism(p).min
  near(min, 37.18)
  const i = (60 + min) / 2
  near(prism(p, i).deviation, min, 0.001)
  assert.ok(prism(p, i - 8).deviation > min && prism(p, i + 8).deviation > min)
})

test('lensmaker: symmetric glass lens of radius 20 has f = 20 cm', () => {
  near(surface({ n1: 1, n2: 1.5, R: 20, R2: -20, u: 60 }).f, 20)
  near(surface({ n1: 1, n2: 1.5, R: 20, R2: -20, u: 60 }).v, 180)
})

test('single slit minima and Malus', () => {
  const p = { wl: 600, a: 50, D: 1 }
  const sin = 600e-9 / 50e-6
  near(single(p, Math.tan(Math.asin(sin))).I, 0, 1e-9)
  near(polarised({ three: 0, I: 100, theta: 90, mid: 45, n: 1.5 }).after2, 0, 1e-9)
  near(polarised({ three: 1, I: 100, theta: 90, mid: 45, n: 1.5 }).after2, 12.5)
})

test('hydrogen H-alpha is 656 nm; ground state −13.6 eV', () => {
  near(energy(1, 1), -13.6)
  near(transition({ Z: 1, n2: 3, n1: 2 }).wl, 656.5, 1)
  assert.equal(transition({ Z: 1, n2: 4, n1: 1 }).lines, 6)
})

test('100 V electron has wavelength 122.6 pm', () => near(broglie({ kind: 0, V: 100 }).wl * 1e12, 122.6, 0.2))

test('reaction energies, half-life and X-ray limits', () => {
  near(REACTIONS[0].Q, 23.85, 0.05)
  near(REACTIONS[1].Q, 173, 2)
  near(decay({ N0: 400, half: 2 }, 4).N, 100, 1e-6)
  near(xray({ V: 40, Z: 42 }).min, 31, 0.1)
  near(xray({ V: 40, Z: 42 }).ka, 72.3, 0.2)
})
