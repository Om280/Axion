// Scene construction: snapping, examples, and loading saved or imported files.
import {
  baseOf, BH, BW, centreAt, faceHalf, frameAngle, GROUND, isWedge, normal, pointAt, PULLEY_R, rad, surfaceOf, tangent, wallPoint, wedgeHeight,
  type Anchor, type Block, type Link, type Pulley, type Rigid, type Scene, type Shape, type Spring, type Surface, type Vec, type Wall,
} from './physics.ts'
import { cornersOf, nearestOnPolygon, startPose } from './rigid.ts'

export const uid = () => Math.random().toString(36).slice(2, 9)
const round = (v: number, step: number) => Math.round(v / step) * step

export const newBlock = (o: Partial<Block> = {}): Block =>
  ({ id: uid(), mass: 2, mus: 0.3, muk: 0.25, v0: 0, vy0: 0, accel: null, surf: null, s: 0, x: 0, y: 0, forces: [], w: BW, on: null, ...o })

/** a movable wedge of mass 4 kg standing on the ground, its face rising to the right at 30 degrees */
export const newWedge = (o: Partial<Block> = {}): Block => newBlock({ mass: 4, w: 3, wedge: 30, mus: 0.3, muk: 0.25, ...o })

export const newRigid = (shape: Shape, o: Partial<Rigid> = {}): Rigid => ({
  id: uid(), shape, mass: shape === 'rod' ? 1 : 2, size: shape === 'rod' ? 2 : 0.5, mus: 0.4, muk: 0.3,
  v0: 0, vy0: 0, w0: 0, phi: 0, surf: null, s: 0, x: 0, y: 0, hinge: null, forces: [], ...o,
})

export const emptyScene = (o: Partial<Scene> = {}): Scene =>
  ({ v: 1, smooth: false, e: 0, surfaces: [], blocks: [], pulleys: [], strings: [], springs: [], ...o })

/** wheel position past one end of a surface that keeps the string parallel to it */
export function pulleyAtEnd(surf: Surface, end: 0 | 1): Vec {
  const p = pointAt(surf, end * surf.len)
  const t = tangent(surf), n = normal(surf)
  const out = end ? 0.2 : -0.2
  return { x: p.x + t.x * out + n.x * (BH / 2 - PULLEY_R), y: p.y + t.y * out + n.y * (BH / 2 - PULLEY_R) }
}

