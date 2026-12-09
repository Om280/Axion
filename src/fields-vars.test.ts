import { test } from 'node:test'
import assert from 'node:assert/strict'
import { E_C, EXAMPLES, MP } from './fields.ts'
import { chargeUnit, massUnit, scaled, speedUnit, units } from './fields-units.ts'
import { liveKeys, moved, reset } from './fields-vars.ts'
import { mask } from './lab.ts'

test('auto-ranged units', () => {
  assert.equal(scaled(0.01, 'T').name, 'mT')
  assert.equal(scaled(2e-5, 'T').name, 'µT')
  assert.equal(scaled(1e4, 'V/m').name, 'kV/m')
  assert.equal(scaled(1e-13, 'm').name, 'fm')
  assert.equal(chargeUnit(-E_C).name, 'e')
  assert.equal(chargeUnit(5e-9).name, 'nC')
  assert.equal(massUnit(MP).name, 'u')
  assert.equal(massUnit(1e-6).name, 'mg')
  assert.equal(speedUnit(1.5e6).name, '×10⁶ m/s')
  const u = units()
  assert.equal(u.eng(0.01, 'T'), '10 mT')
  assert.equal(u.energy(4.15e-16), '415 aJ = 2.59 keV')
})

test('start and probe readouts reuse the units of the real one, so they can be masked against each other', () => {
  const real = units(), start = units(real.used), probe = units(real.used)
  const text = (u: ReturnType<typeof units>, B: number) => `B = ${u.eng(B, 'T')}, v = ${u.speed(B * 1e8)}`
  const now = text(real, 0.03) // 30 mT, 3 ×10⁶ m/s
  // marked at 20 mT: the start text is written in mT as well, and 0.03 / 0.02 = 1.5
  assert.equal(mask(now, text(start, 0.02), text(probe, 0.05)), 'B = ×1.50 mT, v = ×1.50 ×10⁶ m/s')
})

test('marked values: reset to the marked value, moved by nudge, dropped when the item is gone', () => {
  const w = EXAMPLES['Velocity selector']()
  const [e, b] = w.regions
  const keys = liveKeys(w)
  assert.ok(keys.includes('span') && keys.includes(`${e.id}.value`) && keys.includes(`${w.particles[1].id}.vx`))
  const vars = { [`${e.id}.value`]: 2e4, span: 1e-5 }
  const start = reset(w, vars)
  assert.equal(start.regions[0].value, 2e4)
  assert.equal(start.span, 1e-5)
  assert.equal(start.regions[1].value, b.value) // not marked: untouched
  const probe = moved(w, vars)
  assert.notEqual(probe.regions[0].value, e.value)
  assert.ok(probe.span > 0 && probe.span !== w.span)
  assert.equal(probe.regions[1].value, b.value)
  assert.equal(probe.particles[0].vx, w.particles[0].vx)
  assert.ok(!liveKeys({ ...w, regions: [b] }).includes(`${e.id}.value`))
})

test('kit variables mark the particles they create', async () => {
  const { kitKeys } = await import('./fields-vars.ts')
  const ps = [{ id: 'a' }, { id: 'b' }]
  assert.deepEqual(kitKeys(ps, { speed: true, q: true }, 'speed'), ['a.vx', 'a.vy', 'a.q', 'b.vx', 'b.vy', 'b.q'])
  assert.deepEqual(kitKeys(ps, { spread: true }, 'position'), [])
  assert.deepEqual(kitKeys(ps, { spread: true, m: true }, 'angle'), ['a.vx', 'a.vy', 'a.m', 'b.vx', 'b.vy', 'b.m'])
})
