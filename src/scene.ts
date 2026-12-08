// Scene construction: snapping, examples, and loading saved or imported files.
import {
  BH, BW, normal, pointAt, PULLEY_R, tangent,
  type Block, type Pulley, type Scene, type Surface, type Vec,
} from './physics.ts'

export const uid = () => Math.random().toString(36).slice(2, 9)
const round = (v: number, step: number) => Math.round(v / step) * step

export const newBlock = (o: Partial<Block> = {}): Block =>
  ({ id: uid(), mass: 2, mus: 0.3, muk: 0.25, v0: 0, vy0: 0, accel: null, surf: null, s: 0, x: 0, y: 0, forces: [], ...o })

export const emptyScene = (o: Partial<Scene> = {}): Scene =>
  ({ v: 1, smooth: false, e: 0, surfaces: [], blocks: [], pulleys: [], strings: [], ...o })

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
    blocks: [newBlock({ id: 'b1', surf: 's1', s: 4.4, forces: [{ id: 'f1', mag: 4, angle: 0 }] })],
  }),
  'Atwood machine': () => emptyScene({
    pulleys: [{ id: 'p', x: 5.5, y: 5 }],
    blocks: [newBlock({ id: 'b1', mass: 3, x: 5.05, y: 2.5 }), newBlock({ id: 'b2', mass: 2, x: 5.95, y: 1 })],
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
      newBlock({ id: 'b1', mass: 3, surf: 's1', s: 2, forces: [{ id: 'f1', mag: 25, angle: 0 }] }),
      newBlock({ id: 'b2', mass: 2, surf: 's1', s: 2 + BW }),
    ],
  }),
}

/** puts a block's base at p, snapping onto a surface or under a pulley, clear of other blocks */
export function placeBlock(scene: Scene, b: Block, p: Vec): Block {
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
      const hit = others.find(o => Math.abs(o.s - s) < BW - 1e-6)
      if (hit) s = hit.s + (s >= hit.s ? BW : -BW)
    }
    return { ...b, surf: surf.id, s, ...pointAt(surf, s) }
  }
  let x = round(p.x, 0.25)
  for (const w of scene.pulleys) {
    for (const side of [-PULLEY_R, PULLEY_R]) {
      if (p.y < w.y && Math.abs(p.x - (w.x + side)) < 0.35) x = w.x + side
    }
  }
  return { ...b, surf: null, x, y: Math.max(0, round(p.y, 0.25)) }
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
  const pulleys = list(raw.pulleys, 'pulleys').map(p => ({ id: id(p.id), x: num(p.x, -50, 50, 'x'), y: num(p.y, -50, 50, 'y') }))
  const blocks = list(raw.blocks, 'blocks').map((b): Block => ({
    id: id(b.id),
    mass: num(b.mass, 0.1, 100, 'mass'),
    mus: num(b.mus, 0, 2, 'μs'),
    muk: num(b.muk, 0, 2, 'μk'),
    v0: num(b.v0, -30, 30, 'velocity'),
    vy0: num(b.vy0, -30, 30, 'velocity'),
    accel: b.accel === null ? null : num(b.accel, -30, 30, 'acceleration'),
    surf: b.surf === null ? null : ref(b.surf, surfaces, 'surface'),
    s: num(b.s, 0, 20, 'position'),
    x: num(b.x, -50, 50, 'x'),
    y: num(b.y, -50, 50, 'y'),
    forces: list(b.forces, 'forces').map(f => ({ id: id(f.id), mag: num(f.mag, 0, 1000, 'force'), angle: num(f.angle, -180, 180, 'force angle') })),
  }))
  const strings = list(raw.strings, 'strings').map(l => {
    const a = ref(l.a, blocks, 'block'), b = ref(l.b, blocks, 'block')
    if (a === b) bad('a string needs two different blocks')
    return { id: id(l.id), a, b, over: l.over === null ? null : ref(l.over, pulleys, 'pulley') }
  })
  return { v: 1, smooth: raw.smooth === true, e: num(raw.e, 0, 1, 'restitution'), surfaces, blocks, pulleys, strings }
}
