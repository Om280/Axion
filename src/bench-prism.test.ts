import test from 'node:test'
import assert from 'node:assert/strict'
import { angles, cauchy, minimum, RAD, size, through } from './bench-prism.ts'
import { EXAMPLES, trace } from './bench.ts'
import { live, moved } from './bench-vars.ts'

const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`)

// a ray with incidence i on the left face, aimed at a point 40% of the way down it
function shoot(A: number, n: number, i: number, x0 = 100) {
  const { w, h } = size(A), th = (i - A / 2) * RAD
  const e: [number, number] = [x0 + (-w) * 0.4, h / 2 - h * 0.4]
  return through(A, n, [e[0] - 30 * Math.cos(th), e[1] - 30 * Math.sin(th)], Math.tan(th), x0)!
}

test('the face geometry has the true apex angle', () => {
  for (const A of [4, 30, 60, 90]) near((2 * Math.atan(size(A).w / size(A).h)) / RAD, A, 1e-9)
})

test('closed form: δ = i + e − A, minimum deviation 2 asin(n sin(A/2)) − A = 37.18° for 60°, 1.5', () => {
  const m = minimum(60, 1.5)!
  near(m.delta, 37.18, 0.01)
  near(m.i, 48.59, 0.01)
  const a = angles(60, 1.5, m.i)
  near(a.e, m.i, 1e-9) // symmetric passage
  near(a.delta, m.delta, 1e-9)
  assert.equal(minimum(90, 1.5), null)
})

test('the traced ray follows Snell\'s law at both faces for any incidence', () => {
  for (const i of [30, 40, 48.59, 60, 70, 80]) {
    const t = shoot(60, 1.5, i), a = angles(60, 1.5, i)
    near(t.hit.i, i, 1e-6)
    near(t.hit.e, a.e, 1e-6)
    near(t.hit.r2, a.r2, 1e-6)
    near(t.hit.delta, i + a.e - 60, 1e-6)
    near(t.hit.delta, a.delta, 1e-6)
    near(Math.atan(t.slope) / RAD, i - 30 - a.delta, 1e-6) // leaves at θ_in − δ
    assert.equal(t.hit.tir, false)
  }
})

test('minimum deviation: the ray inside runs parallel to the base and i = e', () => {
  const m = minimum(60, 1.5)!, t = shoot(60, 1.5, m.i)
  near(t.points[0][1], t.points[1][1], 1e-6)
  assert.equal(t.hit.minimum, true)
  assert.equal(shoot(60, 1.5, 70).hit.minimum, false)
  // and no other incidence gives a smaller deviation
  for (const i of [35, 42, 55, 65]) assert.ok(angles(60, 1.5, i).delta > m.delta)
})

test('total internal reflection at the second face when n sin r2 > 1 (60°, 1.5, i = 20°)', () => {
  const a = angles(60, 1.5, 20)
  near(a.r2, 46.82, 0.01) // 60° − asin(sin 20° / 1.5)
  assert.equal(a.tir, true)
  assert.ok(1.5 * Math.sin(a.r2 * RAD) > 1)
  const t = shoot(60, 1.5, 20)
  assert.equal(t.hit.tir, true)
  assert.ok(t.bounces.length >= 1)
  assert.ok(t.points.length >= 3) // entry, the reflection, and wherever it then leaves
  assert.ok(Math.asin(1 / 1.5) / RAD < t.hit.r2) // beyond the critical angle 41.8°
  // a 90° prism of glass 1.5 reflects a horizontal ray (i = 45°) totally; the old shortcut said "no ray"
  assert.equal(shoot(90, 1.5, 45).hit.tir, true)
})

test('thin prism: δ ≈ (n − 1)A', () => {
  const t = through(4, 1.5, [70, 0], 0, 100)!
  near(t.hit.delta, 0.5 * 4, 0.04)
  near(-Math.atan(t.slope) / RAD, 2, 0.04)
})

test('dispersion: n falls with wavelength, violet is bent most', () => {
  near(cauchy(1.5, 0.589), 1.5, 1e-12)
  assert.ok(cauchy(1.5, 0.4) > cauchy(1.5, 0.546) && cauchy(1.5, 0.546) > cauchy(1.5, 0.7))
  const d = (um: number) => angles(60, cauchy(1.5, um), 48.59).delta
  assert.ok(d(0.4) > d(0.546) && d(0.546) > d(0.7))
  assert.ok(d(0.4) - d(0.7) < 3) // a few degrees of spread
})

test('the bench traces prisms for real, also for light going left, and misses are passed through', () => {
  const b = EXAMPLES.Prism()
  const r = trace(b, 0, Math.tan(18.6 * RAD))
  assert.equal(r.prisms[0].minimum, true)
  near(r.prisms[0].delta, 37.18, 0.05)
  const miss = trace(b, 80, 0)
  assert.equal(miss.prisms.length, 0)
  assert.equal(miss.slope, 0)
  const mirrored = { ...b, elements: [{ ...b.elements[0], x: 60 }, { id: 'm', kind: 'mirror' as const, x: 100, f: 0 }] }
  const back = trace(mirrored, 0, Math.tan(18.6 * RAD))
  assert.equal(back.prisms.length, 2) // out and back
})

test('variables: marked values are replaced, stale marks are dropped', () => {
  const b = EXAMPLES.Prism(), id = b.elements[0].id
  const s = moved(b, [`${id}.n`, 'obj.angle'], (key, now) => (key.endsWith('n') ? 2 : now + 1))
  assert.equal(s.elements[0].n, 2)
  assert.equal(s.angle, b.angle + 1)
  const lens = { ...EXAMPLES['Single lens']() }
  const f = moved(lens, [`${lens.elements[0].id}.f`], (_, now) => now * 2)
  assert.equal(f.elements[0].f, 50)
  assert.deepEqual(live(b, { [`${id}.n`]: 1.5, 'gone.n': 1, 'obj.h': 3 }), [`${id}.n`, 'obj.h'])
})

test('image through a thin prism sits at the thin-prism shift (n − 1) A u, from the traced rays', async () => {
  const { analyse, newElement } = await import('./bench.ts')
  const b = { v: 1 as const, far: false, point: true, x: 0, h: 0, angle: 0, elements: [newElement('prism', 50, 0, { apex: 2, n: 1.5 })] }
  const im = analyse(b).images[0]
  near(im.height, 0.5 * 2 * RAD * 50, 0.08) // the object seems moved towards the apex
  near(im.x, 0, 1)
  assert.equal(im.real, false)
})

test('meetPoint: two lines meet where both pass; one line gives its foot nearest to the source; parallel lines never meet', async () => {
  const { meetPoint } = await import('./bench.ts')
  const p = meetPoint([{ p: [10, 1], d: [1, -0.1] }, { p: [10, -1], d: [1, 0.1] }], [0, 0])!
  near(p[0], 20, 1e-9); near(p[1], 0, 1e-9)
  const q = meetPoint([{ p: [10, 2], d: [1, 0] }], [0, 5])!
  near(q[0], 0, 1e-9); near(q[1], 2, 1e-9)
  assert.equal(meetPoint([{ p: [0, 1], d: [1, 0] }, { p: [0, -1], d: [1, 0] }], [0, 0]), null)
})

test('a thick prism image lies close to every emergent ray, a far object is imaged at infinity', async () => {
  const { analyse, newElement, startsOf, trace } = await import('./bench.ts')
  const b = { v: 1 as const, far: false, point: true, x: 0, h: 0, angle: 0, elements: [newElement('prism', 60, 0, { apex: 60, n: 1.5 })] }
  const im = analyse(b).images[0]
  for (const [y, u] of startsOf(b)) {
    const r = trace(b, y, u), [x, h] = r.points.at(-1)!, d = Math.hypot(1, r.slope)
    if (r.dir !== 1) continue // turned back by total reflection: not part of the bundle
    assert.ok(Math.abs((im.x - x) * r.slope - (im.height - h) * r.dir) / d < 6, 'marker near the backward extension')
  }
  assert.equal(analyse({ ...b, far: true, point: false, elements: [newElement('prism', 60, 0, { apex: 4, n: 1.5 })] }).images[0].s, Infinity)
})