export const EXAMPLES: Record<string, () => Scene> = {
  'Incline': () => emptyScene({
    surfaces: [{ id: 's1', x: 1.25, y: 0, len: 8, angle: 30 }],
    blocks: [newBlock({ id: 'b1', surf: 's1', s: 4.4, forces: [{ id: 'f1', mag: 4, angle: 0, at: null }] })],
  }),
  'Atwood machine': () => emptyScene({
    pulleys: [{ id: 'p', x: 5.5, y: 5 }],
    blocks: [newBlock({ id: 'b1', mass: 3, x: 5.05, y: 2.5 }), newBlock({ id: 'b2', mass: 2, x: 5.95, y: 1 })],
    strings: [{ id: 't', a: 'b1', b: 'b2', over: 'p' }],
  }),
  'Movable pulley': () => emptyScene({
    pulleys: [{ id: 'p', x: 5.5, y: 5 }],
    blocks: [newBlock({ id: 'b1', mass: 6, x: 5.5 - PULLEY_R, y: 2.2 }), newBlock({ id: 'b2', mass: 2, x: 5.5 + PULLEY_R, y: 2.5 })],
    strings: [{ id: 't', a: 'b1', b: 'b2', over: 'p', movable: true }],
  }),
  'Heavy pulley': () => emptyScene({
    pulleys: [{ id: 'p', x: 5.5, y: 5, mass: 4 }],
    blocks: [newBlock({ id: 'b1', mass: 3, x: 5.5 - PULLEY_R, y: 2.2 }), newBlock({ id: 'b2', mass: 2, x: 5.5 + PULLEY_R, y: 2.2 })],
    strings: [{ id: 't', a: 'b1', b: 'b2', over: 'p' }],
  }),
  'Table and hanging block': () => {
    const table: Surface = { id: 's1', x: 1, y: 3.5, len: 6, angle: 0 }
    const p = pulleyAtEnd(table, 1)
    return emptyScene({
      surfaces: [table],
      pulleys: [{ id: 'p', ...p }],
      blocks: [newBlock({ id: 'b1', mass: 3, surf: 's1', s: 2 }), newBlock({ id: 'b2', mass: 2, x: p.x + PULLEY_R, y: 1.5 })],
      strings: [{ id: 't', a: 'b1', b: 'b2', over: 'p' }],
    })
  },
  'Two blocks pushed': () => emptyScene({
    surfaces: [{ id: 's1', x: 1, y: 1, len: 10, angle: 0 }],
    blocks: [
      newBlock({ id: 'b1', mass: 3, surf: 's1', s: 2, forces: [{ id: 'f1', mag: 25, angle: 0, at: null }] }),
      newBlock({ id: 'b2', mass: 2, surf: 's1', s: 2 + BW }),
    ],
  }),
  'Stacked blocks': () => emptyScene({
    surfaces: [{ id: 's1', x: 1, y: 1, len: 10, angle: 0 }],
    blocks: [
      newBlock({ id: 'b1', mass: 1, mus: 0.4, muk: 0.3, on: 'b2' }),
      newBlock({ id: 'b2', mass: 3, mus: 0, muk: 0, w: 2.4, surf: 's1', s: 2.5, forces: [{ id: 'f1', mag: 24, angle: 0, at: null }] }),
    ],
  }),
  'Spring and block': () => emptyScene({
    smooth: true,
    surfaces: [{ id: 's1', x: 1, y: 1, len: 9, angle: 0 }],
    blocks: [newBlock({ id: 'b1', surf: 's1', s: 5 })],
    springs: [{ id: 'k1', a: 'b1', b: null, x: 1, y: 1 + BH / 2, k: 20, L0: 4 }],
  }),
  'Disc rolling down an incline': () => emptyScene({
    surfaces: [{ id: 's1', x: 1, y: 0, len: 8, angle: 30 }],
    bodies: [newRigid('disc', { id: 'r1', surf: 's1', s: 7, mus: 0.4, muk: 0.3 })],
  }),
  'Disc pulled at its top': () => emptyScene({
    surfaces: [{ id: 's1', x: 1, y: 0.5, len: 10, angle: 0 }],
    bodies: [newRigid('disc', { id: 'r1', surf: 's1', s: 1, forces: [{ id: 'f1', kind: 'force', mag: 6, angle: 0, at: null, d: 0.5 }] })],
  }),
  'Rod hinged at one end': () => emptyScene({
    bodies: [newRigid('rod', { id: 'r1', x: 4.5, y: 3, hinge: -1 })],
  }),
  'Atwood with a movable pulley': () => EXAMPLES['Movable pulley'](),
  'Spring on a wall': () => emptyScene({
    smooth: true,
    surfaces: [{ id: 's1', x: 1, y: 1, len: 9, angle: 0 }],
    walls: [{ id: 'w1', x: 1, y: 1, len: 3, angle: 90, side: -1 }],
    blocks: [newBlock({ id: 'b1', surf: 's1', s: 5 })],
    springs: [{ id: 'k1', a: 'b1', b: null, x: 1, y: 1 + BH / 2, k: 20, L0: 3, wall: { id: 'w1', d: BH / 2 } }],
  }),
  'Block between two walls on springs': () => emptyScene({
    smooth: true,
    surfaces: [{ id: 's1', x: 1, y: 1, len: 8, angle: 0 }],
    walls: [{ id: 'w1', x: 1, y: 1, len: 3, angle: 90, side: -1 }, { id: 'w2', x: 9, y: 1, len: 3, angle: 90, side: 1 }],
    blocks: [newBlock({ id: 'b1', surf: 's1', s: 3.5 })],
    springs: [
      { id: 'k1', a: 'b1', b: null, x: 1, y: 1 + BH / 2, k: 20, L0: 2.5, wall: { id: 'w1', d: BH / 2 } },
      { id: 'k2', a: 'b1', b: null, x: 9, y: 1 + BH / 2, k: 30, L0: 3.5, wall: { id: 'w2', d: BH / 2 } },
    ],
  }),
  'Hanging from the ceiling': () => emptyScene({
    walls: [{ id: 'c1', x: 3, y: 5.5, len: 4, angle: 0, side: -1 }],
    blocks: [newBlock({ id: 'b1', mass: 2, x: 5, y: 2.5 })],
    strings: [{ id: 't', a: 'b1', b: null, over: null, x: 5, y: 5.5, wall: { id: 'c1', d: 2 } }],
  }),
  'Block on two strings': () => emptyScene({
    walls: [{ id: 'c1', x: 2, y: 5.5, len: 6, angle: 0, side: -1 }],
    blocks: [newBlock({ id: 'b1', mass: 2, x: 5, y: 2.6 })],
    strings: [
      { id: 't1', a: 'b1', b: null, over: null, x: 3.5, y: 5.5, wall: { id: 'c1', d: 1.5 } },
      { id: 't2', a: 'b1', b: null, over: null, x: 6.5, y: 5.5, wall: { id: 'c1', d: 4.5 } },
    ],
  }),
  'Block pressed on a wall': () => emptyScene({
    walls: [{ id: 'w1', x: 6, y: 0, len: 5, angle: 90, side: 1 }],
    blocks: [newBlock({ id: 'b1', mass: 2, mus: 0.7, muk: 0.5, x: 6 - BW / 2, y: 2, forces: [{ id: 'f1', mag: 30, angle: 0, at: null }] })],
  }),
  'Block bouncing off a wall': () => emptyScene({
    e: 0.6, smooth: true,
    surfaces: [{ id: 's1', x: 1, y: 1, len: 8, angle: 0 }],
    walls: [{ id: 'w1', x: 9, y: 1, len: 3, angle: 90, side: 1 }],
    blocks: [newBlock({ id: 'b1', surf: 's1', s: 3, v0: 4 })],
  }),
  'Block on a movable wedge': () => emptyScene({
    smooth: true,
    blocks: [
      newBlock({ id: 'b1', mass: 1, on: 'w1', s: 0.8 }),
      newWedge({ id: 'w1', surf: 'ground', s: 205 }),
    ],
  }),
  'Wedge pushed so the block stays': () => emptyScene({
    smooth: true,
    blocks: [
      newBlock({ id: 'b1', mass: 1, on: 'w1', s: 0.8 }),
      newWedge({ id: 'w1', surf: 'ground', s: 205, forces: [{ id: 'f1', mag: 28.3, angle: 180, at: null }] }),
    ],
  }),
  'Impulse on a block': () => emptyScene({
    surfaces: [{ id: 's1', x: 1, y: 1, len: 10, angle: 0 }],
    blocks: [newBlock({ id: 'b1', surf: 's1', s: 2, forces: [{ id: 'f1', mag: 10, angle: 0, at: 0.5 }] })],
  }),
  // the floor is smooth (the wedge's μ is 0) but the face is rough, so the disc rolls and the wedge slides back
  'Disc rolling down a movable wedge': () => {
    const n = { x: -Math.sin(rad(30)), y: Math.cos(rad(30)) }, along = 2.6
    return emptyScene({
      blocks: [newWedge({ id: 'w1', surf: 'ground', s: 205, mus: 0, muk: 0 })],
      bodies: [newRigid('disc', { id: 'r1', mus: 0.6, muk: 0.5, x: 3.5 + along * Math.cos(rad(30)) + n.x * 0.5, y: along * Math.sin(rad(30)) + n.y * 0.5 })],
    })
  },
  'Disc on a spring': () => emptyScene({
    surfaces: [{ id: 's1', x: 1, y: 1, len: 9, angle: 0 }],
    walls: [{ id: 'w1', x: 1, y: 1, len: 3, angle: 90, side: -1 }],
    bodies: [newRigid('disc', { id: 'r1', surf: 's1', s: 5 })],
    // stretched 1 m: friction kx/3 is within μs·mg, so it rolls
    springs: [{ id: 'k1', a: 'r1', b: null, x: 1, y: 1.5, k: 20, L0: 4, wall: { id: 'w1', d: 0.5 } }],
  }),
  // smooth and elastic: equal masses head on swap velocities
  'Two discs colliding': () => emptyScene({
    e: 1, smooth: true,
    surfaces: [{ id: 's1', x: 1, y: 1, len: 10, angle: 0 }],
    bodies: [newRigid('disc', { id: 'r1', surf: 's1', s: 1, v0: 3 }), newRigid('disc', { id: 'r2', surf: 's1', s: 5 })],
  }),
  'Disc hitting a wall with spin': () => emptyScene({
    e: 0.6,
    surfaces: [{ id: 's1', x: 1, y: 1, len: 8, angle: 0 }],
    walls: [{ id: 'w1', x: 9, y: 1, len: 3, angle: 90, side: 1 }],
    bodies: [newRigid('disc', { id: 'r1', surf: 's1', s: 3, v0: 4, w0: 10 })],
  }),
  'Ladder against a wall': () => emptyScene({
    smooth: true,
    walls: [{ id: 'w1', x: 6, y: 0, len: 5, angle: 90, side: 1 }],
    bodies: [newRigid('rod', { id: 'r1', mass: 2, size: 4, x: 6 - 2 * Math.cos(rad(60)), y: 2 * Math.sin(rad(60)), phi: 60 })],
  }),
  // wound on the rim: the string leaves the top of the disc level with the top of the wheel
  'String wound on a disc': () => emptyScene({
    surfaces: [{ id: 's1', x: 1, y: 3.5, len: 8, angle: 0 }],
    pulleys: [{ id: 'p', x: 9.2, y: 4.05 }],
    bodies: [newRigid('disc', { id: 'r1', surf: 's1', s: 2 })],
    blocks: [newBlock({ id: 'b1', mass: 1, x: 9.2 + PULLEY_R, y: 1.5 })],
    strings: [{ id: 't', a: 'r1', b: 'b1', over: 'p', d: 0.5 }],
  }),
  'Yo-yo': () => emptyScene({
    walls: [{ id: 'c1', x: 3, y: 5.5, len: 4, angle: 0, side: -1 }],
    bodies: [newRigid('disc', { id: 'r1', x: 5, y: 3 })],
    strings: [{ id: 't', a: 'r1', b: null, over: null, x: 5.5, y: 5.5, wall: { id: 'c1', d: 2.5 }, d: -0.5 }],
  }),
  'Disc landing on an incline': () => emptyScene({
    surfaces: [{ id: 's1', x: 1, y: 0, len: 8, angle: 30 }],
    bodies: [newRigid('disc', { id: 'r1', x: 5, y: 4.4, mus: 0.6, muk: 0.5 })],
  }),
}

