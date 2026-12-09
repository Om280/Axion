import { test } from 'node:test'
import assert from 'node:assert/strict'
import { equipotentials, fieldLines, levelsFor } from './fields-lines.ts'
import { EXAMPLES, fieldAt, HEIGHT, WIDTH } from './fields.ts'

const dipole = EXAMPLES['Dipole field']()
const E = (x: number, y: number): [number, number] => { const f = fieldAt(dipole, x, y); return [f.Ex, f.Ey] }

test('field lines leave the positive charge and mostly end on the negative one', () => {
  const lines = fieldLines(E, dipole.charges, WIDTH, HEIGHT)
  assert.ok(lines.length >= 4 && lines.length <= 120)
  const plus = dipole.charges[0], minus = dipole.charges[1]
  for (const l of lines) assert.ok(Math.hypot(l.pts[0][0] - plus.x, l.pts[0][1] - plus.y) < 0.15)
  const ends = lines.filter(l => { const e = l.pts.at(-1)!; return Math.hypot(e[0] - minus.x, e[1] - minus.y) < 0.15 })
  assert.ok(ends.length >= lines.length / 3)
  // the arrow points along the field
  for (const l of lines) { const [ex, ey] = E(l.arrow.x, l.arrow.y); assert.ok(ex * l.arrow.dx + ey * l.arrow.dy > 0) }
  for (const l of lines) for (const [x, y] of l.pts) assert.ok(x >= 0 && x <= WIDTH && y >= 0 && y <= HEIGHT)
})

test('only negative charges: lines come in, arrows still follow the field', () => {
  const w = { ...dipole, charges: [{ ...dipole.charges[1] }] }
  const En = (x: number, y: number): [number, number] => { const f = fieldAt(w, x, y); return [f.Ex, f.Ey] }
  const lines = fieldLines(En, w.charges, WIDTH, HEIGHT)
  assert.ok(lines.length > 0)
  for (const l of lines) { const [ex, ey] = En(l.arrow.x, l.arrow.y); assert.ok(ex * l.arrow.dx + ey * l.arrow.dy > 0) }
  assert.deepEqual(fieldLines(En, [], WIDTH, HEIGHT), [])
})

test('line count is capped', () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ x: 0.5 + (i % 8), y: 0.5 + Math.floor(i / 8), q: 5 }))
  assert.ok(fieldLines(() => [1, 0], many, WIDTH, HEIGHT).length <= 120)
})

test('levels are evenly spaced multiples of a round step', () => {
  const { levels, step } = levelsFor(Array.from({ length: 100 }, (_, i) => i - 50), 10)
  assert.ok(levels.length >= 5 && levels.length <= 20)
  for (let i = 1; i < levels.length; i++) assert.ok(Math.abs(levels[i] - levels[i - 1] - step) < 1e-9)
  assert.ok(levels.includes(0))
  assert.deepEqual(levelsFor([3, 3, 3]).levels, [])
})

test('equipotentials of a dipole: zero line on the bisector, points on each contour have that potential', () => {
  const { levels, segs } = equipotentials((x, y) => fieldAt(dipole, x, y).V, WIDTH, HEIGHT)
  assert.ok(levels.length >= 5)
  const zero = segs[levels.findIndex(l => Math.abs(l) < 1e-9)]
  assert.ok(zero.length > 20)
  // (a grid point right on a charge has no potential; the little artefact there sits under the charge's symbol)
  for (const s of zero.filter(s => Math.hypot(s[0] - 3, s[1] - 2.5) > 0.2 && Math.hypot(s[0] - 5, s[1] - 2.5) > 0.2)) assert.ok(Math.abs(s[0] - 4) < 0.06 && Math.abs(s[2] - 4) < 0.06)
  levels.forEach((l, k) => {
    for (const s of segs[k].filter((s, i) => i % 3 === 0 && Math.hypot(s[0] - 3, s[1] - 2.5) > 0.6 && Math.hypot(s[0] - 5, s[1] - 2.5) > 0.6)) {
      const v = fieldAt(dipole, (s[0] + s[2]) / 2, (s[1] + s[3]) / 2).V
      assert.ok(Math.abs(v - l) < Math.abs(l) * 0.3 + 3, `${v} vs ${l}`)
    }
  })
})
