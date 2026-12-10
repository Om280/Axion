// 2D block mechanics. Units: m, kg, s, N; y points up; angles in degrees.
// All blocks are solved together by projected Gauss-Seidel on impulses, so friction,
// strings and contacts need no per-setup formulas.
export const G = 9.8
/** BW is the default block width */
export const BW = 0.8, BH = 0.6, PULLEY_R = 0.45
export const DT = 1 / 240
const MAX_T = 10
const REST = 1e-6
const ITERATIONS = 200

export type Shape = 'disc' | 'ring' | 'sphere' | 'rod'
/** a steady force or impulse at an offset d from the centre (metres: along the surface normal for a round body, along the rod for a rod), or a couple; torque is counter-clockwise positive */
export type RForce = { id: string; kind: 'force' | 'torque'; mag: number; angle: number; at: number | null; d: number }
/** size is the radius, or a rod's length; the body starts on surf at s, else at (x, y); hinge is where a rod is pinned, measured from its centre along it */
export type Rigid = {
  id: string; shape: Shape; mass: number; size: number; mus: number; muk: number
  v0: number; vy0: number; w0: number; phi: number
  surf: string | null; s: number; x: number; y: number; hinge: number | null; forces: RForce[]
}
export type Surface = { id: string; x: number; y: number; len: number; angle: number }
/** angle is measured from the surface the block starts on (horizontal if it starts in the air) */
/** at === null is a steady force in newtons; otherwise an impulse in N·s delivered at that time */
export type Force = { id: string; mag: number; angle: number; at: number | null }
export type Block = {
  id: string; mass: number; mus: number; muk: number
  /** initial velocity along the surface, or horizontal in the air */
  v0: number
  /** initial vertical velocity, used only in the air */
  vy0: number
  /** a given acceleration along the surface, vertical if hanging, else horizontal; null when the forces decide it */
  accel: number | null
  surf: string | null; s: number; x: number; y: number; forces: Force[]
  /** width in metres */
  w: number
  /** the block this one rests on; s is then its offset from that block's centre */
  on: string | null
  /** a movable wedge: w is its base, this the angle of its inclined face (positive rises to the right); blocks rest on the face */
  wedge?: number
}
/** a fixed end held on a wall, a surface or the ground (id says which): d is the distance along it from its start */
export type Anchor = { id: string; d: number }
/** a and b may also be rotating bodies: d is then where end a holds (see attachAt in rigid.ts). b is another block, or null for an end fixed at (x, y), which follows its wall or surface when there is one.
 * series: a second, massless-knotted spring between this one and its far end (k, L0 are the one next to block a). */
export type Spring = { id: string; a: string; b: string | null; x: number; y: number; k: number; L0: number; wall?: Anchor; series?: { k: number; L0: number }; d?: number }
/** the single spring a chain of two in series acts as: 1/k = 1/k1 + 1/k2, natural lengths add */
export const springEq = (s: Pick<Spring, 'k' | 'L0' | 'series'>) =>
  s.series ? { k: (s.k * s.series.k) / (s.k + s.series.k), L0: s.L0 + s.series.L0 } : { k: s.k, L0: s.L0 }
/** a fixed rigid surface starting at (x, y), going len along angle; side -1 flips which face is free (a ceiling is angle 0, side -1) */
export type Wall = { id: string; x: number; y: number; len: number; angle: number; side: 1 | -1 }
export const wallNormal = (w: Wall): Vec => ({ x: -w.side * Math.sin(rad(w.angle)), y: w.side * Math.cos(rad(w.angle)) })
export const wallPoint = (w: Wall, d: number): Vec => ({ x: w.x + d * Math.cos(rad(w.angle)), y: w.y + d * Math.sin(rad(w.angle)) })
export const isWedge = (b: Block) => b.wedge !== undefined
/** height of a wedge, and the half length of its inclined face */
export const wedgeHeight = (b: Block) => b.w * Math.abs(Math.tan(rad(b.wedge ?? 0)))
export const faceHalf = (b: Block) => (isWedge(b) ? b.w / (2 * Math.cos(rad(b.wedge!))) : b.w / 2)
/** mass is for a uniform disc wheel; absent or 0 is an ideal massless pulley */
export type Pulley = { id: string; x: number; y: number; mass?: number }
/** a or b may be a rotating body, end a held at d (see attachAt in rigid.ts).
 * movable: block a hangs from a light movable pulley, so two lengths of string hold it (over a fixed pulley only).
 * b === null ties the string to a fixed point (x, y), which follows its wall when there is one. */
export type Link = { id: string; a: string; b: string | null; over: string | null; movable?: boolean; x?: number; y?: number; wall?: Anchor; d?: number }
export const falls = (l: Link) => (l.movable && l.over ? 2 : 1)
/** I/R² of a pulley wheel */
export const wheelMass = (scene: Scene, id: string | null) => (scene.pulleys.find(p => p.id === id)?.mass ?? 0) / 2
/** rim speed (positive feeds string to side a) and how much string has been fed that way */
type Wheel = { u: number; wound: number; a0: number; b0: number }
export type Scene = {
  v: 1
  /** true switches all friction off without losing the blocks' coefficients */
  smooth: boolean
  /** coefficient of restitution between blocks */
  e: number
  /** seconds to simulate; absent means up to 10, ending when the motion does */
  time?: number
  /** label blocks 1, 2, 3 instead of A, B, C */
  numbered?: boolean
  /** quantities treated as unknown ("<id>.mass", ".mus", ".muk", ".mag"), with the value each had when marked */
  vars?: Record<string, number>
  surfaces: Surface[]; blocks: Block[]; pulleys: Pulley[]; strings: Link[]; springs: Spring[]
  /** fixed walls and ceilings: blocks collide with them (restitution e), rest against them and rub on them */
  walls?: Wall[]
  /** rotating bodies, solved with the blocks: they touch them, the walls and each other, and strings and springs may end on them (see rigid.ts) */
  bodies?: Rigid[]
}

