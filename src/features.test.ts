import { test } from 'node:test'
import assert from 'node:assert/strict'
import { energies, G, simulate, type Block, type Sample, type Scene } from './physics.ts'
import { emptyScene, EXAMPLES, newBlock, parseScene, withValues } from './scene.ts'
import { mask, symbolName } from './lab.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)
const floor = { id: 'i', x: 0, y: 1, len: 30, angle: 0 }
const incline = { id: 'i', x: 0, y: 0.5, len: 8, angle: 30 }
const block = (o: Partial<Block> = {}) => newBlock({ id: 'b', mus: 0, muk: 0, surf: 'i', s: 4, ...o })
const world = (o: Partial<Scene>) => emptyScene({ surfaces: [floor], blocks: [block()], ...o })
const hit = (m: number, at = 0.5, angle = 0) => [{ id: 'J', mag: m, angle, at }]
const biggest = (s: Sample) => Math.max(...s.forces.map(f => Math.hypot(f.fx, f.fy)))
const slope = (s: Sample) => s.ax * Math.cos(Math.PI / 6) + s.ay * Math.sin(Math.PI / 6)

test('impulse on a rough floor: v = J/m, then it slides v²/2μg and stops', () => {
  const run = simulate(world({ blocks: [block({ mus: 0.3, muk: 0.25, forces: hit(8) })] }))
  const r = run.samples.b
  near(r[100].vx, 0)
  near(r[121].vx, 4, 0.05)
  near(r.at(-1)!.x - 4, 16 / (2 * 0.25 * G), 0.05)
  near(run.impacts[0].dv.b.x, 4)
  assert.ok(r.every(s => biggest(s) < 100), 'no spike in the recorded forces')
})

test('impulse through a string: shared when it pulls taut, not when it goes slack', () => {
  const after = (angle: number) => {
    const scene = { ...EXAMPLES['Table and hanging block'](), smooth: true }
    scene.blocks[0] = { ...scene.blocks[0], forces: hit(10, 0, angle) }
    return simulate(scene).impacts[0].dv
  }
  near(after(180).b1.x, -2)
  near(after(180).b2.y, 2)
  near(after(0).b1.x, 10 / 3)
  near(after(0).b2.y, 0)
})

test('spring: period 2π√(m/k), amplitude held for 10 s', () => {
  const scene = world({ smooth: true, blocks: [block({ s: 6 })], springs: [{ id: 'k', a: 'b', b: null, x: 3, y: 1.3, k: 200, L0: 2 }] })
  const r = simulate(scene).samples.b
  const peaks = r.flatMap((s, i) => (i > 0 && i < r.length - 1 && s.x > r[i - 1].x && s.x >= r[i + 1].x ? [i / 240] : []))
  near((peaks.at(-1)! - peaks[0]) / (peaks.length - 1), 2 * Math.PI * Math.sqrt(2 / 200), 0.005)
  near(Math.max(...r.slice(-240).map(s => s.x)) - 5, 1, 0.01)
})

test('two blocks on a spring conserve momentum', () => {
  const scene = world({
    smooth: true,
    blocks: [block({ s: 5, mass: 1, v0: 2 }), block({ id: 'c', s: 8, mass: 3 })],
    springs: [{ id: 'k', a: 'b', b: 'c', x: 0, y: 0, k: 50, L0: 3 }],
  })
  const r = simulate(scene).samples
  for (const i of [100, 300, 450]) near(r.b[i].vx + 3 * r.c[i].vx, 2, 0.001)
})

test('hanging spring oscillates about mg/k', () => {
  const scene = world({ surfaces: [], blocks: [block({ surf: null, x: 5, y: 3 })], springs: [{ id: 'k', a: 'b', b: null, x: 5, y: 5.3, k: 100, L0: 2 }] })
  const ys = simulate(scene).samples.b.map(s => s.y)
  near((Math.max(...ys) + Math.min(...ys)) / 2, 3 - (2 * G) / 100, 0.01)
})

