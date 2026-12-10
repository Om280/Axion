import test from 'node:test'
import assert from 'node:assert/strict'
import { field, lines, trace } from './landing-field.ts'

test('the field of one charge points away and falls as 1/r²', () => {
  const a = field([{ x: 0, y: 0, q: 1 }], 2, 0), b = field([{ x: 0, y: 0, q: 1 }], 4, 0)
  assert.ok(a.ex > 0 && Math.abs(a.ey) < 1e-12)
  assert.ok(Math.abs(a.ex / b.ex - 4) < 1e-5)
})

test('a line from + ends on − in a dipole, and every line is drawn once', () => {
  const cs = [{ x: 200, y: 200, q: 1 }, { x: 400, y: 200, q: -1 }]
  const pts = trace(cs, 210, 200, 1, 600, 400)
  const ex = pts.at(-2)!, ey = pts.at(-1)!
  assert.ok(Math.hypot(ex - 400, ey - 200) < 12, `ends at ${ex}, ${ey}`)
  // no line is drawn twice: one started at − never ends on +
  const all = lines(cs, 600, 400, 8)
  assert.ok(all.length >= 8)
  for (const l of all) if (Math.hypot(l[0] - 400, l[1] - 200) < 12) assert.ok(Math.hypot(l.at(-2)! - 200, l.at(-1)! - 200) > 11)
})