export type Kind = 'gravity' | 'applied' | 'normal' | 'friction' | 'tension' | 'contact' | 'drive' | 'spring'
/**
 * key is unique per block: g, N, f, drive, an applied force, string or spring id, or the other block's id
 * for a side contact. N:<id> and f:<id> are the reactions from a block stacked on this one.
 */
export type Acting = { key: string; kind: Kind; fx: number; fy: number }
export type Sample = {
  x: number; y: number; vx: number; vy: number; ax: number; ay: number
  surf: string | null; on: string | null; angle: number; sticking: boolean; forces: Acting[]
}
/** the velocity change each block got from impulses delivered at time t */
export type Impact = { t: number; dv: Record<string, Vec>; J: Record<string, Vec> }
export type Run = { samples: Record<string, Sample[]>; duration: number; conflict: boolean; impacts: Impact[]; wheelEnergy: number[] }
export type Vec = { x: number; y: number }

export const GROUND: Surface = { id: 'ground', x: -200, y: 0, len: 400, angle: 0 }

export const rad = (d: number) => (d * Math.PI) / 180
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y
export const tangent = (s: Surface): Vec => ({ x: Math.cos(rad(s.angle)), y: Math.sin(rad(s.angle)) })
export const normal = (s: Surface): Vec => ({ x: -Math.sin(rad(s.angle)), y: Math.cos(rad(s.angle)) })
export const pointAt = (s: Surface, d: number): Vec => ({ x: s.x + d * tangent(s).x, y: s.y + d * tangent(s).y })
export const surfaceOf = (scene: Scene, id: string | null) =>
  id === GROUND.id ? GROUND : scene.surfaces.find(s => s.id === id)
const along = (angle: number): Vec => ({ x: Math.cos(rad(angle)), y: Math.sin(rad(angle)) })
const across = (angle: number): Vec => ({ x: -Math.sin(rad(angle)), y: Math.cos(rad(angle)) })
/** the inclination of whatever the block starts on; the face of a wedge adds its own angle */
export const frameAngle = (scene: Scene, b: Block): number => {
  const under = scene.blocks.find(o => o.id === b.on)
  return under ? frameAngle(scene, under) + (under.wedge ?? 0) : surfaceOf(scene, b.surf)?.angle ?? 0
}
export const worldForces = (scene: Scene, b: Block) => {
  const ref = frameAngle(scene, b)
  return b.forces.map(f => ({ ...f, angle: f.angle + ref }))
}
/** a point on the top face of a block, `offset` along it from the middle */
const topOf = (base: Vec, angle: number, offset: number): Vec => ({
  x: base.x + across(angle).x * BH + along(angle).x * offset,
  y: base.y + across(angle).y * BH + along(angle).y * offset,
})
/** where a block resting on `under` has its base, `offset` along the top face (or the inclined face of a wedge) */
const faceOf = (under: Block, base: Vec, angle: number, offset: number): Vec => {
  if (!isWedge(under)) return topOf(base, angle, offset)
  const mid = { x: base.x + across(angle).x * wedgeHeight(under) / 2, y: base.y + across(angle).y * wedgeHeight(under) / 2 }
  const t = along(angle + under.wedge!)
  return { x: mid.x + t.x * offset, y: mid.y + t.y * offset }
}
export const baseOf = (scene: Scene, b: Block): Vec => {
  const under = scene.blocks.find(o => o.id === b.on)
  if (under) return faceOf(under, baseOf(scene, under), frameAngle(scene, under), b.s)
  const surf = surfaceOf(scene, b.surf)
  return surf ? pointAt(surf, b.s) : { x: b.x, y: b.y }
}
export const centreAt = (base: Vec, angle: number): Vec =>
  ({ x: base.x + (across(angle).x * BH) / 2, y: base.y + (across(angle).y * BH) / 2 })
/** where a block or wedge is drawn from and its force arrows start: a block's middle, a wedge's centroid (a third of the way up, and of the base from the upright side) */
export function centroidOf(b: Block, base: Vec, angle: number): Vec {
  if (!isWedge(b)) return centreAt(base, angle)
  const t = along(angle), n = across(angle), lx = Math.sign(b.wedge!) * b.w / 6, ly = wedgeHeight(b) / 3
  return { x: base.x + t.x * lx + n.x * ly, y: base.y + t.y * lx + n.y * ly }
}

/** where the two halves of a string leave the pulley wheel, for block centres a and b */
export function rimPoints(p: Pulley, a: Vec, b: Vec): [Vec, Vec] {
  // clockwise angle from straight down: the larger one takes the left side of the wheel
  const turn = (q: Vec) => Math.atan2(p.x - q.x, p.y - q.y)
  const rim = (q: Vec, side: number) => {
    const d = Math.max(Math.hypot(q.x - p.x, q.y - p.y), PULLEY_R)
    const t = Math.atan2(q.y - p.y, q.x - p.x) + side * Math.acos(PULLEY_R / d)
    return { x: p.x + PULLEY_R * Math.cos(t), y: p.y + PULLEY_R * Math.sin(t) }
  }
  const aLeft = turn(a) >= turn(b)
  return [rim(a, aLeft ? -1 : 1), rim(b, aLeft ? 1 : -1)]
}

const unit = (from: Vec, to: Vec): Vec => {
  const d = Math.hypot(to.x - from.x, to.y - from.y) || 1
  return { x: (to.x - from.x) / d, y: (to.y - from.y) / d }
}

/** string length and the unit vectors pointing from the string towards each block */
export function stringGeometry(scene: Scene, l: Link, a: Vec, b: Vec) {
  const p = scene.pulleys.find(p => p.id === l.over)
  const [pa, pb] = p ? rimPoints(p, a, b) : [b, a]
  const sideA = p ? Math.hypot(a.x - pa.x, a.y - pa.y) : Math.hypot(a.x - b.x, a.y - b.y)
  const sideB = p ? Math.hypot(b.x - pb.x, b.y - pb.y) : 0
  return { pa, pb, sideA: falls(l) * sideA, sideB, length: falls(l) * sideA + sideB, ua: unit(pa, a), ub: unit(pb, b) }
}

