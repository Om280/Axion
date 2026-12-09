import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyse, describe, deviation, displacement, EXAMPLES, newElement, parseBench, sequence, trace, type Bench } from './bench.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)
const bench = (x: number, ...elements: Bench['elements']): Bench => ({ v: 1, far: false, x, h: 10, angle: 3, elements })

test('one lens and one concave mirror agree with the textbook formulae', () => {
  const lens = analyse(bench(70, newElement('lens', 100, 10))).images[0]
  near(lens.s, 15)
  near(lens.height, -5)
  assert.equal(lens.real, true)
  const mirror = analyse(bench(70, newElement('mirror', 100, 10))).images[0]
  near(mirror.x, 85) // 15 cm in front of the mirror
  near(mirror.height, -5)
})

test('plane mirror: image as far behind as the object is in front, same size', () => {
  const i = analyse(bench(60, newElement('mirror', 100, 0))).images[0]
  near(i.x, 140)
  near(i.height, 10)
  assert.equal(i.real, false)
})

test('two lenses apart: 1/F = 1/f1 + 1/f2 − d/(f1 f2)', () => {
  const b = { ...EXAMPLES['Two lenses'](), far: true }
  near(-1 / analyse(b).M[2], 1 / (1 / 30 + 1 / 40 - 20 / (30 * 40)))
})

test('telescopes: angular magnification −fo/fe, final rays parallel', () => {
  const kepler = analyse(EXAMPLES['Astronomical telescope']())
  near(kepler.M[3], -4)
  assert.equal(kepler.images[1].s, Infinity)
  near(analyse(EXAMPLES['Galilean telescope']()).M[3], 4)
})

test('microscope: final image at infinity, magnifying power (v/u)(25/fe) = 20', () => {
  const a = analyse(EXAMPLES['Compound microscope']())
  assert.equal(a.images[1].s, Infinity)
  // light leaving upwards comes from an image below the axis, hence the minus
  near(-25 * a.M[2], -20)
})

test('a mirror sends light back through the lens', () => {
  const met = sequence(EXAMPLES['Lens and mirror']())
  assert.deepEqual(met.map(m => [m.e.kind, m.dir]), [['lens', 1], ['mirror', 1], ['lens', -1]])
})

test('traced rays from the object tip all pass through the computed image', () => {
  const b = bench(40, newElement('lens', 100, 25), newElement('lens', 160, 30))
  const image = analyse(b).images.at(-1)!
  for (const slope of [0, -0.1, -0.2]) {
    const r = trace(b, b.h, slope)
    const [x, y] = r.points.at(-1)!
    near(y + r.slope * r.dir * (image.x - x), image.height, 1e-6)
  }
})

test('examples save and load; bad files are refused', () => {
  for (const make of Object.values(EXAMPLES)) {
    const b = make()
    assert.deepEqual(parseBench(JSON.stringify(b)), b)
  }
  assert.throws(() => parseBench('{}'))
  assert.throws(() => parseBench(JSON.stringify(bench(10, newElement('lens', 50, 0)))))
})

const ex = (name: string) => EXAMPLES[name]()
const last = (b: Bench) => analyse(b).images.at(-1)!

test('thin lens, magnification and the three rules: 1/v − 1/u = 1/f, m = v/u', () => {
  // f = 25, u = 60 → v = 1 / (1/25 − 1/60) = 300/7; the object (x = 40) is 60 cm before the lens
  const i = last(ex('Single lens'))
  near(i.s, 300 / 7)
  near(i.m, -(300 / 7) / 60)
  near(i.height, -(300 / 7 / 60) * 10)
  assert.equal(i.real, true)
  // u inside the focus: virtual, upright, magnified: f = 25, u = 10 → v = −50/3, m = 5/3
  const v = last({ ...ex('Single lens'), x: 90 })
  near(v.s, -50 / 3)
  near(v.m, 5 / 3)
  assert.equal(v.real, false)
  assert.match(describe({ ...ex('Single lens'), x: 90 }, v), /virtual, upright, magnified/)
  assert.match(describe(ex('Single lens'), i), /real, inverted, diminished/)
})

test('equivalent focal length: 1/F = 1/f1 + 1/f2 − d/(f1 f2), in contact and apart', () => {
  near(analyse(ex('Two lenses in contact')).F, 12) // 1/20 + 1/30
  near(analyse(ex('Two lenses')).F, 1 / (1 / 30 + 1 / 40 - 20 / (30 * 40)))
  // contact: object at u = 60 from a pair of F = 12: v = 15, m = −1/4
  const i = last(ex('Two lenses in contact'))
  near(i.s, 15)
  near(i.m, -0.25)
})

