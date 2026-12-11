import test from 'node:test'
import assert from 'node:assert/strict'
import { question } from './landing-question.ts'
import { projectile } from './labs-energy.ts'

test('the landing question has one right option, the lab’s range, and four distinct choices', () => {
  for (const p of [{ u: 20, angle: 45, h: 5 }, { u: 12, angle: 30, h: 20 }, { u: 35, angle: 60, h: 0.5 }]) {
    const os = question(p)
    assert.equal(os.filter(o => o.right).length, 1)
    assert.equal(os.find(o => o.right)!.value, projectile(p).range)
    assert.equal(new Set(os.map(o => o.value.toFixed(1))).size, 4)
  }
})