/** where the massless knot between two springs in series sits: equal tensions fix it exactly, on the line from a to b */
export function knotAt(s: Spring, a: Vec, b: Vec): Vec {
  const e = springEq(s), u = unit(a, b)
  const d = s.L0 + (e.k * (Math.hypot(b.x - a.x, b.y - a.y) - e.L0)) / s.k
  return { x: a.x + u.x * d, y: a.y + u.y * d }
}

/** the fixed point a string with b === null is tied to */
export const fixedEnd = (l: { x?: number; y?: number }): Vec => ({ x: l.x ?? 0, y: l.y ?? 0 })

const isTied = (scene: Scene, id: string) => scene.strings.some(l => l.a === id || l.b === id)

/** the axis a block's given motion is measured on, and its initial velocity */
export function startMotion(scene: Scene, b: Block) {
  if (b.surf || b.on) {
    const axis = along(frameAngle(scene, b))
    return { axis, speed: b.v0, vx: b.v0 * axis.x, vy: b.v0 * axis.y }
  }
  if (isTied(scene, b.id)) return { axis: { x: 0, y: 1 }, speed: b.vy0, vx: 0, vy: b.vy0 }
  return { axis: { x: 1, y: 0 }, speed: b.v0, vx: b.v0, vy: b.vy0 }
}

export type State = {
  b: Block; x: number; y: number; vx: number; vy: number
  surf: string | null; on: string | null; offset: number; angle: number; done: boolean; out: Sample[]
}
/** a block's velocity while a step is being solved */
export type Holder = { s: State; vx: number; vy: number; forces: Acting[] }
/** rotating bodies solved in the same step as the blocks (see rigid.ts) */
export type World = {
  /** true while some body is still moving in the run; stop ends the whole run */
  alive(): boolean
  stop: boolean
  /** before step i: impulses, steady forces and contacts, with the blocks where they are now */
  prepare(i: number, live: State[]): void
  /** steady forces bodies put on a block (springs) */
  forces(id: string): Acting[]
  /** start of a solve: the blocks' velocities, shared with the body rows */
  begin(blocks: Holder[]): void
  /** one Gauss-Seidel pass over the body rows: the largest impulse change */
  iterate(): number
  /** true if static friction on a body gave way: solve again */
  broke(): boolean
  /** records the forces bodies put on blocks */
  finish(add: (o: Holder, key: string, kind: Kind, d: Vec, j: number) => void): void
  /** moves the bodies on one step */
  advance(i: number): void
}

/** the scene without the strings and springs that end on a rotating body (those are the bodies' to solve) */
export function blockOnly(scene: Scene): Scene {
  const ids = new Set(scene.blocks.map(b => b.id))
  const ok = (o: { a: string; b: string | null }) => ids.has(o.a) && (o.b === null || ids.has(o.b))
  return scene.strings.every(ok) && scene.springs.every(ok) ? scene : { ...scene, strings: scene.strings.filter(ok), springs: scene.springs.filter(ok) }
}

/**
 * One time step for every live block: returns the new velocities and records the forces.
 * With `kicks`, it instead resolves instantaneous impulses: no time passes, so steady forces do nothing.
 */
