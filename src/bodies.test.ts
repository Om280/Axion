// Rotating bodies in the same world as blocks, walls and each other, checked against hand-derived results.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, G, rad, type Rigid, type Scene } from './physics.ts'
import { simulateWorld, inertia, type RSample } from './rigid.ts'
import { emptyScene, newBlock, newRigid, newWedge, parseScene, placeRigid, EXAMPLES } from './scene.ts'

const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b} (±${tol})`)
const at = (t: number) => Math.round(t / DT)
const disc = (o: Partial<Rigid>) => newRigid('disc', { id: 'r', mass: 2, size: 0.5, ...o })

/** a disc resting on the 30° face of a 4 kg wedge standing at x = 5 on a smooth floor, 2.6 m up the face */
function onWedge(mu: number): Scene {
  const n = { x: -Math.sin(rad(30)), y: Math.cos(rad(30)) }
  const q = { x: 3.5 + 2.6 * Math.cos(rad(30)), y: 2.6 * Math.sin(rad(30)) }
  return emptyScene({
    blocks: [newWedge({ id: 'w', surf: 'ground', s: 205, mus: 0, muk: 0 })],
    bodies: [disc({ x: q.x + n.x * 0.5, y: q.y + n.y * 0.5, mus: mu, muk: mu })],
  })
}

test('disc rolling on a movable wedge, smooth floor: A = m g sinθ cosθ / ((1+k)(M+m) − m cos²θ)', () => {
  const { run, bodies } = simulateWorld(onWedge(0.6))
  const [m, M, k, th] = [2, 4, 0.5, rad(30)]
  const A = (m * G * Math.sin(th) * Math.cos(th)) / ((1 + k) * (M + m) - m * Math.cos(th) ** 2)
  const rel = (G * Math.sin(th)) / (1 + k - (m * Math.cos(th) ** 2) / (M + m))
  near(A, 1.1316, 1e-3)
  const s = bodies.samples.r[at(0.2)]
  near(run.samples.w[at(0.2)].ax, A, 0.01)
  assert.equal(s.mode, 'rolling')
  assert.equal(s.other, 'w')
  near(s.aRel, -rel, 0.02)
  // rolling on the face: the relative acceleration is αR
  near(Math.abs(s.alpha) * 0.5, rel, 0.02)
})

test('disc on a frictionless movable wedge slides like a block: A = m g sinθ cosθ / (M + m sin²θ)', () => {
  const { run, bodies } = simulateWorld(onWedge(0))
  const [m, M, th] = [2, 4, rad(30)]
  near(run.samples.w[at(0.2)].ax, (m * G * Math.sin(th) * Math.cos(th)) / (M + m * Math.sin(th) ** 2), 0.01)
  near(bodies.samples.r[at(0.2)].w, 0, 1e-9)
})

test('disc rolling on a spring: ω = √(k / (m + I/R²)) = √(2k/3m)', () => {
  const scene = emptyScene({
    bodies: [disc({ surf: 'ground', s: 205, mus: 1, muk: 1 })],
    springs: [{ id: 'k', a: 'r', b: null, x: 1, y: 0.5, k: 20, L0: 3 }],
  })
  const s = simulateWorld(scene).bodies.samples.r
  const w = Math.sqrt((2 * 20) / (3 * 2))
  // released stretched: it comes back to rest after half a period
  const i = s.findIndex((p, j) => j > 20 && p.vx >= 0)
  near(i * DT, Math.PI / w, 0.01)
  near(Math.min(...s.slice(0, i).map(p => p.x)), 3, 0.01)
  assert.ok(s.slice(5, i).every(p => p.mode === 'rolling'))
})

test('two equal discs, head on and elastic: they swap velocities', () => {
  const scene = emptyScene({ smooth: true, e: 1, bodies: [disc({ surf: 'ground', s: 202, v0: 3 }), disc({ id: 'q', surf: 'ground', s: 206 })] })
  const out = simulateWorld(scene).bodies
  near(out.samples.r[at(2)].vx, 0, 1e-6)
  near(out.samples.q[at(2)].vx, 3, 1e-6)
  assert.ok(out.kicks.some(k => k.id === 'q' && Math.abs(k.J.x - 6) < 1e-6))
})

test('an oblique hit with friction: momentum and angular momentum kept, both discs spun the same way', () => {
  const scene = emptyScene({
    e: 1,
    bodies: [disc({ x: 2, y: 5, v0: 3, mus: 0.3, muk: 0.3 }), disc({ id: 'q', x: 4, y: 5.5, mus: 0.3, muk: 0.3 })],
  })
  const out = simulateWorld(scene, { g: 0 }).bodies
  const [a, b] = [out.samples.r[at(1.5)], out.samples.q[at(1.5)]]
  near(a.vx + b.vx, 3, 1e-6)
  near(a.vy + b.vy, 0, 1e-6)
  const I = inertia(scene.bodies![0])
  const L = (p: RSample) => 2 * (p.x * p.vy - p.y * p.vx) + I * p.w
  // trapezoidal steps keep it to the step in which the impulse acts
  near(L(a) + L(b), 2 * -5 * 3, 0.05)
  assert.ok(Math.abs(a.w) > 0.1)
  near(a.w, b.w, 1e-6)
})

test('a spinning disc hits a wall: Jn = (1+e) m v, friction μJn turns the spin', () => {
  const scene = emptyScene({
    e: 0.5,
    walls: [{ id: 'wall', x: 7, y: 3, len: 4, angle: 90, side: 1 }],
    bodies: [disc({ x: 5, y: 5, v0: 4, w0: 10, mus: 0.2, muk: 0.2 })],
  })
  const s = simulateWorld(scene, { g: 0 }).bodies.samples.r[at(1.5)]
  near(s.vx, -2, 1e-6)
  near(s.vy, -0.2 * 12 / 2, 1e-6)
  near(s.w, 10 - (0.5 * 2.4) / 0.25, 1e-6)
})

test('string wound on a disc on a table, over a pulley to a hanging block: a = 4Mg / (8M + 3m)', () => {
  const scene = emptyScene({
    surfaces: [{ id: 's', x: 1, y: 3.5, len: 8, angle: 0 }],
    pulleys: [{ id: 'p', x: 9.2, y: 4.05 }],
    bodies: [disc({ surf: 's', s: 2, mus: 1, muk: 1 })],
    blocks: [newBlock({ id: 'b', mass: 1, x: 9.65, y: 1.5 })],
    strings: [{ id: 't', a: 'r', b: 'b', over: 'p', d: 0.5 }],
  })
  const { run, bodies } = simulateWorld(scene)
  const a = (4 * 1 * G) / (8 * 1 + 3 * 2)
  const s = bodies.samples.r[at(0.5)]
  near(s.ax, a, 0.02)
  near(run.samples.b[at(0.5)].ay, -2 * a, 0.04)
  assert.equal(s.mode, 'rolling')
  near(s.f, (2 * a) / 4, 0.02)
  near(s.forces.find(f => f.kind === 'tension')!.fx, (3 / 4) * 2 * a, 0.03)
})

test('yo-yo: a disc falling as its string unwinds, a = 2g/3 and T = mg/3', () => {
  const scene = emptyScene({
    walls: [{ id: 'c', x: 3, y: 5.5, len: 4, angle: 0, side: -1 }],
    bodies: [disc({ x: 5, y: 3 })],
    strings: [{ id: 't', a: 'r', b: null, over: null, x: 5.5, y: 5.5, wall: { id: 'c', d: 2.5 }, d: -0.5 }],
  })
  const s = simulateWorld(scene).bodies.samples.r[at(0.3)]
  near(s.ay, (-2 * G) / 3, 0.02)
  near(s.forces.find(f => f.kind === 'tension')!.fy, (2 * G) / 3, 0.03)
  // unwinding from the right-hand side, it turns counter-clockwise
  near(s.alpha, (2 * G) / 3 / 0.5, 0.05)
})

test('a rod released at an angle on a smooth floor: centre falls straight, ω² = 12g(sinθ0 − sinθ)/(L(3cos²θ + 1))', () => {
  const th0 = rad(60)
  const scene = emptyScene({ smooth: true, bodies: [newRigid('rod', { id: 'r', mass: 1, size: 2, x: 5, y: Math.sin(th0), phi: 60 })] })
  const s = simulateWorld(scene).bodies.samples.r
  const i = s.findIndex(p => p.th <= rad(30))
  const p = s[i]
  near(p.x, 5, 1e-6)
  near(p.w ** 2, (12 * G * (Math.sin(th0) - Math.sin(p.th))) / (2 * (3 * Math.cos(p.th) ** 2 + 1)), 0.05)
  // the lower end stays on the floor
  near(p.y - Math.sin(p.th), 0, 2e-3)
})

test('a ladder on a smooth wall and floor leaves the wall when sin θ = (2/3) sin θ0', () => {
  const th0 = rad(60), L = 4
  const scene = emptyScene({
    smooth: true,
    walls: [{ id: 'w1', x: 6, y: 0, len: 5, angle: 90, side: 1 }],
    bodies: [newRigid('rod', { id: 'r', mass: 2, size: L, x: 6 - (L / 2) * Math.cos(th0), y: (L / 2) * Math.sin(th0), phi: 60 })],
  })
  const s = simulateWorld(scene).bodies.samples.r
  const wall = (p: RSample) => p.forces.some(f => f.kind === 'normal' && f.fx < -1e-9)
  assert.ok(wall(s[1]))
  const i = s.findIndex((p, j) => j > 1 && !wall(p))
  near(Math.sin(s[i].th), (2 / 3) * Math.sin(th0), 0.01)
})

test('a disc dropped on a rough incline lands rolling at (2/3) of its speed along the slope', () => {
  const tan = Math.tan(rad(30))
  const scene = emptyScene({
    surfaces: [{ id: 'i', x: 0, y: 0, len: 10, angle: 30 }],
    bodies: [disc({ x: 5, y: 5 * tan + 0.5 / Math.cos(rad(30)) + 1.25, mus: 2, muk: 2 })],
  })
  const out = simulateWorld(scene).bodies
  const hit = out.kicks.find(k => k.id === 'r')!
  const k = Math.round(hit.t / DT)
  const down = { x: -Math.cos(rad(30)), y: -Math.sin(rad(30)) }
  const along = (p: RSample) => p.vx * down.x + p.vy * down.y
  near(along(out.samples.r[k + 1]), (2 / 3) * along(out.samples.r[k]), 0.05)
  assert.equal(out.samples.r[k + 5].mode, 'rolling')
  assert.ok(out.samples.r[k + 5].w > 0)
})

test('a hinged rod swings down onto the ground and stops there', () => {
  const scene = emptyScene({ bodies: [newRigid('rod', { id: 'r', mass: 1, size: 2, x: 2, y: 0.5, hinge: -1 })] })
  const s = simulateWorld(scene).bodies.samples.r
  const tip = (p: RSample) => p.y + Math.sin(p.th)
  assert.ok(Math.min(...s.map(tip)) > -0.03)
  near(tip(s.at(-1)!), 0, 0.02)
  near(s.at(-1)!.w, 0, 0.01)
})

test('a disc rolling into a block, elastic and smooth: equal masses swap velocities, the block feels the contact', () => {
  const scene = emptyScene({
    smooth: true, e: 1,
    blocks: [newBlock({ id: 'b', mass: 2, surf: 'ground', s: 206 })],
    bodies: [disc({ surf: 'ground', s: 202, v0: 3 })],
  })
  const { run, bodies } = simulateWorld(scene)
  near(bodies.samples.r[at(2)].vx, 0, 1e-6)
  near(run.samples.b[at(2)].vx, 3, 1e-6)
  assert.ok(run.samples.b.some(p => p.forces.some(f => f.kind === 'contact' && f.key === 'r')))
})

test('a falling disc lands on a surface and rolls on, instead of ending its run', () => {
  const scene = emptyScene({ surfaces: [{ id: 's', x: 0, y: 2, len: 10, angle: 0 }], bodies: [disc({ x: 3, y: 4, v0: 2 })] })
  const s = simulateWorld(scene).bodies.samples.r
  near(s[at(2)].y, 2.5, 1e-3)
  assert.equal(s[at(2)].mode, 'rolling')
  assert.equal(s[at(2)].other, 's')
})

test('the new examples run, and save and load with strings and springs on bodies', () => {
  for (const name of ['Disc rolling down a movable wedge', 'Disc on a spring', 'Two discs colliding', 'Disc hitting a wall with spin',
    'Ladder against a wall', 'String wound on a disc', 'Disc landing on an incline']) {
    const scene = EXAMPLES[name]()
    assert.deepEqual(parseScene(JSON.stringify(scene)), scene, name)
    assert.ok(simulateWorld(scene).bodies.duration > 0.5, name)
  }
})

test('a disc dropped on a wedge rests on its face', () => {
  const scene = emptyScene({ blocks: [newWedge({ id: 'w', surf: 'ground', s: 205 })] })
  const r = placeRigid(scene, newRigid('disc'), { x: 5, y: 1.6 })
  assert.equal(r.surf, null)
  // the centre is R out from the face, which rises at 30° from (3.5, 0)
  near(-(r.x - 3.5) * Math.sin(rad(30)) + r.y * Math.cos(rad(30)), 0.5, 1e-9)
})

test('a rod hinged to a wall, held level by a string from its far end: T = mg / (2 sin φ), R = (T cos φ, mg/2)', () => {
  const scene = emptyScene({
    walls: [{ id: 'w', x: 1, y: 0, len: 5, angle: 90, side: -1 }],
    bodies: [newRigid('rod', { id: 'r', mass: 2, size: 2, x: 2, y: 2, hinge: -1 })],
    strings: [{ id: 't', a: 'r', b: null, over: null, x: 1, y: 4, wall: { id: 'w', d: 4 }, d: 1 }],
  })
  const s = simulateWorld(scene).bodies.samples.r
  const p = s[at(2)], T = p.forces.find(f => f.kind === 'tension')!, R = p.forces.find(f => f.kind === 'hinge')!
  near(p.th, 0, 1e-3)
  near(Math.hypot(T.fx, T.fy), (2 * G) / (2 * Math.sin(rad(45))), 0.01)
  near(R.fx, (2 * G) / 2, 0.01)
  near(R.fy, (2 * G) / 2, 0.01)
})

test('a rod swinging on a string tied to its end keeps the string length', () => {
  const scene = emptyScene({
    bodies: [newRigid('rod', { id: 'r', mass: 1, size: 2, x: 6, y: 3, phi: 0 })],
    strings: [{ id: 't', a: 'r', b: null, over: null, x: 5, y: 5, d: -1 }],
  })
  const s = simulateWorld(scene).bodies.samples.r
  const end = (p: RSample) => ({ x: p.x - Math.cos(p.th), y: p.y - Math.sin(p.th) })
  let checked = 0
  for (const p of s.slice(at(0.2), at(3))) {
    if (!p.forces.some(f => f.kind === 'tension')) continue
    near(Math.hypot(end(p).x - 5, end(p).y - 5), 2, 5e-3)
    checked++
  }
  assert.ok(checked > 300 && s.slice(0, at(3)).some(p => Math.abs(p.w) > 1))
})
