import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, fit, type P, type Shape } from './lab.ts'
import { efflux, gas, orbit, rolling, wave } from './labs-mechanics.ts'
import { circuit, field, image, lcr, particle, photo, slit } from './labs-em.ts'
import { MODULES, route } from './modules.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)

test('rolling: solid sphere gets 5/7 g sinθ; with too little friction it slides', () => {
  const p = { body: 2, theta: 30, mu: 0.5, m: 2, R: 0.3 }
  near(rolling(p).a, (5 / 7) * 9.8 * 0.5)
  near(rolling(p).alpha * p.R, rolling(p).a)
  const slipping = rolling({ ...p, mu: 0.1 })
  assert.equal(slipping.rolls, false)
  near(slipping.a, 9.8 * (0.5 - 0.1 * Math.cos(Math.PI / 6)))
  assert.ok(slipping.alpha * p.R < slipping.a)
})

test('orbit: circle at k = 1, escape from √2, 7.9 km/s at the surface', () => {
  near(orbit({ k: 1, rho: 2 }).e, 0)
  near(orbit({ k: 1, rho: 1 }).vc / 1000, 7.92)
  assert.equal(orbit({ k: 1.42, rho: 2 }).bound, false)
  assert.equal(orbit({ k: 0.5, rho: 1.1 }).crash, true)
})

test('efflux: range 2√(h(H−h))', () => near(efflux({ H: 4, h: 1 }).range, 2 * Math.sqrt(3)))

test('gas: each process keeps its own invariant, and Q = ΔU + W', () => {
  const p = { gas: 0, n: 1, T1: 300, V1: 10, V2: 20, T2: 600 }
  const iso = gas({ ...p, process: 0 }, 1)
  near(iso.W, 8.314 * 300 * Math.LN2)
  near(iso.Q, iso.W)
  const ad = gas({ ...p, process: 1 }, 1)
  near(ad.Q, 0)
  near(ad.P * ad.V ** (5 / 3), gas({ ...p, process: 1 }, 0).P * 10 ** (5 / 3), 0.5)
  const bar = gas({ ...p, process: 2 }, 1)
  near(bar.Q / bar.W, 2.5)
  near(gas({ ...p, process: 3 }, 1).W, 0)
})

test('waves: opposite equal waves have a node every half wavelength', () => {
  const p = { A1: 1, f1: 1, A2: 1, f2: 1, phi: 180, v: 2, dir: 1 }
  for (const t of [0.1, 0.37, 0.8]) for (const x of [0, 1, 2]) near(wave(p, x, t).y, 0)
})

test('charges: equal and opposite give zero potential halfway and a field from + to −', () => {
  const p = { q1: 1, q2: -1, q3: 0, x1: 300, y1: 250, x2: 500, y2: 250, x3: 0, y3: 0 }
  const mid = field(p, 400, 250)
  near(mid.V, 0)
  near(mid.Ex, 2 * 8.99e3, 1)
  near(mid.Ey, 0)
})

test('circuit: 12 V across 1 + 3 + (6 ∥ 12) ohms', () => {
  const c = circuit({ emf: 12, r: 1, R1: 3, R2: 6, R3: 12 })
  near(c.I, 1.5)
  near(c.I2, 1)
  near(c.I3, 0.5)
})

test('crossed fields: v = E/B goes straight; E = 0 gives radius mv/qB', () => {
  const straight = particle({ kind: 0, v: 2, B: 0.1, E: 20 }, 1e-6)
  near(straight.y, 0, 1e-9)
  const p = { kind: 0, v: 2, B: 0.1, E: 0 }
  const half = particle(p, particle(p, 0).T / 2)
  near(half.y, 2 * particle(p, 0).r, 1e-6)
  assert.ok(particle({ ...p, kind: 2 }, 1e-11).y < 0, 'an electron curves the other way')
})

test('LCR: at resonance Z = R and there is no phase difference', () => {
  const p = { V: 100, f: 50, R: 40, L: 200, C: 100 }
  const at = lcr(p, lcr(p).f0)
  near(at.Z, 40)
  near(at.phi, 0)
})

