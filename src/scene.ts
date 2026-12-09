// Scene construction: snapping, examples, and loading saved or imported files.
import {
  baseOf, BH, BW, centreAt, frameAngle, GROUND, normal, pointAt, PULLEY_R, rad, surfaceOf, tangent,
  type Block, type Pulley, type Rigid, type Scene, type Shape, type Spring, type Surface, type Vec,
} from './physics.ts'

export const uid = () => Math.random().toString(36).slice(2, 9)
const round = (v: number, step: number) => Math.round(v / step) * step

export const newBlock = (o: Partial<Block> = {}): Block =>
  ({ id: uid(), mass: 2, mus: 0.3, muk: 0.25, v0: 0, vy0: 0, accel: null, surf: null, s: 0, x: 0, y: 0, forces: [], w: BW, on: null, ...o })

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
  'Impulse on a block': () => emptyScene({
    surfaces: [{ id: 's1', x: 1, y: 1, len: 10, angle: 0 }],
    blocks: [newBlock({ id: 'b1', surf: 's1', s: 2, forces: [{ id: 'f1', mag: 10, angle: 0, at: 0.5 }] })],
  }),
}

/** is `other` resting on `id`, directly or through others? */
const restsOn = (scene: Scene, other: Block, id: string): boolean => {
  const under = scene.blocks.find(o => o.id === other.on)
  return !!under && (under.id === id || restsOn(scene, under, id))
}

/** puts a rotating body with its centre near p: on a surface (round bodies rest on their rim) or in the air */
export function placeRigid(scene: Scene, b: Rigid, p: Vec): Rigid {
  const lift = b.shape === 'rod' ? 0 : b.size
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
    const offset = dx * Math.cos(rad(angle)) + dy * Math.sin(rad(angle))
    const height = dy * Math.cos(rad(angle)) - dx * Math.sin(rad(angle))
    if (height > BH / 2 && height < BH * 1.7 && Math.abs(offset) <= under.w / 2) {
      const placed = { ...b, on: under.id, surf: null, s: round(offset, 0.1) }
      return { ...placed, ...baseOf(scene, placed) }
    }
  }
  let best: { d: number; surf: Surface; s: number } | undefined
  for (const surf of scene.surfaces) {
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
  return { ...b, on: null, surf: null, s: 0, x, y: Math.max(0, round(p.y, 0.25)) }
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

/** a spring from a block to a fixed point, squared up with the block when nearly level or plumb */
export function anchorSpring(scene: Scene, a: Block, p: Vec): Spring {
  const angle = frameAngle(scene, a)
  const c = centreAt(baseOf(scene, a), angle)
  const t = { x: Math.cos(rad(angle)), y: Math.sin(rad(angle)) }
  const dx = p.x - c.x, dy = p.y - c.y
  let end = p
  if (Math.abs(dy * t.x - dx * t.y) < 0.4) {
    const d = dx * t.x + dy * t.y
    end = { x: c.x + d * t.x, y: c.y + d * t.y }
  } else if (Math.abs(dx) < 0.4) end = { x: c.x, y: p.y }
  const L0 = Math.min(20, Math.max(0.05, Math.hypot(end.x - c.x, end.y - c.y)))
  return { id: uid(), a: a.id, b: null, x: end.x, y: end.y, k: 20, L0 }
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
    surf: b.surf === null ? null : ref(b.surf, surfaces, 'surface'),
    s: num(b.s, -20, 20, 'position'),
    w: num(b.w ?? BW, 0.4, 5, 'width'),
    on: b.on == null ? null : String(b.on),
    x: num(b.x, -50, 50, 'x'),
    y: num(b.y, -50, 50, 'y'),
    forces: list(b.forces, 'forces').map(f => ({
      id: id(f.id), mag: num(f.mag, 0, 1000, 'force'), angle: num(f.angle, -180, 180, 'force angle'),
      at: f.at == null ? null : num(f.at, 0, 9, 'impulse time'),
    })),
  }))
  const strings = list(raw.strings, 'strings').map(l => {
    const a = ref(l.a, blocks, 'block'), b = ref(l.b, blocks, 'block')
    if (a === b) bad('a string needs two different blocks')
    return { id: id(l.id), a, b, over: l.over === null ? null : ref(l.over, pulleys, 'pulley'), ...(l.movable === true ? { movable: true } : {}) }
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
    const a = ref(k.a, blocks, 'block'), b = k.b === null ? null : ref(k.b, blocks, 'block')
    if (a === b) bad('a spring needs two different ends')
    return { id: id(k.id), a, b, x: num(k.x, -50, 50, 'x'), y: num(k.y, -50, 50, 'y'), k: num(k.k, 0.1, 2000, 'stiffness'), L0: num(k.L0, 0.05, 20, 'natural length') }
  })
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
  const vars = Object.entries(raw.vars ?? {}).filter(([key]) => /^[\w-]{1,40}\.(mass|mus|muk|mag)$/.test(key))
    .map(([key, v]) => [key, num(v, 0, 1e6, 'variable')] as const)
  return {
    v: 1, smooth: raw.smooth === true, e: num(raw.e, 0, 1, 'restitution'), surfaces, blocks, pulleys, strings, springs,
    ...(raw.time ? { time: num(raw.time, 10, 60, 'run length') } : {}),
    ...(raw.numbered === true ? { numbered: true } : {}),
    ...(vars.length ? { vars: Object.fromEntries(vars) } : {}),
    ...(bodies.length ? { bodies } : {}),
  }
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