/** is `other` resting on `id`, directly or through others? */
const restsOn = (scene: Scene, other: Block, id: string): boolean => {
  const under = scene.blocks.find(o => o.id === other.on)
  return !!under && (under.id === id || restsOn(scene, under, id))
}

/** a block, or a rotating body (which has a shape) */
type Holdable = Block | Rigid
const isBody = (o: Holdable): o is Rigid => 'shape' in o
/** the middle of a block or a rotating body, where it starts */
export const middleOf = (scene: Scene, o: Holdable): Vec => (isBody(o) ? startPose(scene, o) : centreAt(baseOf(scene, o), frameAngle(scene, o)))
const holdable = (scene: Scene, id: string | null): Holdable | undefined => scene.blocks.find(b => b.id === id) ?? scene.bodies?.find(b => b.id === id)

/** puts a rotating body with its centre near p: on a surface (round bodies rest on their rim), on the top or face of a block, or in the air */
export function placeRigid(scene: Scene, b: Rigid, p: Vec): Rigid {
  const lift = b.shape === 'rod' ? 0 : b.size
  // a round body dropped on a block or wedge rests on it, touching its upper outline
  for (const o of b.shape === 'rod' ? [] : scene.blocks) {
    const hit = nearestOnPolygon(cornersOf({ b: o, ...baseOf(scene, o), angle: frameAngle(scene, o) }), p)
    const at = { x: hit.q.x + hit.n.x * lift, y: hit.q.y + hit.n.y * lift }
    if (hit.n.y > 0.3 && Math.hypot(p.x - at.x, p.y - at.y) < 0.6) return { ...b, surf: null, s: 0, hinge: null, x: at.x, y: at.y }
  }
  let best: { d: number; surf: Surface; s: number } | undefined
  // a hinged rod stays where it is hinged
  for (const surf of b.hinge === null ? [...scene.surfaces, GROUND] : []) {
    const t = tangent(surf), n = normal(surf)
    const s = Math.min(surf.len, Math.max(0, (p.x - surf.x) * t.x + (p.y - surf.y) * t.y))
    const q = pointAt(surf, s)
    const d = Math.hypot(p.x - (q.x + n.x * lift), p.y - (q.y + n.y * lift))
    if (d < 0.6 && (!best || d < best.d)) best = { d, surf, s }
  }
  if (best) return { ...b, surf: best.surf.id, s: round(best.s, 0.1), hinge: null, ...(b.shape === 'rod' ? { phi: 0 } : {}) }
  return { ...b, surf: null, s: 0, x: round(p.x, 0.25), y: Math.max(0, round(p.y, 0.25)) }
}