function solve(scene: Scene, live: State[], lengths: number[], wheels: Map<string, Wheel>, time: number, kicks?: Map<State, Vec>, world?: World) {
  const slipping = new Set<State>()
  for (;;) {
    const bodies = live.map(s => {
      const touching = !!surfaceOf(scene, s.surf) || !!s.on
      // vertical for a hanging block, so a given acceleration acts along its string
      const t = touching ? along(s.angle) : isTied(scene, s.b.id) ? { x: 0, y: 1 } : { x: 1, y: 0 }
      const n = touching ? across(s.angle) : { x: 0, y: 1 }
      const forces: Acting[] = []
      if (!kicks) {
        forces.push({ key: 'g', kind: 'gravity', fx: 0, fy: -s.b.mass * G })
        for (const f of worldForces(scene, s.b)) {
          if (f.at === null) forces.push({ key: f.id, kind: 'applied', fx: f.mag * Math.cos(rad(f.angle)), fy: f.mag * Math.sin(rad(f.angle)) })
        }
        // spring forces are read half a step ahead, which keeps oscillations from growing
        const ahead = (o: State) => centreAt({ x: o.x + (o.vx * DT) / 2, y: o.y + (o.vy * DT) / 2 }, o.angle)
        for (const k of scene.springs) {
          if (k.a !== s.b.id && k.b !== s.b.id) continue
          const other = live.find(o => o.b.id === (k.a === s.b.id ? k.b : k.a))
          if (k.b !== null && !other) continue
          const from = ahead(s), to = other ? ahead(other) : k
          const length = Math.hypot(to.x - from.x, to.y - from.y)
          const eq = springEq(k)
          const pull = length > 1e-9 ? (eq.k * (length - eq.L0)) / length : 0
          forces.push({ key: k.id, kind: 'spring', fx: pull * (to.x - from.x), fy: pull * (to.y - from.y) })
        }
        if (world) forces.push(...world.forces(s.b.id))
      }
      const kick = kicks?.get(s) ?? { x: 0, y: 0 }
      const vx = s.vx + (DT * forces.reduce((sum, f) => sum + f.fx, 0) + kick.x) / s.b.mass
      const vy = s.vy + (DT * forces.reduce((sum, f) => sum + f.fy, 0) + kick.y) / s.b.mass
      const below = live.find(o => o.b.id === s.on)
      const vt = (s.vx - (below?.vx ?? 0)) * t.x + (s.vy - (below?.vy ?? 0)) * t.y
      const atRest = Math.abs(vt) < REST
      const mu = scene.smooth ? 0 : atRest && !slipping.has(s) ? s.b.mus : s.b.muk
      return { s, touching, t, n, vt, atRest, mu, forces, vx, vy, jn: 0, jf: 0, jd: 0, centre: centreAt(s, s.angle) }
    })
    type Body = (typeof bodies)[number]
    const push = (o: Body, d: Vec, j: number) => {
      o.vx += (j * d.x) / o.s.b.mass
      o.vy += (j * d.y) / o.s.b.mass
    }
    const underneath = new Map(bodies.map(o => [o, bodies.find(u => u.s.b.id === o.s.on)]))
    /** velocity relative to the block below, if any */
    const slide = (o: Body, d: Vec) => {
      const u = underneath.get(o)
      return (o.vx - (u?.vx ?? 0)) * d.x + (o.vy - (u?.vy ?? 0)) * d.y
    }
    /** the impulse that changes that relative velocity by one unit */
    const effective = (o: Body) => 1 / (1 / o.s.b.mass + 1 / (underneath.get(o)?.s.b.mass ?? Infinity))
    /** pushes a block and reacts on the one below it */
    const mutual = (o: Body, d: Vec, j: number) => {
      push(o, d, j)
      const u = underneath.get(o)
      if (u) push(u, d, -j)
    }

    const strings = scene.strings.flatMap((l, i) => {
      const a = bodies.find(o => o.s.b.id === l.a)
      // a string tied to a fixed point pulls against something that never moves
      const b = l.b === null ? ({ s: { b: { mass: Infinity } }, vx: 0, vy: 0, centre: fixedEnd(l), forces: [] } as unknown as (typeof bodies)[number]) : bodies.find(o => o.s.b.id === l.b)
      if (!a || !b) return []
      const g = stringGeometry(scene, l, a.centre, b.centre)
      // largest rate a length may grow at; negative pulls a stretched string back
      const rate = (slack: number) => (slack > 0 ? slack : slack * 0.1) / DT
      const wheel = wheels.get(l.id)
      return [{
        id: l.id, a, b, ua: g.ua, ub: g.ub, n: falls(l), limit: rate(lengths[i] - g.length), j: 0, jb: 0,
        // a wheel with mass lets the two sides carry different tensions, so each side is its own constraint
        wheel: wheel && { u: wheel.u, I: wheelMass(scene, l.over), limitA: rate(wheel.a0 + wheel.wound - g.sideA), limitB: rate(wheel.b0 - wheel.wound - g.sideB) },
      }]
    })

    const contacts = bodies.flatMap((a, i) => bodies.slice(i + 1).flatMap(other => {
      const surf = surfaceOf(scene, a.s.surf)
      if (!surf || a.s.surf !== other.s.surf) return []
      const position = (o: Body) => dot({ x: o.s.x - surf.x, y: o.s.y - surf.y }, a.t)
      const [low, high] = position(a) <= position(other) ? [a, other] : [other, a]
      const gap = position(high) - position(low) - (a.s.b.w + other.s.b.w) / 2
      const closing = low.s.vx * a.t.x + low.s.vy * a.t.y - (high.s.vx * a.t.x + high.s.vy * a.t.y)
      if (gap - closing * DT > 1e-6) return []
      const target = closing > 0.2 ? scene.e * closing : Math.max(0, -gap) * 0.1 / DT
      return [{ low, high, t: a.t, target, j: 0 }]
    }))

    // a wall is a fixed surface: a block or wedge touching it gets a normal impulse and friction
    const touchingWalls = (scene.walls ?? []).flatMap(w => bodies.flatMap(o => {
      const n = wallNormal(w), t = { x: Math.cos(rad(w.angle)), y: Math.sin(rad(w.angle)) }
      const tb = along(o.s.angle), nb = across(o.s.angle), hw = o.s.b.w / 2
      // the four corners of a block, or the three of a wedge (its upright side is on the side it rises to)
      const local: [number, number][] = isWedge(o.s.b)
        ? [[-hw, -BH / 2], [hw, -BH / 2], [Math.sign(o.s.b.wedge!) * hw, wedgeHeight(o.s.b) - BH / 2]]
        : [[-hw, -BH / 2], [hw, -BH / 2], [hw, BH / 2], [-hw, BH / 2]]
      const corners = local.map(([a, b]) => ({ x: o.centre.x - w.x + tb.x * a + nb.x * b, y: o.centre.y - w.y + tb.y * a + nb.y * b }))
      const gap = Math.min(...corners.map(c => dot(c, n))), us = corners.map(c => dot(c, t))
      // beside the wall's ends, or well inside it, there is nothing to touch
      if (Math.max(...us) < 0 || Math.min(...us) > w.len || gap < -0.5) return []
      const approach = -(o.s.vx * n.x + o.s.vy * n.y)
      if (gap - approach * DT > 1e-6) return []
      const target = approach > 0.2 ? scene.e * approach : gap > 0 ? -gap / DT : (-gap * 0.1) / DT
      const atRest = Math.abs(o.s.vx * t.x + o.s.vy * t.y) < REST
      return [{ id: w.id, o, n, t, target, atRest, mu: 0, jn: 0, jf: 0 }]
    }))
    const wallMu = (c: (typeof touchingWalls)[number]) => (scene.smooth ? 0 : c.atRest && !slipping.has(c.o.s) ? c.o.s.b.mus : c.o.s.b.muk)

    world?.begin(bodies)
    const impulses = () => [...bodies.flatMap(o => [o.jn, o.jf, o.jd]), ...strings.flatMap(c => [c.j, c.jb]), ...contacts.map(c => c.j), ...touchingWalls.flatMap(c => [c.jn, c.jf])]
    for (let it = 0; it < ITERATIONS; it++) {
      const before = impulses()
      for (const o of bodies) {
        if (o.touching) {
          const jn = Math.max(0, o.jn - slide(o, o.n) * effective(o))
          mutual(o, o.n, jn - o.jn)
          o.jn = jn
          let jf = 0
          if (o.s.b.accel === null) {
            const want = o.jf - slide(o, o.t) * effective(o)
            jf = Math.max(-o.mu * o.jn, Math.min(o.mu * o.jn, want))
          } else {
            // the motion is given, so friction is kinetic and opposes it
            const moving = o.vt || startMotion(scene, o.s.b).speed + o.s.b.accel * (time + DT)
            jf = -Math.sign(moving) * (scene.smooth ? 0 : o.s.b.muk) * o.jn
          }
          mutual(o, o.t, jf - o.jf)
          o.jf = jf
        }
        if (o.s.b.accel !== null) {
          const target = startMotion(scene, o.s.b).speed + o.s.b.accel * (time + DT)
          const dj = (target - (o.vx * o.t.x + o.vy * o.t.y)) * o.s.b.mass
          push(o, o.t, dj)
          o.jd += dj
        }
      }
      for (const c of strings) {
        const va = dot(c.ua, { x: c.a.vx, y: c.a.vy }), vb = dot(c.ub, { x: c.b.vx, y: c.b.vy })
        const ma = c.a.s.b.mass, mb = c.b.s.b.mass, w = c.wheel
        let j: number, jb = 0
        if (!w) {
          j = Math.max(0, c.j + (c.n * va + vb - c.limit) / ((c.n * c.n) / ma + 1 / mb))
        } else {
          // the two sides share the wheel: solve them together, dropping a side that goes slack
          const ka = (c.n * c.n) / ma + 1 / w.I, kb = 1 / mb + 1 / w.I, k = -1 / w.I
          const da = c.n * va - w.u - w.limitA, db = vb + w.u - w.limitB
          j = c.j + (kb * da - k * db) / (ka * kb - k * k)
          jb = c.jb + (ka * db - k * da) / (ka * kb - k * k)
          if (j < 0) { j = 0; jb = Math.max(0, c.jb + (db - k * -c.j) / kb) }
          else if (jb < 0) { jb = 0; j = Math.max(0, c.j + (da - k * -c.jb) / ka) }
          w.u += (j - c.j - (jb - c.jb)) / w.I
        }
        push(c.a, c.ua, c.n * (c.j - j))
        push(c.b, c.ub, w ? c.jb - jb : c.j - j)
        c.j = j
        c.jb = jb
      }
      for (const c of contacts) {
        const rel = (c.high.vx - c.low.vx) * c.t.x + (c.high.vy - c.low.vy) * c.t.y
        const j = Math.max(0, c.j + (c.target - rel) / (1 / c.low.s.b.mass + 1 / c.high.s.b.mass))
        push(c.high, c.t, j - c.j)
        push(c.low, c.t, c.j - j)
        c.j = j
      }
      for (const c of touchingWalls) {
        const m = c.o.s.b.mass
        const jn = Math.max(0, c.jn + (c.target - (c.o.vx * c.n.x + c.o.vy * c.n.y)) * m)
        push(c.o, c.n, jn - c.jn)
        c.jn = jn
        c.mu = wallMu(c)
        const jf = Math.max(-c.mu * jn, Math.min(c.mu * jn, c.jf - (c.o.vx * c.t.x + c.o.vy * c.t.y) * m))
        push(c.o, c.t, jf - c.jf)
        c.jf = jf
      }
      const moved = world ? world.iterate() : 0
      // stop once no impulse is still changing
      if (moved < 1e-13 && impulses().every((j, i) => Math.abs(j - before[i]) < 1e-10)) break
    }

    // a block that broke free of static friction slides with kinetic friction: solve again
    const broke = bodies.filter(o =>
      o.atRest && !slipping.has(o.s) && o.s.b.accel === null && o.mu > o.s.b.muk && Math.abs(slide(o, o.t)) > 1e-7)
    const brokeWall = touchingWalls.filter(c => c.atRest && !slipping.has(c.o.s) && c.mu > c.o.s.b.muk && Math.abs(c.o.vx * c.t.x + c.o.vy * c.t.y) > 1e-7)
    const bodyBroke = world?.broke() ?? false
    if (broke.length || brokeWall.length || bodyBroke) {
      broke.forEach(o => slipping.add(o.s))
      brokeWall.forEach(c => slipping.add(c.o.s))
      continue
    }

    const add = (o: Body, key: string, kind: Kind, d: Vec, j: number) => {
      if (Math.abs(j) > 1e-9) o.forces.push({ key, kind, fx: (j * d.x) / DT, fy: (j * d.y) / DT })
    }
    for (const o of bodies) {
      add(o, 'N', 'normal', o.n, o.jn)
      add(o, 'f', 'friction', o.t, o.jf)
      add(o, 'drive', 'drive', o.t, o.jd)
      const u = underneath.get(o)
      if (u) {
        add(u, `N:${o.s.b.id}`, 'normal', o.n, -o.jn)
        add(u, `f:${o.s.b.id}`, 'friction', o.t, -o.jf)
      }
    }
    for (const c of strings) {
      add(c.a, c.id, 'tension', c.ua, -c.n * c.j)
      add(c.b, c.id, 'tension', c.ub, -(c.wheel ? c.jb : c.j))
      const wheel = wheels.get(c.id)
      if (wheel && c.wheel) {
        if (!kicks) wheel.wound += ((wheel.u + c.wheel.u) / 2) * DT
        wheel.u = c.wheel.u
      }
    }
    for (const c of touchingWalls) {
      add(c.o, `N@${c.id}`, 'normal', c.n, c.jn)
      add(c.o, `f@${c.id}`, 'friction', c.t, c.jf)
    }
    for (const c of contacts) {
      add(c.high, c.low.s.b.id, 'contact', c.t, c.j)
      add(c.low, c.high.s.b.id, 'contact', c.t, -c.j)
    }
    world?.finish((o, key, kind, d, j) => add(o as Body, key, kind, d, j))
    return bodies
  }
}

