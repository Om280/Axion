import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyse, EXAMPLES, newElement, parseBench, sequence, trace, type Bench } from './bench.ts'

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
