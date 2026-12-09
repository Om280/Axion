import { test } from 'node:test'
import assert from 'node:assert/strict'
import { G, DT, rad } from './physics.ts'
import { simulateBodies, inertia, type RSample } from './rigid.ts'
import { emptyScene, newRigid, parseScene, EXAMPLES, placeRigid, dropRigid } from './scene.ts'
import type { Rigid, Scene } from './physics.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)
const incline = (angle: number) => ({ id: 'i', x: 0, y: 0.5, len: 8, angle })
const run = (scene: Scene, id = 'r', g?: number) => simulateBodies(scene, { g }).samples[id]
/** speed along the surface */
const along = (s: RSample, angle: number) => s.vx * Math.cos(rad(angle)) + s.vy * Math.sin(rad(angle))
const down = (shape: 'disc' | 'ring' | 'sphere', angle: number, o: Partial<Rigid> = {}) =>
  emptyScene({ surfaces: [incline(angle)], bodies: [newRigid(shape, { id: 'r', surf: 'i', s: 7, mus: 2, muk: 1, ...o })] })

for (const [shape, k] of [['disc', 1 / 2], ['ring', 1], ['sphere', 2 / 5]] as const) {
  test(`${shape} rolls down an incline: a = g sin θ / (1 + ${k})`, () => {
    const s = run(down(shape, 30))
    near(-along(s[240], 30) / 1, (G * Math.sin(rad(30)) / (1 + k)) * 240 * DT, 0.02)
    assert.equal(s[100].mode, 'rolling')
    // contact point is at rest: v = -ωR
    near(along(s[100], 30), -s[100].w * 0.5, 1e-3)
  })
}

test('disc rolling: friction needed is mg sin θ / 3, so μ ≥ tan θ / 3', () => {
  const need = Math.tan(rad(30)) / 3
  const rolls = run(down('disc', 30, { mus: need + 0.01, muk: need }))[50]
  assert.equal(rolls.mode, 'rolling')
  const slips = run(down('disc', 30, { mus: need - 0.01, muk: need - 0.01 }))[50]
  assert.equal(slips.mode, 'slipping')
  // slipping: α = R f / I = 2 μk g cos θ / R (spinning up the way it rolls)
  near(Math.abs(slips.alpha), (2 * (need - 0.01) * G * Math.cos(rad(30))) / 0.5, 1e-6)
  near(Math.abs(rolls.f), (2 * 9.8 * Math.sin(rad(30))) / 3, 1e-6)
})

test('rolling conserves energy', () => {
  const r = down('sphere', 20).bodies![0]
  const s = run(down('sphere', 20))
  const e = (p: RSample) => 0.5 * r.mass * (p.vx ** 2 + p.vy ** 2) + 0.5 * inertia(r) * p.w ** 2 + r.mass * G * p.y
  near(e(s[300]), e(s[0]), 0.05)
})

const flat = (o: Partial<Rigid>) => emptyScene({ surfaces: [{ id: 'i', x: 0, y: 0.5, len: 40, angle: 0 }], bodies: [newRigid('disc', { id: 'r', surf: 'i', s: 1, ...o })] })

test('disc pulled at its top: a = 4F/3m and friction F/3 forward', () => {
  const F = 6
  const s = run(flat({ mus: 1, muk: 1, forces: [{ id: 'f', kind: 'force', mag: F, angle: 0, at: null, d: 0.5 }] }))[10]
  near(s.ax, (4 * F) / (3 * 2), 1e-6)
  near(s.f, F / 3, 1e-6)
  near(s.alpha, -s.ax / 0.5, 1e-6)
})

test('a couple on a disc on a floor: rolls, τ = Iα with friction', () => {
  const s = run(flat({ mus: 1, muk: 1, forces: [{ id: 't', kind: 'torque', mag: -3, angle: 0, at: null, d: 0 }] }))[10]
  // clockwise 3 N·m: a = (-τ/R)/(m(1+k)) with τ negative
  near(s.ax, 3 / 0.5 / (2 * 1.5), 1e-6)
  near(s.alpha * inertia(newRigid('disc')), -3 + 0.5 * s.f, 1e-6)
})

test('spinning disc thrown on a floor slips, then rolls at v0 / (1 + 1/k·…) = 2v0/3', () => {
  const s = run(flat({ mus: 0.3, muk: 0.3, v0: 3 }))
  assert.equal(s[10].mode, 'slipping')
  near(s[10].f, -0.3 * 2 * G, 1e-6)
  const end = s[Math.round(1.5 / DT)]
  assert.equal(end.mode, 'rolling')
  near(end.vx, 2, 1e-3)
  near(end.w, -2 / 0.5, 1e-3)
})