/** another surface (or the ground) that carries on from the end point p */
export function junction(scene: Scene, from: Surface, p: Vec, vx: number) {
  for (const s of scene.surfaces) {
    if (s.id === from.id) continue
    for (const d of [0, s.len]) {
      const q = pointAt(s, d)
      if (Math.hypot(q.x - p.x, q.y - p.y) < 0.15) return { surf: s, s: d, dir: d === 0 ? 1 : -1 }
    }
  }
  if (from !== GROUND && Math.abs(p.y) < 0.15) return { surf: GROUND, s: p.x - GROUND.x, dir: Math.sign(vx) || 1 }
}

/** moves a block through one step: stays on its surface, passes a junction, takes off or lands */
function advance(scene: Scene, o: State, vx: number, vy: number, lifted: boolean) {
  const px = o.x, py = o.y
  o.x += ((o.vx + vx) / 2) * DT
  o.y += ((o.vy + vy) / 2) * DT
  o.vx = vx
  o.vy = vy
  const surf = surfaceOf(scene, o.surf)
  if (surf && !lifted) {
    const t = tangent(surf)
    let speed = dot({ x: vx, y: vy }, t)
    // trapezoidal position, kept exactly on the line
    let s = dot({ x: o.x - surf.x, y: o.y - surf.y }, t)
    if (Math.abs(speed) < REST) speed = 0
    let on: Surface | undefined = surf
    if (s < 0 || s > surf.len) {
      const j = junction(scene, surf, pointAt(surf, s < 0 ? 0 : surf.len), speed * t.x)
      if (j) {
        // shortcut: speed is kept at a junction (ideal smooth joint), model impact loss if needed
        speed = j.dir * Math.abs(speed)
        on = j.surf
        s = j.s + j.dir * 0.001
      } else on = undefined
    }
    if (on) {
      ;({ x: o.x, y: o.y } = pointAt(on, s))
      o.vx = speed * tangent(on).x
      o.vy = speed * tangent(on).y
    }
    o.surf = on?.id ?? null
    o.angle = on?.angle ?? 0
    return
  }
  o.surf = null
  o.angle = 0
  for (const c of [...scene.surfaces, GROUND]) {
    const t = tangent(c), n = normal(c)
    const height = (x: number, y: number) => dot({ x: x - c.x, y: y - c.y }, n)
    const at = dot({ x: o.x - c.x, y: o.y - c.y }, t)
    if (height(px, py) >= -1e-9 && height(o.x, o.y) < -1e-9 && at >= 0 && at <= c.len) {
      const speed = dot({ x: o.vx, y: o.vy }, t)
      o.surf = c.id
      o.angle = c.angle
      ;({ x: o.x, y: o.y } = pointAt(c, at))
      o.vx = speed * t.x
      o.vy = speed * t.y
      return
    }
  }
}