const stack = (F: number) => {
  const scene = EXAMPLES['Stacked blocks']()
  scene.blocks[1] = { ...scene.blocks[1], forces: [{ id: 'f1', mag: F, angle: 0, at: null }] }
  return scene
}

test('stacked blocks move together below μs g (m + M)', () => {
  const r = simulate(stack(12)).samples
  near(r.b1[100].ax, 3)
  near(r.b2[100].ax, 3)
  near(r.b1[0].forces.find(f => f.key === 'f')!.fx, 3)
  near(r.b2[0].forces.find(f => f.key === 'N')!.fy, 4 * G)
})

test('stacked blocks slip above it, and the top one falls off the back', () => {
  const r = simulate(stack(24)).samples
  near(r.b1[10].ax, 0.3 * G)
  near(r.b2[10].ax, (24 - 0.3 * G) / 3)
  assert.ok(r.b1.some(s => s.on === null && s.surf === 's1'), 'lands on the surface')
})

test('stacked on a smooth incline: both slide together with no friction between them', () => {
  const scene = world({
    surfaces: [incline],
    blocks: [block({ surf: null, on: 'c', s: 0, mus: 0.5, muk: 0.4 }), block({ id: 'c', s: 4, w: 2 })],
  })
  const r = simulate(scene).samples
  near(slope(r.b[100]), -G / 2)
  near(slope(r.c[100]), -G / 2)
  assert.ok(r.b[100].forces.every(f => f.kind !== 'friction'))
})

test('files saved before springs, impulses and stacking still load', () => {
  const old = {
    v: 1, smooth: false, e: 0, pulleys: [], strings: [],
    surfaces: [{ id: 's1', x: 1, y: 0, len: 8, angle: 30 }],
    blocks: [{ id: 'b1', mass: 2, mus: 0.3, muk: 0.25, v0: 0, vy0: 0, accel: null, surf: 's1', s: 4, x: 0, y: 0, forces: [{ id: 'f1', mag: 4, angle: 0 }] }],
  }
  const scene = parseScene(JSON.stringify(old))
  assert.deepEqual(scene.springs, [])
  assert.deepEqual([scene.blocks[0].w, scene.blocks[0].on, scene.blocks[0].forces[0].at], [0.8, null, null])
})

test('blocks resting on each other in a loop are rejected', () => {
  const scene = EXAMPLES['Stacked blocks']()
  scene.blocks[1] = { ...scene.blocks[1], on: 'b1', surf: null }
  assert.throws(() => parseScene(JSON.stringify(scene)))
})

test('movable pulley: a_B = 2 a_A and 2T holds the movable block', () => {
  const scene = EXAMPLES['Movable pulley']()
  const run = simulate(scene)
  const a = run.samples.b1[10], b = run.samples.b2[10]
  const m1 = 6, m2 = 2
  const expected = (9.8 * (m1 - 2 * m2)) / (m1 + 4 * m2) // downward acceleration of the movable block
  assert.ok(Math.abs(a.ay + expected) < 0.01, `${a.ay} ${expected}`)
  assert.ok(Math.abs(b.ay - 2 * expected) < 0.02, `${b.ay}`)
  const tA = a.forces.find(f => f.kind === 'tension')!, tB = b.forces.find(f => f.kind === 'tension')!
  assert.ok(Math.abs(tA.fy - 2 * tB.fy) < 0.05, `${tA.fy} ${tB.fy}`)
  const e = energies(scene, run).E
  assert.ok(Math.abs(e[100] - e[0]) < 0.3, `energy ${e[0]} ${e[100]}`)
})