/** a rod dropped in the air is hinged at the drop point; everything else follows placeRigid */
export function dropRigid(scene: Scene, shape: Shape, p: Vec): Rigid {
  const b = placeRigid(scene, newRigid(shape), p)
  return b.surf || shape !== 'rod' ? b : { ...b, hinge: -b.size / 2, x: b.x + b.size / 2 }
}

/** puts a block's base at p, snapping onto a block, a surface or under a pulley */
export function placeBlock(scene: Scene, b: Block, p: Vec): Block {
  for (const under of scene.blocks) {
    if (under.id === b.id || restsOn(scene, under, b.id)) continue
    const base = baseOf(scene, under)
    const angle = frameAngle(scene, under)
    const dx = p.x - base.x, dy = p.y - base.y
    if (isWedge(under)) {
      // the face runs from the middle of the base up to the apex: measure along and above it
      const face = angle + under.wedge!
      const mid = { x: base.x + (-Math.sin(rad(angle)) * wedgeHeight(under)) / 2, y: base.y + (Math.cos(rad(angle)) * wedgeHeight(under)) / 2 }
      const along = (p.x - mid.x) * Math.cos(rad(face)) + (p.y - mid.y) * Math.sin(rad(face))
      const above = (p.y - mid.y) * Math.cos(rad(face)) - (p.x - mid.x) * Math.sin(rad(face))
      if (b.wedge === undefined && above > -0.1 && above < BH * 1.5 && Math.abs(along) <= faceHalf(under)) {
        const placed = { ...b, on: under.id, surf: null, s: round(along, 0.1) }
        return { ...placed, ...baseOf(scene, placed) }
      }
      continue
    }
    const offset = dx * Math.cos(rad(angle)) + dy * Math.sin(rad(angle))
    const height = dy * Math.cos(rad(angle)) - dx * Math.sin(rad(angle))
    if (height > BH / 2 && height < BH * 1.7 && Math.abs(offset) <= under.w / 2) {
      const placed = { ...b, on: under.id, surf: null, s: round(offset, 0.1) }
      return { ...placed, ...baseOf(scene, placed) }
    }
  }
  let best: { d: number; surf: Surface; s: number } | undefined
  // a wedge also stands on the ground
  for (const surf of isWedge(b) ? [...scene.surfaces, GROUND] : scene.surfaces) {
    const t = tangent(surf)
    const s = Math.min(surf.len, Math.max(0, (p.x - surf.x) * t.x + (p.y - surf.y) * t.y))
    const q = pointAt(surf, s)
    const d = Math.hypot(p.x - q.x, p.y - q.y)
    if (d < 0.6 && (!best || d < best.d)) best = { d, surf, s }
  }
  if (best) {
    const { surf } = best
    const others = scene.blocks.filter(o => o.id !== b.id && o.surf === surf.id)
    let s = best.s
    for (let i = 0; i < others.length; i++) {
      const hit = others.find(o => Math.abs(o.s - s) < (o.w + b.w) / 2 - 1e-6)
      if (hit) s = hit.s + ((s >= hit.s ? 1 : -1) * (hit.w + b.w)) / 2
    }
    return { ...b, on: null, surf: surf.id, s, ...pointAt(surf, s) }
  }
  let x = round(p.x, 0.25)
  for (const w of scene.pulleys) {
    for (const side of [-PULLEY_R, PULLEY_R]) {
      if (p.y < w.y && Math.abs(p.x - (w.x + side)) < 0.35) x = w.x + side
    }
  }
  return { ...b, on: null, surf: null, s: 0, ...againstWall(scene, b, x, Math.max(0, round(p.y, 0.25))) }
}