/** ids tied to the block by strings, itself included */
function tied(scene: Scene, id: string) {
  const out = new Set([id])
  for (const i of out) for (const l of scene.strings) if (l.b !== null && (l.a === i || l.b === i)) out.add(l.a === i ? l.b : l.a)
  return out
}

/**
 * A velocity given to one block belongs to everything on its string: set the others to match
 * instead of letting the first step split the momentum. True if two given values disagree.
 */
function shareVelocities(scene: Scene, states: State[]) {
  const queue = states.filter(s => startMotion(scene, s.b).speed !== 0)
  const known = new Set(queue)
  let conflict = false
  for (const a of queue) {
    for (const l of scene.strings) {
      if ((l.a !== a.b.id && l.b !== a.b.id) || l.b === null) continue
      const b = states.find(s => s.b.id === (l.a === a.b.id ? l.b : l.a))!
      const g = stringGeometry(scene, l, centreAt(a, a.angle), centreAt(b, b.angle))
      const [mine, theirs] = l.a === a.b.id ? [g.ua, g.ub] : [g.ub, g.ua]
      const [mineFalls, theirFalls] = l.a === a.b.id ? [falls(l), 1] : [1, falls(l)]
      const { axis } = startMotion(scene, b.b)
      const along = dot(axis, theirs)
      if (Math.abs(along) < 0.1) continue
      const speed = (-mineFalls * dot({ x: a.vx, y: a.vy }, mine)) / (theirFalls * along)
      if (known.has(b)) {
        if (Math.abs(dot({ x: b.vx, y: b.vy }, axis) - speed) > 0.01) conflict = true
        continue
      }
      b.vx = speed * axis.x
      b.vy = speed * axis.y
      known.add(b)
      queue.push(b)
    }
  }
  return conflict
}

/** how far a run is followed sideways: past everything that was built */
function bounds(scene: Scene) {
  const xs = [
    ...scene.surfaces.flatMap(s => [s.x, pointAt(s, s.len).x]),
    ...scene.blocks.map(b => baseOf(scene, b).x),
    ...scene.pulleys.map(p => p.x),
    ...(scene.walls ?? []).flatMap(w => [w.x, wallPoint(w, w.len).x]),
    ...scene.springs.filter(k => k.b === null).map(k => k.x),
  ]
  // a longer run is followed further
  const far = (scene.time ?? MAX_T) / MAX_T
  return { lo: Math.min(-4, ...xs.map(x => x - 4)) * far, hi: Math.max(16, ...xs.map(x => x + 4)) * far }
}

type Bodies = ReturnType<typeof solve>

