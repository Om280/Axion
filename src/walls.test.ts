import test from 'node:test'
import assert from 'node:assert/strict'
import { BH, centreAt, G, simulate, type Acting, type Run, type Scene } from './physics.ts'
import { constraintLines } from './constraints.ts'
import { EXAMPLES, newBlock, parseScene, syncAnchors } from './scene.ts'

const close = (a: number, b: number, tol: number, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} vs ${b} (±${tol})`)
const at = (run: Run, id: string, t: number) => run.samples[id][Math.round(t * 240)]
const mag = (f?: Acting) => (f ? Math.hypot(f.fx, f.fy) : 0)
const centreX = (run: Run, id: string, t: number) => { const s = at(run, id, t); return centreAt(s, s.angle).x }

test('a spring to a wall gives simple harmonic motion with T = 2π√(m/k)', () => {
  const scene = EXAMPLES['Spring on a wall']()
  const run = simulate(scene)
  const T = 2 * Math.PI * Math.sqrt(2 / 20)
  close(centreX(run, 'b1', 0), 6, 1e-9)
  close(centreX(run, 'b1', T / 2), 2, 0.02, 'half period')
  close(centreX(run, 'b1', T), 6, 0.02, 'full period')
  close(centreX(run, 'b1', T / 4), 4, 0.02, 'equilibrium at a quarter')
})

test('two springs between two walls act in parallel: k = k1 + k2', () => {
  const run = simulate(EXAMPLES['Block between two walls on springs']())
  const T = 2 * Math.PI * Math.sqrt(2 / 50)
  close(centreX(run, 'b1', 0), 4.5, 1e-9)
  close(centreX(run, 'b1', T), 4.5, 0.02, 'full period')
  close(centreX(run, 'b1', T / 2), 4.9, 0.02, 'other side of equilibrium 4.7')
})

test('two springs in a chain act in series: k = k1 k2 / (k1 + k2)', () => {
  // wall - k1 - light block - k2 - heavy block; the light block is 0.1 kg, so allow 2%
  const k = 40
  const scene: Scene = {
    v: 1, smooth: true, e: 0, pulleys: [], strings: [],
    surfaces: [{ id: 's1', x: 1, y: 1, len: 12, angle: 0 }],
    walls: [{ id: 'w1', x: 1, y: 1, len: 3, angle: 90, side: -1 }],
    blocks: [newBlock({ id: 'm', mass: 0.1, surf: 's1', s: 3 }), newBlock({ id: 'M', mass: 2, surf: 's1', s: 6 })],
    springs: [
      { id: 'k1', a: 'm', b: null, x: 1, y: 1 + BH / 2, k, L0: 3, wall: { id: 'w1', d: BH / 2 } },
      { id: 'k2', a: 'm', b: 'M', x: 0, y: 0, k, L0: 2 },
    ],
  }
  const run = simulate(scene)
  // start: spring 1 at its natural length, spring 2 stretched by 1 m: the heavy block swings about x = 6
  const T = 2 * Math.PI * Math.sqrt((2 + 0.1 / 3) / (k / 2))
  close(centreX(run, 'M', 0), 7, 1e-9)
  close(centreX(run, 'M', T), 7, 0.1, 'one period later')
  close(centreX(run, 'M', T / 2), 5, 0.15, 'half a period')
})

test('a block hanging from a ceiling by a string: T = mg and it stays put', () => {
  const run = simulate(EXAMPLES['Hanging from the ceiling']())
  const s = at(run, 'b1', 1)
  close(mag(s.forces.find(f => f.kind === 'tension')), 2 * G, 1e-3, 'T')
  close(Math.hypot(s.ax, s.ay), 0, 1e-3, 'a')
  close(at(run, 'b1', 1).y, 2.5, 1e-3, 'y')
})

test('two inclined strings: 2 T cos θ = mg', () => {
  const run = simulate(EXAMPLES['Block on two strings']())
  const s = at(run, 'b1', 1)
  const c = centreAt({ x: 5, y: 2.6 }, 0)
  const L = Math.hypot(1.5, 5.5 - c.y), cos = (5.5 - c.y) / L
  const pulls = s.forces.filter(f => f.kind === 'tension')
  assert.equal(pulls.length, 2)
  for (const f of pulls) close(mag(f), (2 * G) / (2 * cos), 0.02, 'T')
  close(pulls[0].fy + pulls[1].fy, 2 * G, 0.02, 'vertical sum')
  close(pulls[0].fx + pulls[1].fx, 0, 0.02, 'horizontal sum')
})

test('a block pressed on a wall: friction holds it up, N = F, f = mg', () => {
  const run = simulate(EXAMPLES['Block pressed on a wall']())
  const s = at(run, 'b1', 1)
  const N = s.forces.find(f => f.key === 'N@w1'), f = s.forces.find(f => f.key === 'f@w1')
  close(mag(N), 30, 0.01, 'N')
  close(mag(f), 2 * G, 0.01, 'f')
  close(s.ay, 0, 1e-3, 'a')
})

test('pressed too lightly the block slides down with kinetic friction: a = g − μk F/m', () => {
  const scene = EXAMPLES['Block pressed on a wall']()
  scene.blocks[0].forces[0].mag = 20
  const s = at(simulate(scene), 'b1', 0.5)
  close(s.ay, -(G - (0.5 * 20) / 2), 0.02, 'a')
})

test('a block bounces off a wall with the restitution e', () => {
  const run = simulate(EXAMPLES['Block bouncing off a wall']())
  const v = run.samples.b1.map(s => s.vx)
  assert.ok(v.some(x => Math.abs(x - 4) < 0.01))
  close(v[v.length - 1], -2.4, 0.02, 'rebound speed')
})

test('a movable smooth wedge: a_wedge, relative acceleration and N match the formulas', () => {
  const scene = EXAMPLES['Block on a movable wedge']()
  const m = 1, M = 4, th = Math.PI / 6, sin = Math.sin(th), cos = Math.cos(th)
  const den = M + m * sin * sin
  const run = simulate(scene)
  const w = at(run, 'w1', 0.3), b = at(run, 'b1', 0.3)
  close(w.ax, (m * G * sin * cos) / den, 0.02, 'wedge a')
  // the block's acceleration relative to the wedge, along the face (down the slope is leftward and down)
  const rel = Math.hypot(b.ax - w.ax, b.ay - w.ay)
  close(rel, ((M + m) * G * sin) / den, 0.06, 'relative a')
  close(mag(b.forces.find(f => f.key === 'N')), (M * m * G * cos) / den, 0.05, 'N')
  // the contact constraint: the accelerations agree normal to the face
  const n = { x: -sin, y: cos }
  close((b.ax - w.ax) * n.x + (b.ay - w.ay) * n.y, 0, 0.05, 'normal components equal')
})

test('pushed with F = (M + m) g tan θ the block stays still on the wedge', () => {
  const run = simulate(EXAMPLES['Wedge pushed so the block stays']())
  const w = at(run, 'w1', 1), b = at(run, 'b1', 1)
  close(w.ax, -G * Math.tan(Math.PI / 6), 0.02, 'a = −g tan θ')
  close(b.ax, w.ax, 0.02, 'same acceleration')
  close(b.vx - w.vx, 0, 0.03, 'no relative motion')
  close(at(run, 'b1', 1).x - at(run, 'w1', 1).x - (at(run, 'b1', 0).x - at(run, 'w1', 0).x), 0, 0.02, 'no relative displacement')
})

test('every example survives a save and load; old saves without walls still load', () => {
  for (const [name, make] of Object.entries(EXAMPLES)) {
    const scene = make()
    const back = parseScene(JSON.stringify(scene))
    assert.equal(back.walls?.length ?? 0, scene.walls?.length ?? 0, name)
    assert.equal(back.blocks.length, scene.blocks.length, name)
    assert.deepEqual(back.springs.map(k => k.wall), scene.springs.map(k => k.wall), name)
    assert.deepEqual(back.strings.map(l => l.b), scene.strings.map(l => l.b), name)
  }
  const old = parseScene(JSON.stringify({ v: 1, smooth: false, e: 0, surfaces: [], blocks: [], pulleys: [], strings: [], springs: [] }))
  assert.equal(old.walls, undefined)
})

test('moving a wall moves the end of the spring and string anchored to it', () => {
  const scene = EXAMPLES['Hanging from the ceiling']()
  const moved = syncAnchors({ ...scene, walls: [{ ...scene.walls![0], x: 4, y: 6 }] })
  close(moved.strings[0].x!, 6, 1e-9)
  close(moved.strings[0].y!, 6, 1e-9)
  const spring = syncAnchors({ ...EXAMPLES['Spring on a wall'](), walls: [{ id: 'w1', x: 0, y: 1, len: 3, angle: 90, side: -1 }] })
  close(spring.springs[0].x, 0, 1e-9)
})

test('constraint equations are written for pulleys, fixed strings and wedges', () => {
  const lines = (name: string, ids: string[]) => {
    const scene = EXAMPLES[name](), run = simulate(scene)
    return constraintLines(scene, ids, Object.fromEntries(scene.blocks.map(b => [b.id, run.samples[b.id][10]])))
  }
  const atwood = lines('Atwood machine', ['b1', 'b2'])
  assert.match(atwood[0][1], /a_\{A\} = − a_\{B\}/)
  const movable = lines('Movable pulley', ['b1', 'b2'])
  assert.match(movable[0][1], /2 a_\{A\} \+ a_\{B\} = 0/)
  const hanging = lines('Hanging from the ceiling', ['b1'])
  assert.match(hanging[0][1], /v_\{∥\} = 0/)
  const wedge = lines('Block on a movable wedge', ['b1', 'w1'])
  assert.match(wedge[0][1], /⊥/)
  assert.match(wedge.at(-1)![2]!, /1 constraint links the accelerations of 2 blocks/)
  assert.equal(lines('Incline', ['b1']).length, 0)
})
