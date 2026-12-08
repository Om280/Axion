import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alongPath, G, rad, senses, simulate, type Block, type Kind, type Sample, type Scene } from './physics.ts'
import { emptyScene, EXAMPLES, newBlock, parseScene, pulleyAtEnd } from './scene.ts'

const incline = { id: 'i', x: 0, y: 0.5, len: 8, angle: 30 }
const block = (o: Partial<Block> = {}) => newBlock({ id: 'b', mus: 0, muk: 0, surf: 'i', s: 4, ...o })
const on = (b: Block, o: Partial<Scene> = {}) => emptyScene({ surfaces: [incline], blocks: [b], ...o })
const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)
const start = (scene: Scene, id = 'b') => simulate(scene).samples[id][0]
const up = (s: Sample) => s.ax * Math.cos(rad(30)) + s.ay * Math.sin(rad(30))
const mag = (s: Sample, kind: Kind) => s.forces.filter(f => f.kind === kind).reduce((t, f) => t + Math.hypot(f.fx, f.fy), 0)
const push = (m: number, angle = 0) => [{ id: 'F', mag: m, angle, at: null }]
const hit = (m: number, at = 0.5, angle = 0) => [{ id: 'J', mag: m, angle, at }]
const floor = { id: 'i', x: 0, y: 1, len: 30, angle: 0 }

test('frictionless incline: a = g sin θ', () => near(up(start(on(block()))), -G / 2))

test('static friction holds the block when μs ≥ tan θ', () => {
  const s = start(on(block({ mus: 0.7, muk: 0.5 })))
  assert.ok(s.sticking)
  near(up(s), 0)
  near(mag(s, 'friction'), G)
})

test('slides down at 0.78 m/s² with a push and kinetic friction', () => {
  const s = start(on(block({ mus: 0.3, muk: 0.25, forces: push(4) })))
  near(up(s), -0.778)
  near(mag(s, 'normal'), 16.97)
  near(mag(s, 'friction'), 4.24)
})

test('friction switch gives the smooth answer and keeps the coefficients', () => {
  const scene = on(block({ mus: 0.7, muk: 0.5 }), { smooth: true })
  near(up(start(scene)), -G / 2)
  assert.equal(scene.blocks[0].mus, 0.7)
})

test('large push up the slope: friction points down the slope', () => {
  const s = start(on(block({ mus: 0.3, muk: 0.25, forces: push(30) })))
  assert.ok(up(s) > 0 && s.forces.find(f => f.kind === 'friction')!.fx < 0)
})

test('launched up a rough slope: stops, then stays', () => {
  const end = simulate(on(block({ mus: 0.8, muk: 0.5, v0: 3, s: 1 }))).samples.b.at(-1)!
  assert.ok(end.sticking)
  near(end.vx, 0)
  near(end.x / Math.cos(rad(30)) - 1, 9 / (2 * G * (0.5 + 0.5 * Math.cos(rad(30)))), 0.03)
})

test('slides from an incline onto a flat surface, speed kept, positive sense kept', () => {
  const scene = on(block(), { surfaces: [incline, { id: 'flat', x: -6, y: 0.5, len: 6, angle: 0 }] })
  const run = simulate(scene)
  const d = senses(scene, run).b
  assert.equal(d, -1)
  const { v } = alongPath(scene, 'b', run.samples.b, d)
  assert.ok(v[100] > v[50] && v[50] > 0)
  near(v[run.samples.b.findIndex(s => s.surf === 'flat')], Math.sqrt(2 * (G / 2) * 4), 0.05)
})

test('dropped block lands on a surface', () => {
  const flat = { id: 'flat', x: 0, y: 1, len: 6, angle: 0 }
  const end = simulate(on(block({ surf: null, x: 2, y: 3 }), { surfaces: [flat] })).samples.b.at(-1)!
  assert.equal(end.surf, 'flat')
  near(end.y, 1)
})

test('strong upward pull lifts the block off', () => {
  const r = simulate(on(block({ forces: push(50, 90) }))).samples.b
  assert.equal(mag(r[0], 'normal'), 0)
  assert.equal(r[5].surf, null)
})

test('Atwood machine: a = Δm g / Σm, T = 2 m1 m2 g / Σm, matching senses', () => {
  const scene = EXAMPLES['Atwood machine']()
  const run = simulate(scene)
  near(run.samples.b1[0].ay, -G / 5)
  near(run.samples.b2[0].ay, G / 5)
  near(mag(run.samples.b1[0], 'tension'), (2 * 3 * 2 * G) / 5)
  near(run.samples.b1[100].ay, -G / 5)
  const d = senses(scene, run)
  assert.deepEqual([d.b1, d.b2], [-1, 1])
})