/** the nearest point of a wall to p within `reach`, with where along the wall it is */
export function nearWall(scene: Scene, p: Vec, reach = 0.4): { wall: Wall; d: number; q: Vec } | undefined {
  let best: { wall: Wall; d: number; q: Vec; gap: number } | undefined
  for (const wall of scene.walls ?? []) {
    const d = Math.min(wall.len, Math.max(0, (p.x - wall.x) * Math.cos(rad(wall.angle)) + (p.y - wall.y) * Math.sin(rad(wall.angle))))
    const q = wallPoint(wall, d)
    const gap = Math.hypot(p.x - q.x, p.y - q.y)
    if (gap < reach && (!best || gap < best.gap)) best = { wall, d, q, gap }
  }
  return best
}

/** an unsupported block dropped next to a wall (a vertical one) is brought to touch it */
function againstWall(scene: Scene, b: Block, x: number, y: number): Vec {
  for (const w of scene.walls ?? []) {
    const nx = -w.side * Math.sin(rad(w.angle))
    if (Math.abs(nx) < 0.99) continue
    const top = Math.max(w.y, wallPoint(w, w.len).y)
    if (y + BH / 2 < Math.min(w.y, wallPoint(w, w.len).y) || y + BH / 2 > top) continue
    const face = w.x
    const gap = (x - face) * Math.sign(nx) - b.w / 2
    if (Math.abs(gap) < 0.3) return { x: face + Math.sign(nx) * b.w / 2, y }
  }
  return { x, y }
}

/** the nearest point on a surface or the ground to p, within `reach` */
export function nearSurface(scene: Scene, p: Vec, reach = 0.25): { surf: Surface; d: number } | undefined {
  let best: { surf: Surface; d: number; gap: number } | undefined
  for (const surf of [...scene.surfaces, GROUND]) {
    const t = tangent(surf)
    const d = Math.min(surf.len, Math.max(0, (p.x - surf.x) * t.x + (p.y - surf.y) * t.y))
    const q = pointAt(surf, d)
    const gap = Math.hypot(p.x - q.x, p.y - q.y)
    if (gap < reach && (!best || gap < best.gap)) best = { surf, d, gap }
  }
  return best
}

/** puts the fixed end of a spring or string at p: on a wall, surface or the ground (with an anchor to it) when close to one */
function endOn(scene: Scene, a: Holdable, p: Vec): { x: number; y: number; wall?: Anchor } {
  const hit = nearWall(scene, p)
  if (!hit) {
    const on = nearSurface(scene, p)
    if (!on) return p
    const d = round(on.d, 0.05)
    return { ...pointAt(on.surf, d), wall: { id: on.surf.id, d } }
  }
  // a block level with or directly under the point gives a straight spring or a plumb string
  const c = middleOf(scene, a)
  const t = { x: Math.cos(rad(hit.wall.angle)), y: Math.sin(rad(hit.wall.angle)) }
  const square = Math.min(hit.wall.len, Math.max(0, (c.x - hit.wall.x) * t.x + (c.y - hit.wall.y) * t.y))
  const d = Math.abs(square - hit.d) < 0.3 ? square : hit.d
  return { ...wallPoint(hit.wall, d), wall: { id: hit.wall.id, d } }
}

/** a string from a block or body to a fixed point or wall, optionally over a pulley */
export function anchorString(scene: Scene, a: Holdable, p: Vec, over: string | null): Link {
  const end = endOn(scene, a, p)
  return { id: uid(), a: a.id, b: null, over, ...end }
}

/** springs and strings fixed to a wall, surface or the ground follow it */
export function syncAnchors(scene: Scene): Scene {
  const follow = <T extends { wall?: Anchor; x?: number; y?: number }>(o: T): T => {
    const w = o.wall && scene.walls?.find(w => w.id === o.wall!.id)
    const s = o.wall && !w ? surfaceOf(scene, o.wall.id) : undefined
    const q = w ? wallPoint(w, Math.min(o.wall!.d, w.len)) : s && pointAt(s, Math.min(o.wall!.d, s.len))
    return q ? { ...o, ...q } : o
  }
  return { ...scene, springs: scene.springs.map(follow), strings: scene.strings.map(follow) }
}

