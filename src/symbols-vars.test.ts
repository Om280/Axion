import test from 'node:test'
import assert from 'node:assert/strict'
import { MODULES } from './modules.ts'
import { symbolName } from './lab.ts'

const labs = MODULES.flatMap(m => m.experiments).filter(e => e.lab)

test('every control of every experiment has a real symbol', () => {
  for (const e of labs) for (const c of e.lab!.controls) {
    const s = symbolName(c.key)
    assert.ok(s.length > 0, `${e.id}.${c.key}`)
    if (c.key.length > 1 && !c.options) assert.notEqual(s, c.key, `${e.id}.${c.key} is shown as its raw key`)
  }
})

test('no two controls of one experiment share a symbol', () => {
  for (const e of labs) {
    const seen = new Map<string, string>()
    for (const c of e.lab!.controls.filter(c => !c.options)) {
      const s = symbolName(c.key)
      assert.ok(!seen.has(s), `${e.id}: ${c.key} and ${seen.get(s)} are both ${s}`)
      seen.set(s, c.key)
    }
  }
})

test('conventions', () => {
  assert.deepEqual(['rhos', 'lambda', 'Ig', 'Vp', 'm1', 'theta', 'h'].map(symbolName), ['ρₛ', 'λ', 'I_g', 'Vₚ', 'm₁', 'θ', 'h'])
})