test('table and hanging block: smooth, rough, and held by static friction', () => {
  const scene = EXAMPLES['Table and hanging block']()
  near(start({ ...scene, smooth: true }, 'b1').ax, (2 * G) / 5)
  near(start(scene, 'b1').ax, ((2 - 0.25 * 3) * G) / 5)
  scene.blocks[0] = { ...scene.blocks[0], mus: 0.8, muk: 0.7 }
  const s = start(scene, 'b1')
  near(s.ax, 0)
  near(mag(s, 'friction'), 2 * G)
})

test('hanging block lands: the string goes slack and the other block coasts', () => {
  const scene = { ...EXAMPLES['Table and hanging block'](), smooth: true }
  const r = simulate(scene).samples
  const landed = r.b2.findIndex(s => s.surf === 'ground')
  assert.ok(landed > 0)
  const after = r.b1[landed + 10]
  near(mag(after, 'tension'), 0)
  near(after.ax, 0)
  assert.ok(after.vx > 1)
})

test('incline with a pulley at the top', () => {
  const p = pulleyAtEnd(incline, 1)
  const scene = on(block({ mass: 2 }), {
    pulleys: [{ id: 'p', ...p }],
    blocks: [block({ mass: 2 }), newBlock({ id: 'c', mass: 3, x: p.x + 0.45, y: 1.5 })],
    strings: [{ id: 't', a: 'b', b: 'c', over: 'p' }],
  })
  near(up(start(scene)), (3 * G - 2 * G / 2) / 5)
})

test('blocks in contact move together: R = m2 F / Σm on a smooth floor', () => {
  const scene = { ...EXAMPLES['Two blocks pushed'](), smooth: true }
  const r = simulate(scene).samples
  for (const i of [0, 120]) {
    near(r.b1[i].ax, 5)
    near(r.b2[i].ax, 5)
    near(mag(r.b2[i], 'contact'), 10)
  }
})

test('elastic collision of equal blocks swaps velocities', () => {
  const flat = { id: 'i', x: 0, y: 1, len: 10, angle: 0 }
  const scene = on(block({ v0: 3, s: 1 }), { e: 1, surfaces: [flat], blocks: [block({ v0: 3, s: 1 }), block({ id: 'c', s: 3 })] })
  const r = simulate(scene).samples
  near(r.b[240].vx, 0, 0.05)
  near(r.c[240].vx, 3, 0.05)
})

test('given acceleration reports the force needed to produce it', () => {
  const flat = { id: 'i', x: 0, y: 1, len: 10, angle: 0 }
  const s = start(on(block({ accel: 2, muk: 0.25, mus: 0.3 }), { surfaces: [flat] }))
  near(s.ax, 2)
  near(mag(s, 'drive'), 2 * 2 + 0.25 * 2 * G)
})

test('two different given accelerations on one string are flagged', () => {
  const scene = EXAMPLES['Atwood machine']()
  scene.blocks = scene.blocks.map(b => ({ ...b, accel: -2 }))
  assert.ok(simulate(scene).conflict) // both pulled down: the string would have to stretch
  assert.ok(!simulate(EXAMPLES['Atwood machine']()).conflict)
})

test('a velocity given to a hanging block with a = 0 is held', () => {
  const scene = EXAMPLES['Atwood machine']()
  scene.blocks[1] = { ...scene.blocks[1], vy0: 1, accel: 0 }
  const r = simulate(scene).samples
  near(r.b2[100].vy, 1)
  near(r.b1[100].vy, -1)
})

test('a velocity given to one tied block moves the whole system with it', () => {
  const scene = { ...EXAMPLES['Table and hanging block'](), smooth: true }
  scene.blocks[0] = { ...scene.blocks[0], v0: -2 }
  const run = simulate(scene)
  near(run.samples.b1[1].vx, -2, 0.05)
  near(run.samples.b2[1].vy, 2, 0.05)
  assert.ok(!run.conflict)
})

test('saved configurations round-trip', () => {
  for (const make of Object.values(EXAMPLES)) {
    const scene = make()
    assert.deepEqual(parseScene(JSON.stringify(scene)), scene)
  }
})

test('bad files are rejected', () => {
  const good = EXAMPLES['Atwood machine']()
  const reject = (o: unknown) => assert.throws(() => parseScene(JSON.stringify(o)))
  reject({})
  reject({ ...good, v: 2 })
  reject({ ...good, blocks: [{ ...good.blocks[0], mass: -1 }] })
  reject({ ...good, blocks: [{ ...good.blocks[0], mass: null }] })
  reject({ ...good, strings: [{ id: 'z', a: 'b1', b: 'gone', over: null }] })
  reject({ ...good, blocks: [good.blocks[0], good.blocks[0]] })
  assert.throws(() => parseScene('not json'))
})