export function placePulley(scene: Scene, id: string, p: Vec): Pulley {
  for (const surf of scene.surfaces) {
    for (const end of [0, 1] as const) {
      const q = pulleyAtEnd(surf, end)
      if (Math.hypot(p.x - q.x, p.y - q.y) < 0.7) return { id, ...q }
    }
  }
  return { id, x: round(p.x, 0.25), y: round(p.y, 0.25) }
}

/** a spring from a block or body to a fixed point, squared up with the block (or the surface a body starts on) when nearly level or plumb */
export function anchorSpring(scene: Scene, a: Holdable, p: Vec): Spring {
  const angle = isBody(a) ? startPose(scene, a).surf?.angle ?? 0 : frameAngle(scene, a)
  const c = middleOf(scene, a)
  const t = { x: Math.cos(rad(angle)), y: Math.sin(rad(angle)) }
  const dx = p.x - c.x, dy = p.y - c.y
  let end: Vec = p
  if (Math.abs(dy * t.x - dx * t.y) < 0.4) {
    const d = dx * t.x + dy * t.y
    end = { x: c.x + d * t.x, y: c.y + d * t.y }
  } else if (Math.abs(dx) < 0.4) end = { x: c.x, y: p.y }
  const fixed = endOn(scene, a, p)
  if (fixed.wall) end = fixed
  const L0 = Math.min(20, Math.max(0.05, Math.hypot(end.x - c.x, end.y - c.y)))
  return { id: uid(), a: a.id, b: null, x: end.x, y: end.y, k: 20, L0, ...(fixed.wall ? { wall: fixed.wall } : {}) }
}

/** a spring from block a tied onto the end of spring s that is next to a: they become one chain with a massless knot between.
 * The chain starts relaxed at its present length. Undefined when s does not end at a, or is already a chain. */
export function tieSeries(scene: Scene, a: Holdable, s: Spring): Spring | undefined {
  if (s.series || (s.a !== a.id && s.b !== a.id)) return undefined
  const far = s.a === a.id ? s.b : s.a
  const farBlock = holdable(scene, far)
  const end = farBlock ? middleOf(scene, farBlock) : { x: s.x, y: s.y }
  const c = middleOf(scene, a)
  const L = Math.hypot(end.x - c.x, end.y - c.y)
  const k = { k: 20, L0: Math.min(20, Math.max(0.05, L - s.L0)), series: { k: s.k, L0: s.L0 } }
  return far && s.a !== a.id ? { id: s.id, a: a.id, b: far, x: 0, y: 0, ...k } : { ...s, ...k }
}

/** what a spring or string started at block a would tie to if released at p, so it can be previewed: another block,
 * (for a spring) a spring ending at a that it would join in series, or else a fixed end as placed by anchorSpring / anchorString */
export function tieTarget(scene: Scene, a: Holdable, p: Vec, kind: 'string' | 'spring'): { to: Vec; block?: string; spring?: string; fixed?: boolean } {
  const centre = (b: Holdable) => middleOf(scene, b)
  const over = scene.blocks.find(b => {
    const base = baseOf(scene, b)
    return b.id !== a.id && Math.abs(p.x - base.x) < b.w / 2 && p.y - base.y > -0.1 && p.y - base.y < (isWedge(b) ? wedgeHeight(b) : BH) + 0.1
  }) ?? scene.bodies?.find(b => b.id !== a.id && Math.hypot(p.x - centre(b).x, p.y - centre(b).y) < Math.max(b.shape === 'rod' ? b.size / 2 : b.size, 0.3))
  if (over) return { to: centre(over), block: over.id }
  if (kind === 'spring') {
    const from = centre(a)
    const joinable = scene.springs.find(k => {
      if (k.series || (k.a !== a.id && k.b !== a.id)) return false
      const far = k.a === a.id ? k.b : k.a
      const farBlock = holdable(scene, far)
      const to = farBlock ? centre(farBlock) : { x: k.x, y: k.y }
      const len2 = (to.x - from.x) ** 2 + (to.y - from.y) ** 2 || 1
      const f = Math.min(1, Math.max(0, ((p.x - from.x) * (to.x - from.x) + (p.y - from.y) * (to.y - from.y)) / len2))
      return Math.hypot(p.x - from.x - f * (to.x - from.x), p.y - from.y - f * (to.y - from.y)) < 0.3
    })
    if (joinable) return { to: p, spring: joinable.id }
  }
  const end = kind === 'spring' ? anchorSpring(scene, a, p) : anchorString(scene, a, p, null)
  return { to: { x: end.x ?? 0, y: end.y ?? 0 }, fixed: true }
}