/** moves everything on by one step, carrying stacked blocks with the ones below them */
function move(scene: Scene, bodies: Bodies) {
  const byId = new Map(bodies.map(o => [o.s.b.id, o]))
  const lifted = (o: Bodies[number]) => {
    const u = o.s.on ? byId.get(o.s.on) : undefined
    return o.jn === 0 && (o.vx - (u?.vx ?? 0)) * o.n.x + (o.vy - (u?.vy ?? 0)) * o.n.y > 1e-6
  }
  const depth = (s: State): number => (s.on ? 1 + depth(byId.get(s.on)!.s) : 0)
  // measured before anything moves
  const riders = bodies.filter(o => o.s.on).map(o => {
    const u = byId.get(o.s.on!)!
    return { o, level: depth(o.s), free: lifted(o), rel: (o.vx - u.vx) * o.t.x + (o.vy - u.vy) * o.t.y }
  })
  for (const o of bodies) if (!o.s.on) advance(scene, o.s, o.vx, o.vy, lifted(o))
  for (const { o, free, rel } of riders.sort((a, b) => a.level - b.level)) {
    const s = o.s
    const u = byId.get(s.on!)!.s
    const offset = s.offset + ((o.vt + rel) / 2) * DT
    // off once its centre passes the edge of the block below
    if (free || Math.abs(offset) > faceHalf(u.b)) {
      s.on = null
      s.angle = 0
      s.x += ((s.vx + o.vx) / 2) * DT
      s.y += ((s.vy + o.vy) / 2) * DT
      s.vx = o.vx
      s.vy = o.vy
      continue
    }
    const face = u.angle + (u.b.wedge ?? 0)
    const t = along(face)
    s.offset = offset
    s.angle = face
    ;({ x: s.x, y: s.y } = faceOf(u.b, u, u.angle, offset))
    s.vx = u.vx + rel * t.x
    s.vy = u.vy + rel * t.y
  }
}

/** world: rotating bodies stepped and solved together with the blocks */
export function simulate(full: Scene, world?: World): Run {
  const scene = blockOnly(full)
  const states: State[] = scene.blocks.map(b => {
    const { vx, vy } = startMotion(scene, b)
    return {
      b, ...baseOf(scene, b), vx, vy, angle: frameAngle(scene, b),
      surf: b.on ? null : surfaceOf(scene, b.surf)?.id ?? null, on: b.on, offset: b.s, done: false, out: [],
    }
  })
  let conflict = shareVelocities(scene, states)
  /** where the two ends of a string are: block centres, or a block and its fixed point */
  const ends = (l: Link): [Vec, Vec] => {
    const [a, b] = [l.a, l.b].map(id => states.find(s => s.b.id === id))
    return [centreAt(a!, a!.angle), b ? centreAt(b, b.angle) : fixedEnd(l)]
  }
  const lengths = scene.strings.map(l => {
    return stringGeometry(scene, l, ...ends(l)).length
  })
  const wheels = new Map<string, Wheel>()
  for (const l of scene.strings) {
    if (!wheelMass(scene, l.over)) continue
    const a = states.find(s => s.b.id === l.a)!
    const g = stringGeometry(scene, l, ...ends(l))
    wheels.set(l.id, { u: falls(l) * dot(g.ua, { x: a.vx, y: a.vy }), wound: 0, a0: g.sideA, b0: g.sideB })
  }
  const wheelEnergy: number[] = []
  const limit = bounds(scene)
  const impacts: Impact[] = []
  const latest = Math.max(0, ...scene.blocks.flatMap(b => b.forces.map(f => f.at ?? 0)))
  let last = 0
  const longest = scene.time ?? MAX_T
  for (let i = 0; i <= longest / DT; i++) {
    const live = states.filter(s => !s.done)
    if ((!live.length && !world?.alive()) || world?.stop) break
    // a block whose support has left the run is on its own
    for (const s of live) if (s.on && !live.some(o => o.b.id === s.on)) s.on = null

    const kicks = new Map<State, Vec>()
    for (const s of live) {
      for (const f of worldForces(scene, s.b)) {
        if (f.at === null || Math.round(f.at / DT) !== i) continue
        const j = kicks.get(s) ?? { x: 0, y: 0 }
        kicks.set(s, { x: j.x + f.mag * Math.cos(rad(f.angle)), y: j.y + f.mag * Math.sin(rad(f.angle)) })
      }
    }
    if (kicks.size) {
      const impact: Impact = { t: i * DT, dv: {}, J: {} }
      for (const o of solve(scene, live, lengths, wheels, i * DT, kicks)) {
        impact.dv[o.s.b.id] = { x: o.vx - o.s.vx, y: o.vy - o.s.vy }
        const j = kicks.get(o.s)
        if (j) impact.J[o.s.b.id] = j
        o.s.vx = o.vx
        o.s.vy = o.vy
      }
      impacts.push(impact)
    }

    world?.prepare(i, live)
    wheelEnergy.push(scene.strings.reduce((sum, l) => sum + 0.5 * wheelMass(scene, l.over) * (wheels.get(l.id)?.u ?? 0) ** 2, 0))
    const bodies = solve(scene, live, lengths, wheels, i * DT, undefined, world)
    for (const o of bodies) {
      const s = o.s
      const sum = (k: 'fx' | 'fy') => o.forces.reduce((t, f) => t + f[k], 0) / s.b.mass
      const below = bodies.find(u => u.s.b.id === s.on)
      const slip = (o.vx - (below?.vx ?? 0)) * o.t.x + (o.vy - (below?.vy ?? 0)) * o.t.y
      s.out.push({
        x: s.x, y: s.y, vx: s.vx, vy: s.vy, ax: sum('fx'), ay: sum('fy'),
        surf: s.surf, on: s.on, angle: s.angle, sticking: o.atRest && Math.abs(slip) < REST, forces: o.forces,
      })
      if (Math.hypot(s.vx, s.vy) > 1e-3 || Math.hypot(sum('fx'), sum('fy')) > 1e-3) last = i * DT
      // two given motions that the strings or contacts cannot both satisfy
      if (i === 0 && s.b.accel !== null && Math.abs(o.vx * o.t.x + o.vy * o.t.y - (startMotion(scene, s.b).speed + s.b.accel * DT)) > 1e-4) conflict = true
    }
    move(scene, bodies)
    world?.advance(i)
    for (const s of live) {
      const c = centreAt(s, s.angle)
      const atPulley = scene.strings.some(l => (l.a === s.b.id || l.b === s.b.id) &&
        scene.pulleys.some(p => p.id === l.over && Math.hypot(c.x - p.x, c.y - p.y) < PULLEY_R + s.b.w / 2 + (l.movable && l.a === s.b.id ? 0.6 : 0)))
      // the run ends for everything on the same strings
      if ((atPulley && i > 0) || s.x < limit.lo || s.x > limit.hi || s.y < -0.5) {
        const group = tied(scene, s.b.id)
        states.forEach(o => { if (group.has(o.b.id)) o.done = true })
      }
    }
  }
  const samples = Object.fromEntries(states.map(s => [s.b.id, s.out]))
  // impulses still to come keep the run going
  // a chosen run length cannot outlast the blocks: stop where the last sample is
  const ran = Math.max(0, ...states.map(s => s.out.length - 1)) * DT
  const duration = scene.time ? Math.min(scene.time, ran) : Math.min(MAX_T, Math.max(2, last + 0.25, latest + 1))
  return { samples, duration, conflict, impacts, wheelEnergy }
}