test('frictionless floor: spin and velocity stay as given', () => {
  const s = run({ ...flat({ v0: 2, w0: 3 }), smooth: true })[200]
  near(s.vx, 2, 1e-9)
  near(s.w, 3, 1e-9)
})

test('rod hinged at one end: α = 3g / 2L at release, ω = √(3g/L) at the bottom', () => {
  const scene = emptyScene({ bodies: [newRigid('rod', { id: 'r', x: 4.5, y: 3, hinge: -1, mass: 1.5 })] })
  const s = run(scene)
  near(s[0].alpha, (-3 * G) / 4, 1e-9)
  const i = s.findIndex(p => p.th <= -Math.PI / 2)
  near(Math.abs(s[i].w), Math.sqrt((3 * G) / 2), 0.01)
  // pivot stays put and the hinge holds the weight at the start: R = m g/4 up
  near(s[0].forces.find(f => f.kind === 'hinge')!.fy, 1.5 * G / 4 + 0, 1e-6)
  near(s[i].x, 3.5, 0.02)
})

test('a free rod: a_cm = F/m and α = F d / I', () => {
  const rod = newRigid('rod', { id: 'r', x: 4, y: 5, mass: 3, size: 2, forces: [{ id: 'f', kind: 'force', mag: 4, angle: 90, at: null, d: 0.5 }] })
  const s = run(emptyScene({ bodies: [rod] }), 'r', 0)[0]
  near(s.ay, 4 / 3, 1e-9)
  near(s.ax, 0, 1e-9)
  near(s.alpha, (4 * 0.5) / ((3 * 4) / 12), 1e-9)
})

test('an impulse at an offset: Δv = J/m, Δω = −hJ/I', () => {
  const body = newRigid('disc', { id: 'r', x: 5, y: 5, mass: 2, forces: [{ id: 'j', kind: 'force', mag: 3, angle: 0, at: 0.5, d: 0.25 }] })
  const out = simulateBodies(emptyScene({ bodies: [body] }), { g: 0 })
  near(out.kicks[0].dv.x, 1.5, 1e-9)
  near(out.kicks[0].dw, (-0.25 * 3) / 0.25, 1e-9)
  near(out.samples.r[Math.round(1 / DT)].vx, 1.5, 1e-9)
})

test('a rod lying on a surface slides with friction and does not turn', () => {
  const rod = newRigid('rod', { id: 'r', surf: 'i', s: 4, v0: 2, mus: 0.5, muk: 0.2 })
  const s = run(emptyScene({ surfaces: [incline(0)], bodies: [rod] }))
  near(s[0].ax, -0.2 * G, 1e-9)
  assert.equal(s[0].w, 0)
  near(s[Math.round(5 / DT)].vx, 0, 1e-6)
})

test('a disc rolling off an incline onto the ground carries on', () => {
  const scene = emptyScene({ surfaces: [{ id: 'i', x: 0, y: 0, len: 3, angle: 30 }], bodies: [newRigid('disc', { id: 'r', surf: 'i', s: 2.9, mus: 2, muk: 1 })] })
  const out = simulateBodies(scene)
  const end = out.samples.r.at(-1)!
  assert.ok(end.vx < -1 && end.mode === 'rolling' && end.y < 0.51)
})

test('bodies save, load and do not appear in old files', () => {
  for (const name of ['Disc rolling down an incline', 'Disc pulled at its top', 'Rod hinged at one end']) {
    const scene = EXAMPLES[name]()
    assert.deepEqual(parseScene(JSON.stringify(scene)), scene)
    assert.ok(simulateBodies(scene).duration > 0)
  }
  assert.equal('bodies' in parseScene(JSON.stringify(EXAMPLES.Incline())), false)
  assert.throws(() => parseScene(JSON.stringify({ ...EXAMPLES.Incline(), bodies: [{ id: 'x', shape: 'cube' }] })))
})

test('placing: round bodies sit on a surface rim, a rod dropped in the air is hinged', () => {
  const scene = emptyScene({ surfaces: [incline(0)] })
  const disc = placeRigid(scene, newRigid('disc'), { x: 2, y: 1.0 })
  assert.equal(disc.surf, 'i')
  assert.equal(dropRigid(scene, 'rod', { x: 2, y: 4 }).hinge, -1)
  assert.equal(dropRigid(scene, 'rod', { x: 2, y: 0.55 }).surf, 'i')
})