/** snaps a surface to the grid, then to the ends of other surfaces */
export function placeSurface(scene: Scene, s: Surface, x: number, y: number): Surface {
  const next = { ...s, x: round(x, 0.25), y: Math.max(0, round(y, 0.25)) }
  for (const other of scene.surfaces) {
    if (other.id === s.id) continue
    for (const a of [pointAt(other, 0), pointAt(other, other.len)]) {
      for (const b of [pointAt(next, 0), pointAt(next, next.len)]) {
        if (Math.hypot(a.x - b.x, a.y - b.y) < 0.4) return { ...next, x: next.x + a.x - b.x, y: next.y + a.y - b.y }
      }
    }
  }
  return next
}


/** reads a saved or imported file; throws with a readable reason on anything unexpected */
export function parseScene(text: string): Scene {
  const bad = (why: string): never => { throw new Error(why) }
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : bad('not an Axion configuration'))
  const list = (v: unknown, what: string) => (Array.isArray(v) && v.length <= 40 ? v.map(obj) : bad(`${what} must be a list of at most 40`))
  const num = (v: unknown, min: number, max: number, what: string) =>
    typeof v === 'number' && v >= min && v <= max ? v : bad(`${what} must be a number from ${min} to ${max}`)
  const ids = new Set<string>()
  const id = (v: unknown) => {
    if (typeof v !== 'string' || !/^[\w-]{1,40}$/.test(v) || ['ground', 'g', 'N', 'f', 'drive'].includes(v) || ids.has(v)) return bad('ids must be unique')
    ids.add(v)
    return v
  }
  const ref = (v: unknown, from: { id: string }[], what: string) => from.find(o => o.id === v)?.id ?? bad(`missing ${what}`)

  const raw = obj(JSON.parse(text))
  if (raw.v !== 1) bad('unsupported file version')
  const surfaces = list(raw.surfaces, 'surfaces').map(s => ({
    id: id(s.id), x: num(s.x, -50, 50, 'x'), y: num(s.y, 0, 50, 'y'), len: num(s.len, 0.5, 20, 'length'), angle: num(s.angle, -80, 80, 'angle'),
  }))
  const pulleys = list(raw.pulleys, 'pulleys').map(p => ({
    id: id(p.id), x: num(p.x, -50, 50, 'x'), y: num(p.y, -50, 50, 'y'),
    ...(p.mass ? { mass: num(p.mass, 0.1, 100, 'pulley mass') } : {}),
  }))
  const blocks = list(raw.blocks, 'blocks').map((b): Block => ({
    id: id(b.id),
    mass: num(b.mass, 0.1, 100, 'mass'),
    mus: num(b.mus, 0, 2, 'μs'),
    muk: num(b.muk, 0, 2, 'μk'),
    v0: num(b.v0, -30, 30, 'velocity'),
    vy0: num(b.vy0, -30, 30, 'velocity'),
    accel: b.accel === null ? null : num(b.accel, -30, 30, 'acceleration'),
    surf: b.surf === null ? null : b.surf === 'ground' ? 'ground' : ref(b.surf, surfaces, 'surface'),
    s: b.surf === 'ground' ? num(b.s, 0, 400, 'position') : num(b.s, -20, 20, 'position'),
    ...(b.wedge == null ? {} : { wedge: num(b.wedge, -80, 80, 'wedge angle') || bad('a wedge needs an angle') }),
    w: num(b.w ?? BW, 0.4, 5, 'width'),
    on: b.on == null ? null : String(b.on),
    x: num(b.x, -50, 50, 'x'),
    y: num(b.y, -50, 50, 'y'),
    forces: list(b.forces, 'forces').map(f => ({
      id: id(f.id), mag: num(f.mag, 0, 1000, 'force'), angle: num(f.angle, -180, 180, 'force angle'),
      at: f.at == null ? null : num(f.at, 0, 9, 'impulse time'),
    })),
  }))
  const walls = (raw.walls === undefined ? [] : list(raw.walls, 'walls')).map((w): Wall => ({
    id: id(w.id), x: num(w.x, -50, 50, 'x'), y: num(w.y, 0, 50, 'y'), len: num(w.len, 0.5, 20, 'length'),
    angle: num(w.angle, -180, 180, 'angle'), side: w.side === -1 ? -1 : 1,
  }))
  const anchor = (v: unknown): { wall?: Anchor } => {
    const a = v && typeof v === 'object' ? v as Record<string, unknown> : null
    return a ? { wall: { id: ref(a.id, [...walls, ...surfaces, GROUND], 'wall or surface'), d: num(a.d, 0, 400, 'position on the wall') } } : {}
  }
  const bodies = (raw.bodies === undefined ? [] : list(raw.bodies, 'bodies')).map((b): Rigid => {
    const shape = ['disc', 'ring', 'sphere', 'rod'].includes(b.shape as string) ? b.shape as Shape : bad('unknown body shape')
    return {
      id: id(b.id), shape,
      mass: num(b.mass, 0.1, 100, 'mass'),
      size: num(b.size, 0.1, 6, 'size'),
      mus: num(b.mus, 0, 2, 'μs'),
      muk: num(b.muk, 0, 2, 'μk'),
      v0: num(b.v0, -30, 30, 'velocity'),
      vy0: num(b.vy0, -30, 30, 'velocity'),
      w0: num(b.w0, -100, 100, 'angular velocity'),
      phi: num(b.phi, -360, 360, 'angle'),
      surf: b.surf === null ? null : b.surf === 'ground' ? 'ground' : ref(b.surf, surfaces, 'surface'),
      s: num(b.s, -200, 200, 'position'),
      x: num(b.x, -50, 50, 'x'),
      y: num(b.y, -50, 50, 'y'),
      hinge: b.hinge === null ? null : num(b.hinge, -3, 3, 'hinge'),
      forces: list(b.forces, 'forces').map(f => ({
        id: id(f.id), kind: f.kind === 'torque' ? 'torque' as const : 'force' as const,
        mag: num(f.mag, -1000, 1000, 'force'), angle: num(f.angle, -180, 180, 'force angle'),
        at: f.at == null ? null : num(f.at, 0, 9, 'impulse time'), d: num(f.d, -6, 6, 'offset'),
      })),
    }
  })
  // strings and springs may end on a block or a body; d is where on a body end a holds
  const ends = [...blocks, ...bodies]
  const at = (v: unknown) => (v == null ? {} : { d: num(v, -6, 6, 'offset') })
  const strings = list(raw.strings, 'strings').map((l): Link => {
    const a = ref(l.a, ends, 'block')
    if (l.b === null) return { id: id(l.id), a, b: null, over: l.over === null ? null : ref(l.over, pulleys, 'pulley'), x: num(l.x, -50, 50, 'x'), y: num(l.y, -50, 50, 'y'), ...anchor(l.wall), ...at(l.d) }
    const b = ref(l.b, ends, 'block')
    if (a === b) bad('a string needs two different blocks')
    return { id: id(l.id), a, b, over: l.over === null ? null : ref(l.over, pulleys, 'pulley'), ...(l.movable === true ? { movable: true } : {}), ...at(l.d) }
  })
  for (const b of blocks) {
    const seen = new Set([b.id])
    for (let under = b.on; under !== null;) {
      const next = blocks.find(o => o.id === under) ?? bad('missing block underneath')
      if (seen.has(next.id)) bad('blocks cannot rest on each other in a loop')
      seen.add(next.id)
      under = next.on
    }
  }
  const springs = list(raw.springs ?? [], 'springs').map(k => {
    const a = ref(k.a, ends, 'block'), b = k.b === null ? null : ref(k.b, ends, 'block')
    if (a === b) bad('a spring needs two different ends')
    return { id: id(k.id), a, b, x: num(k.x, -50, 50, 'x'), y: num(k.y, -50, 50, 'y'), k: num(k.k, 0.1, 2000, 'stiffness'), L0: num(k.L0, 0.05, 20, 'natural length'), ...(b === null ? anchor(k.wall) : {}),
      ...(k.series ? { series: { k: num(obj(k.series).k, 0.1, 2000, 'stiffness'), L0: num(obj(k.series).L0, 0.05, 20, 'natural length') } } : {}), ...at(k.d) }
  })
  const vars = Object.entries(raw.vars ?? {}).filter(([key]) => /^[\w-]{1,40}\.(mass|mus|muk|mag)$/.test(key))
    .map(([key, v]) => [key, num(v, 0, 1e6, 'variable')] as const)
  return syncAnchors({
    v: 1, smooth: raw.smooth === true, e: num(raw.e, 0, 1, 'restitution'), surfaces, blocks, pulleys, strings, springs,
    ...(walls.length ? { walls } : {}),
    ...(raw.time ? { time: num(raw.time, 10, 60, 'run length') } : {}),
    ...(raw.numbered === true ? { numbered: true } : {}),
    ...(vars.length ? { vars: Object.fromEntries(vars) } : {}),
    ...(bodies.length ? { bodies } : {}),
  })
}