test('heavy pulley: a = (m1 − m2) g / (m1 + m2 + M/2), unequal tensions, energy kept', () => {
  const scene = EXAMPLES['Heavy pulley']()
  const run = simulate(scene)
  const a = run.samples.b1[20], b = run.samples.b2[20]
  const expected = 9.8 / 7
  assert.ok(Math.abs(a.ay + expected) < 0.01, `${a.ay}`)
  assert.ok(Math.abs(b.ay - expected) < 0.01, `${b.ay}`)
  const tA = a.forces.find(f => f.kind === 'tension')!.fy, tB = b.forces.find(f => f.kind === 'tension')!.fy
  assert.ok(Math.abs(tA - tB - 2 * expected) < 0.05, `${tA} ${tB}`)
  const e = energies(scene, run).E
  assert.ok(Math.abs(e[150] - e[0]) < 0.3, `energy ${e[0]} ${e[150]}`)
  assert.deepEqual(parseScene(JSON.stringify(scene)), scene)
})

test('variables hide dependent numbers and keep the others', () => {
  assert.equal(mask('F = 30.0 N', 'F = 20.0 N', 'F = 22.0 N'), 'F = ×1.50 N')
  assert.equal(mask('g = 9.8, a = 4.90', 'g = 9.8, a = 4.90', 'g = 9.8, a = 5.39'), 'g = 9.8, a = ×1.00')
  assert.equal(mask('v = 3', 'v = 0', 'v = 1'), 'v = ?')
  assert.equal(mask('it slides at 2', 'it stays', 'it stays'), 'depends on the variables')
  assert.equal(mask('v = -3 m/s', 'v = 3 m/s', 'v = 4 m/s'), 'v = ×-1.00 m/s')
  assert.equal(mask('10-3 = 7', '10-2 = 8', '10-1 = 9'), '10-×1.50 = ×0.88')
  assert.equal(symbolName('m1'), 'm₁')
})

test('variables, run length and numbered names survive saving', () => {
  const saved = world({ surfaces: [incline], time: 30, numbered: true, vars: { 'b.mass': 2 } })
  assert.deepEqual(parseScene(JSON.stringify(saved)), saved)
  assert.throws(() => parseScene(JSON.stringify(world({ surfaces: [incline], time: 999 }))), /run length/)
})

test('a longer run length is honoured', () => {
  assert.equal(simulate(world({ time: 30 })).duration, 30)
})

test('withValues changes only the marked quantities', () => {
  const marked = world({ vars: { 'b.mass': 2 } })
  const out = withValues(marked, () => 7)
  assert.equal(out.blocks[0].mass, 7)
  assert.equal(out.blocks[0].muk, marked.blocks[0].muk)
})

test('a chosen run length ends when the blocks have left', () => {
  const run = simulate(world({ surfaces: [incline], blocks: [block({ v0: 20 })], time: 30 }))
  assert.ok(run.duration < 30, `${run.duration}`)
  near(run.duration, (run.samples.b.length - 1) / 240, 1e-9)
})

import { pinchView } from './pinch.ts'

test('pinch: spreading zooms about the midpoint, moving pans, and the zoom is clamped', () => {
  const v = { x: 0, y: 0, w: 960 }
  // same fingers: nothing changes
  assert.deepEqual(pinchView(v, { x: 100, y: 100 }, { x: 300, y: 100 }, { x: 100, y: 100 }, { x: 300, y: 100 }, 240, 2400), v)
  // fingers twice as far apart: half the width, and the point between them stays put on screen
  const z = pinchView(v, { x: 100, y: 100 }, { x: 300, y: 100 }, { x: 0, y: 100 }, { x: 400, y: 100 }, 240, 2400)
  assert.equal(z.w, 480)
  // the world point that was under the midpoint (200, 100) is now under the new midpoint (200, 100)
  assert.equal(z.x, 100)
  assert.equal(z.y, 50)
  // both fingers slide 40 right: the view moves 40 left
  const p = pinchView(v, { x: 100, y: 100 }, { x: 300, y: 100 }, { x: 140, y: 100 }, { x: 340, y: 100 }, 240, 2400)
  assert.deepEqual(p, { x: -40, y: 0, w: 960 })
  assert.equal(pinchView(v, { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 0 }, { x: 1000, y: 0 }, 240, 2400).w, 240)
})