test('lens and plane mirror: image back at x = 20, upright, twice the size', () => {
  const i = last(ex('Lens and plane mirror'))
  near(i.x, 20)
  near(i.m, 2)
  near(i.height, 20)
  assert.equal(i.real, true)
})

test('a lens silvered at the back is a concave mirror of focal length f/2', () => {
  const b = ex('Silvered lens (acts as a mirror)')
  const i = last(b)
  // u = 40 in front of a mirror with f = 10 → v = 40/3 in front, m = −1/3
  near(i.x, 100 - 40 / 3)
  near(i.m, -1 / 3)
  const mirror = analyse({ ...b, elements: [newElement('mirror', 100, 10)] }).images[0]
  near(mirror.x, i.x)
})

test('displacement method: lens positions u = (D ± d)/2 and f = (D² − d²)/4D', () => {
  const d = displacement(100, 24)!
  near(d.u1, 40); near(d.u2, 60); near(d.d, 20)
  near((100 * 100 - d.d * d.d) / 400, 24)
  assert.equal(displacement(90, 24), null)
  // both positions put a sharp image on the screen at x = 110
  for (const x of [10 + d.u1, 10 + d.u2]) {
    const b = ex('Displacement method')
    b.elements[0].x = x
    near(last(b).s, 0)
  }
  assert.match(describe(ex('Displacement method'), last(ex('Displacement method'))), /falls on the screen/)
  const off = ex('Displacement method')
  off.elements[1].x = 130
  assert.match(describe(off, last(off)), /blurred/)
})

test('glass slab: the object seems t (1 − 1/n) nearer, same size; rays pass through that image', () => {
  const b = ex('Glass slab')
  const i = last(b)
  near(i.x, 20 + 9 * (1 - 1 / 1.5))
  near(i.m, 1)
  assert.equal(i.real, false)
  for (const slope of [0, -0.05, 0.05]) {
    const r = trace(b, b.h, slope)
    const [x, y] = r.points.at(-1)!
    assert.equal(r.points.length, 3)
    near(y + r.slope * (i.x - x), i.height, 1e-9)
  }
})

test('prism: minimum deviation δ = 2 asin(n sin(A/2)) − A (60°, 1.5 → 37.2°), thin prism (n − 1)A', () => {
  const b = ex('Prism')
  near(deviation(b.elements[0]), (37.18 * Math.PI) / 180, 1e-3)
  // a horizontal ray meets the first face at i = A/2 = 30°, not at minimum deviation: r1 = 19.47°, e = 77.1°, δ = i + e − A = 47.1° (true trace)
  near(trace(b, 0, 0).slope, -Math.tan((47.1 * Math.PI) / 180), 2e-3)
  const thin = newElement('prism', 60, 0, { apex: 4, n: 1.5 })
  near(deviation(thin), (0.5 * 4 * Math.PI) / 180, 1e-4)
  // a point object seen through the thin prism sits at about the same distance, raised by about δ·u (the image is taken from the traced rays, so only about)
  const p = last({ ...bench(20, thin), point: true })
  near(p.x, 20, 1.5)
  near(p.height, 40 * Math.tan(deviation(thin)), 0.15)
  assert.ok(Number.isNaN(deviation(newElement('prism', 60, 0, { apex: 90, n: 1.5 }))))
})

test('aperture stops rays outside its opening; a screen ends the path', () => {
  const b = ex('Lens, aperture and screen')
  near(last(b).s, 0) // object 40 from f = 20: v = 40 → on the screen
  near(last(b).m, -1)
  assert.equal(trace(b, 10, 0).ended, true) // parallel ray at 10 cm is stopped by the 5 cm opening... after the lens it is bent to the focus
  assert.equal(trace(b, 3, 0).points.at(-1)![0], 100)
  assert.equal(trace(b, 10, 0).points.at(-1)![0], 100)
})

test('a point object has no size; old benches without it still open', () => {
  const p = last({ ...ex('Single lens'), point: true })
  assert.ok(Number.isNaN(p.m))
  near(p.height, 0)
  const old = JSON.stringify({ v: 1, far: false, x: 40, h: 10, angle: 3, elements: [{ id: 'a', kind: 'lens', x: 100, f: 25 }] })
  assert.equal(parseBench(old).point, false)
  assert.equal(parseBench(old).elements[0].f, 25)
})