/** range each kind of variable is probed within */
export const VAR_RANGE = { mass: [0.1, 20], mus: [0, 1], muk: [0, 1], mag: [0, 60] } as const

/** the scene with every variable given the value `to` chooses */
export function withValues(scene: Scene, to: (key: string, field: keyof typeof VAR_RANGE, now: number) => number): Scene {
  const pick = (id: string, field: keyof typeof VAR_RANGE, now: number) => {
    const key = `${id}.${field}`
    return scene.vars && key in scene.vars ? to(key, field, now) : now
  }
  return {
    ...scene,
    blocks: scene.blocks.map(b => ({
      ...b, mass: pick(b.id, 'mass', b.mass), mus: pick(b.id, 'mus', b.mus), muk: pick(b.id, 'muk', b.muk),
      forces: b.forces.map(f => ({ ...f, mag: pick(f.id, 'mag', f.mag) })),
    })),
    ...(scene.bodies ? { bodies: scene.bodies.map(b => ({
      ...b, mass: pick(b.id, 'mass', b.mass), mus: pick(b.id, 'mus', b.mus), muk: pick(b.id, 'muk', b.muk),
      forces: b.forces.map(f => ({ ...f, mag: pick(f.id, 'mag', f.mag) })),
    })) } : {}),
  }
}