export const sampleIndex = (r: unknown[], t: number) => Math.min(r.length - 1, Math.round(t / DT))
export const sampleTime = (i: number) => i * DT

/** the axis a block's main equation is written along */
export function axisOf(scene: Scene, id: string, s: Sample): Vec {
  if (s.surf || s.on) return along(s.angle)
  return isTied(scene, id) ? { x: 0, y: 1 } : { x: 1, y: 0 }
}

export const directionName = (axis: Vec, d: number) => {
  const x = axis.x * d, y = axis.y * d
  if (Math.abs(y) < 1e-6) return x > 0 ? 'right' : 'left'
  if (Math.abs(x) < 1e-6) return y > 0 ? 'up' : 'down'
  return y > 0 ? 'up the slope' : 'down the slope'
}

/**
 * +1 or -1 per block, fixed for a run. Blocks joined by a string or in contact get matching
 * senses, so their accelerations read a_A = a_B.
 */
export function senses(full: Scene, run: Run): Record<string, number> {
  const scene = blockOnly(full)
  const out: Record<string, number> = {}
  const first = (id: string) => run.samples[id][0]
  const evidence = (id: string) => {
    const s = first(id), t = axisOf(scene, id, s)
    const f = s.forces.find(f => f.kind === 'friction')
    for (const v of [dot({ x: s.vx, y: s.vy }, t), dot({ x: s.ax, y: s.ay }, t), f ? -(f.fx * t.x + f.fy * t.y) : 0])
      if (Math.abs(v) > 1e-4) return Math.sign(v)
    return 0
  }
  const ordered = [...scene.blocks].sort((a, b) => Math.abs(evidence(b.id)) - Math.abs(evidence(a.id)))
  for (const root of ordered) {
    if (out[root.id]) continue
    // a wedge is always measured towards the right, like a block on the ground
    out[root.id] = isWedge(root) ? 1 : evidence(root.id) || 1
    const queue = [root.id]
    for (const id of queue) {
      const a = first(id)
      const axis = axisOf(scene, id, a)
      const e = { x: axis.x * out[id], y: axis.y * out[id] }
      const visit = (other: string, sign: (t: Vec) => number) => {
        // a rotating body touching it has no sense of its own
        if (out[other] || !run.samples[other]) return
        out[other] = isWedge(scene.blocks.find(b => b.id === other)!) ? 1 : Math.sign(sign(axisOf(scene, other, first(other)))) || 1
        queue.push(other)
      }
      for (const l of scene.strings) {
        if ((l.a !== id && l.b !== id) || l.b === null) continue
        const [p, q] = [first(l.a), first(l.b)]
        const g = stringGeometry(scene, l, centreAt(p, p.angle), centreAt(q, q.angle))
        const [mine, theirs] = l.a === id ? [g.ua, g.ub] : [g.ub, g.ua]
        visit(l.a === id ? l.b : l.a, t => -dot(e, mine) * dot(t, theirs))
      }
      for (const f of a.forces) if (f.kind === 'contact') visit(f.key, t => dot(e, t))
      if (a.on) visit(a.on, t => dot(e, t))
      for (const b of scene.blocks) if (b.on === id) visit(b.id, t => dot(e, t))
      for (const k of scene.springs) if (k.b && (k.a === id || k.b === id)) visit(k.a === id ? k.b : k.a, t => dot(e, t))
    }
  }
  return out
}

/** velocity and displacement of a block in its positive sense, along whatever it is on */
export function alongPath(scene: Scene, id: string, r: Sample[], d: number) {
  const v = r.map(s => d * dot({ x: s.vx, y: s.vy }, axisOf(scene, id, s)))
  let sum = 0
  const x = v.map((now, i) => (i ? (sum += ((now + v[i - 1]) / 2) * DT) : 0))
  return { v, x }
}

/** kinetic energy, potential energy (gravity from the ground, plus springs) and their sum, per time step */
export function energies(full: Scene, run: Run) {
  const scene = blockOnly(full)
  const n = Math.max(1, ...scene.blocks.map(b => run.samples[b.id].length))
  const K: number[] = [], U: number[] = []
  for (let i = 0; i < n; i++) {
    const at = new Map(scene.blocks.map(b => [b.id, run.samples[b.id][Math.min(i, run.samples[b.id].length - 1)]]))
    const centre = (id: string) => centreAt(at.get(id)!, at.get(id)!.angle)
    let k = run.wheelEnergy[Math.min(i, run.wheelEnergy.length - 1)] ?? 0, u = 0
    for (const b of scene.blocks) {
      const s = at.get(b.id)!
      k += 0.5 * b.mass * (s.vx ** 2 + s.vy ** 2)
      u += b.mass * G * centre(b.id).y
    }
    for (const spring of scene.springs) {
      const a = centre(spring.a), b = spring.b ? centre(spring.b) : spring
      const eq = springEq(spring)
      u += 0.5 * eq.k * (Math.hypot(a.x - b.x, a.y - b.y) - eq.L0) ** 2
    }
    K.push(k)
    U.push(u)
  }
  return { K, U, E: K.map((k, i) => k + U[i]) }
}