test('lenses and mirrors follow the sign convention', () => {
  near(image({ kind: 0, f: 10, d: 30 }).v, 15)
  near(image({ kind: 0, f: 10, d: 30 }).m, -0.5)
  near(image({ kind: 2, f: 10, d: 30 }).v, -15)
  near(image({ kind: 2, f: 10, d: 30 }).m, -0.5)
  assert.equal(image({ kind: 3, f: 10, d: 30 }).real, false)
  assert.equal(image({ kind: 0, f: 10, d: 10 }).v, Infinity)
})

test('double slit: fringe width λD/d and the slab moves the centre', () => {
  const p = { lambda: 600, d: 0.5, D: 1, t: 2 }
  near(slit(p, 0).beta, 1.2)
  near(slit(p, slit(p, 0).shift).I, 1)
})

test('photoelectric: sodium at 400 nm', () => {
  near(photo({ metal: 1, lambda: 400 }).K, 0.82)
  assert.equal(photo({ metal: 3, lambda: 400 }).emits, false)
})

const numbers = (s: Shape) => Object.values(s).flat(2).filter(v => typeof v === 'number')

test('every experiment draws finite numbers at its defaults and at the ends of every control', () => {
  for (const { id: section, experiments } of MODULES) for (const { id: name, lab } of experiments) {
    if (!lab) continue
    const id = `${section}/${name}`
    const base = defaults(lab)
    const cases: P[] = [base]
    for (const c of lab.controls)
      for (const v of c.options ? c.options.map((_, i) => i) : [c.min!, c.max!]) cases.push({ ...base, [c.key]: v })
    for (const p of cases) {
      const d = typeof lab.duration === 'function' ? lab.duration(p) : lab.duration
      const times: number[] = d ? [0, d / 3, d] : [0]
      for (const t of times) {
        const frame = lab.view(p, t)
        const where = `${id} ${JSON.stringify(p)} t=${t}`
        assert.ok(frame.shapes.flatMap(numbers).every(Number.isFinite), `shape: ${where}`)
        for (const c of frame.curves) assert.ok(Number.isFinite(c.from) && Number.isFinite(c.to) && Number.isFinite(c.f((c.from + c.to) / 2)), `${c.title}: ${where}`)
        assert.ok(frame.equations.every(e => !/NaN|undefined/.test(e.join(' '))), `equation: ${where}`)
      }
    }
  }
})

test('saved values are clamped, and unknown pages open Mechanics', () => {
  const lab = route('#/fluids').experiment.lab!
  assert.deepEqual(fit(lab, { H: 1e9, h: 'x' }), { H: 5, h: 1 })
  assert.equal(route('#/nope').module.id, 'mechanics')
  assert.equal(route('#/optics/nope').experiment.id, route('#/optics').module.experiments[0].id)
  assert.equal(new Set(MODULES.map(m => m.id)).size, MODULES.length)
  for (const m of MODULES) assert.equal(new Set(m.experiments.map(e => e.id)).size, m.experiments.length, m.id)
})

test('every typical question points at a real experiment and a legal setting', async () => {
  const { QUESTIONS } = await import('./pyq.ts')
  const { MODULES } = await import('./modules.ts')
  for (const [id, list] of Object.entries(QUESTIONS)) {
    const [m, e] = id.split('/')
    const lab = MODULES.find(x => x.id === m)?.experiments.find(x => x.id === e)?.lab
    assert.ok(lab, `${id} is not an experiment`)
    for (const q of list) for (const [key, value] of Object.entries(q.set)) {
      const c: (typeof lab.controls)[number] | undefined = lab.controls.find(x => x.key === key)
      assert.ok(c, `${id}: no control ${key}`)
      const ok: boolean = c.options ? Number.isInteger(value) && value >= 0 && value < c.options.length : value >= c.min! && value <= c.max!
      assert.ok(ok, `${id}: ${key} = ${value} is out of range`)
    }
  }
  for (const m of MODULES) for (const e of m.experiments) if (e.lab) assert.ok(QUESTIONS[`${m.id}/${e.id}`]?.length, `${m.id}/${e.id} has no typical question`)
})
