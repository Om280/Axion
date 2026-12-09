import test from 'node:test'
import assert from 'node:assert/strict'
import { BH, centreAt, centroidOf, G, knotAt, senses, simulate, springEq, type Acting, type Run, type Scene } from './physics.ts'
import { anchorSpring, emptyScene, newBlock, newWedge, parseScene, syncAnchors, tieSeries, tieTarget } from './scene.ts'

const close = (a: number, b: number, tol: number, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} vs ${b} (±${tol})`)
const at = (run: Run, id: string, t: number) => run.samples[id][Math.round(t * 240)]
const mag = (f?: Acting) => (f ? Math.hypot(f.fx, f.fy) : 0)
const centreX = (run: Run, id: string, t: number) => { const s = at(run, id, t); return centreAt(s, s.angle).x }

test('a wedge is drawn from its centroid: a third of the way up, and of the base from the upright side', () => {
  const h = 3 * Math.tan(Math.PI / 6)
  const right = centroidOf(newWedge({ w: 3, wedge: 30 }), { x: 0, y: 0 }, 0)
  close(right.x, 0.5, 1e-9); close(right.y, h / 3, 1e-9)
  const left = centroidOf(newWedge({ w: 3, wedge: -30 }), { x: 0, y: 0 }, 0)
  close(left.x, -0.5, 1e-9); close(left.y, h / 3, 1e-9)
  assert.deepEqual(centroidOf(newBlock(), { x: 1, y: 0 }, 0), centreAt({ x: 1, y: 0 }, 0))
})

// block m on a smooth wedge M: the wedge's acceleration is m g sinθ cosθ / (M + m sin²θ), away from the block's slide
const wedgeScene = (sign: 1 | -1, extra: Partial<Scene> = {}, wedge = {}) => emptyScene({
  smooth: true, ...extra,
  blocks: [newBlock({ id: 'b1', mass: 1, on: 'w1', s: 0 }), newWedge({ id: 'w1', wedge: 30 * sign, surf: 'ground', s: 204.5, ...wedge })],
})

test('the wedge is measured right +, whichever way it slides', () => {
  for (const sign of [1, -1] as const) {
    const sc = wedgeScene(sign)
    const run = simulate(sc)
    const A = (1 * G * 0.5 * Math.cos(Math.PI / 6)) / (4 + 0.25)
    // a block sliding down a face that rises right pushes the wedge right; one on a face that rises left pushes it left
    close(at(run, 'w1', 0.5).ax, sign * A, 0.01, 'wedge acceleration')
    assert.equal(senses(sc, run).w1, 1)
  }
})

test('a wedge pushed into a wall with a block on it: the wall holds it with P + N sin θ', () => {
  const N = 1 * G * Math.cos(Math.PI / 6)
  const right = simulate(wedgeScene(1, { walls: [{ id: 'w', x: 6, y: 0, len: 5, angle: 90, side: 1 }] }, { forces: [{ id: 'f1', mag: 10, angle: 0, at: null }] }))
  const s = at(right, 'w1', 0.5)
  close(s.x, 4.5, 1e-6, 'stays')
  close(mag(s.forces.find(f => f.key === 'N@w')), 10 + N * 0.5, 0.01, 'wall force')
  // the block still slides down the face at g sin θ
  close(Math.hypot(at(right, 'b1', 0.5).ax, at(right, 'b1', 0.5).ay), G * 0.5, 0.01, 'block')
  // the mirror image: a face rising left, a wall on the left
  const left = simulate(wedgeScene(-1, { walls: [{ id: 'w', x: 3, y: 0, len: 5, angle: 90, side: -1 }] }, { forces: [{ id: 'f1', mag: 10, angle: 180, at: null }] }))
  close(mag(at(left, 'w1', 0.5).forces.find(f => f.key === 'N@w')), 10 + N * 0.5, 0.01, 'left wall force')
  close(at(left, 'w1', 0.5).x, 4.5, 1e-6, 'left stays')
})

test('a wedge hitting a wall rebounds with e', () => {
  const sc = emptyScene({ smooth: true, e: 0.5, walls: [{ id: 'w', x: 6, y: 0, len: 5, angle: 90, side: 1 }], blocks: [newWedge({ id: 'w1', surf: 'ground', s: 204.5, v0: 2 })] })
  const run = simulate(sc)
  close(at(run, 'w1', 0.5).vx, -1, 0.01, 'rebound speed e v')
})

test('a spring or string end can be fixed on a surface or the ground, and follows it', () => {
  const sc = emptyScene({
    surfaces: [{ id: 's1', x: 1, y: 1, len: 5, angle: 30 }],
    blocks: [newBlock({ id: 'b1', surf: 's1', s: 3 })],
    springs: [{ id: 'k', a: 'b1', b: null, x: 0, y: 0, k: 20, L0: 1, wall: { id: 's1', d: 2 } }],
  })
  const spot = syncAnchors(sc).springs[0]
  close(spot.x, 1 + 2 * Math.cos(Math.PI / 6), 1e-9); close(spot.y, 2, 1e-9)
  const moved = syncAnchors({ ...sc, surfaces: [{ ...sc.surfaces[0], x: 3, y: 2 }] }).springs[0]
  close(moved.x, 3 + 2 * Math.cos(Math.PI / 6), 1e-9); close(moved.y, 3, 1e-9)
  // clicking within reach of the ground anchors to it
  const onGround = anchorSpring(emptyScene({ blocks: [newBlock({ id: 'b1', x: 6, y: 0.5 })] }), newBlock({ id: 'b1', x: 6, y: 0.5 }), { x: 4, y: 0.1 })
  assert.equal(onGround.wall?.id, 'ground')
  close(onGround.x, 4, 1e-9); close(onGround.y, 0, 1e-9)
  // saves round-trip, with the series spring too
  const saved = { ...sc, springs: [{ ...sc.springs[0], series: { k: 30, L0: 0.5 } }] }
  assert.deepEqual(parseScene(JSON.stringify(saved)).springs[0].series, { k: 30, L0: 0.5 })
  assert.equal(parseScene(JSON.stringify(emptyScene())).springs.length, 0)
})

// wall - k1 - knot - k2 - block, smooth floor: k_eq = k1 k2 / (k1 + k2), the knot is massless
const chain: Scene = emptyScene({
  smooth: true,
  surfaces: [{ id: 's1', x: 1, y: 1, len: 12, angle: 0 }],
  walls: [{ id: 'w1', x: 1, y: 1, len: 3, angle: 90, side: -1 }],
  blocks: [newBlock({ id: 'b1', mass: 2, surf: 's1', s: 5 })],
  springs: [{ id: 's', a: 'b1', b: null, x: 1, y: 1 + BH / 2, k: 60, L0: 2, wall: { id: 'w1', d: BH / 2 }, series: { k: 40, L0: 2 } }],
})

test('two springs in series through a massless knot: T = 2π√(m(1/k1 + 1/k2)) and the knot is where equal tensions put it', () => {
  assert.equal(springEq(chain.springs[0]).k, 24)
  const run = simulate(chain)
  const T = 2 * Math.PI * Math.sqrt(2 * (1 / 60 + 1 / 40))
  close(centreX(run, 'b1', 0), 6, 1e-9)
  close(centreX(run, 'b1', T / 4), 5, 0.02, 'equilibrium at a quarter (a 1% period error would be 0.016)')
  close(centreX(run, 'b1', T / 2), 4, 0.03, 'half period')
  close(centreX(run, 'b1', T), 6, 0.03, 'full period')
  // 1 m stretch: T = 24 N, so the block side of the knot is 2 + 24/60 long and the wall side 2 + 24/40
  const knot = knotAt(chain.springs[0], { x: 6, y: 1.3 }, { x: 1, y: 1.3 })
  close(knot.x, 6 - 2.4, 1e-9); close(1 + 2.6, knot.x, 1e-9)
})

test('tying a spring onto the end of another makes a chain that starts relaxed', () => {
  const sc = emptyScene({
    surfaces: [{ id: 's1', x: 1, y: 1, len: 12, angle: 0 }],
    blocks: [newBlock({ id: 'b1', surf: 's1', s: 5 }), newBlock({ id: 'b2', surf: 's1', s: 8 })],
    springs: [{ id: 'k', a: 'b1', b: null, x: 1, y: 1.3, k: 40, L0: 2 }],
  })
  const joined = tieSeries(sc, sc.blocks[0], sc.springs[0])!
  assert.deepEqual(joined.series, { k: 40, L0: 2 })
  close(joined.L0, 5 - 2, 1e-9)
  close(springEq(joined).L0, 5, 1e-9)
  assert.equal(tieSeries(sc, sc.blocks[1], sc.springs[0]), undefined)
  assert.equal(tieSeries(sc, sc.blocks[0], joined), undefined)
})

test('the preview names what the pointer would tie to', () => {
  const sc = emptyScene({
    surfaces: [{ id: 's1', x: 1, y: 1, len: 12, angle: 0 }],
    walls: [{ id: 'w1', x: 1, y: 1, len: 3, angle: 90, side: -1 }],
    blocks: [newBlock({ id: 'b1', surf: 's1', s: 5 }), newBlock({ id: 'b2', surf: 's1', s: 8 })],
    springs: [{ id: 'k', a: 'b1', b: null, x: 1, y: 1.3, k: 40, L0: 2 }],
  })
  const [a] = sc.blocks
  assert.equal(tieTarget(sc, a, { x: 9, y: 1.3 }, 'spring').block, 'b2')
  assert.equal(tieTarget(sc, a, { x: 3, y: 1.35 }, 'spring').spring, 'k')
  assert.equal(tieTarget(sc, a, { x: 3, y: 1.35 }, 'string').spring, undefined)
  const wall = tieTarget(sc, a, { x: 1.1, y: 2.5 }, 'string')
  assert.ok(wall.fixed)
  close(wall.to.x, 1, 1e-9)
})
