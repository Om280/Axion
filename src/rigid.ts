// Rotating bodies: discs, rings, spheres and rods, solved in the same time step as the blocks: physics.ts
// calls the World below from inside its solver. Every touch is a contact at a point (a body against a
// surface, the ground, a wall, a block or wedge, or another body) with a normal impulse, restitution e on
// impact, and friction capped at μN; rolling, slipping, tipping, landing and collisions all follow from it.
// Strings and springs may end on a body, and a rod may be hinged. Units as in physics.ts; counter-clockwise +.
import {
  BH, DT, G, GROUND, PULLEY_R, centreAt, rimPoints, falls, fixedEnd, isWedge, normal, pointAt, rad, simulate, springEq, stringGeometry, surfaceOf, tangent,
  wallNormal, wedgeHeight,
  type Acting, type Holder, type Rigid, type Run, type Scene, type State, type Surface, type Vec, type World,
} from './physics.ts'

const MAX_T = 10
const REST = 1e-6
/** I = k m R² for the round shapes */
export const SHAPE_K = { disc: 1 / 2, ring: 1, sphere: 2 / 5 } as const
export const inertia = (r: Rigid) => (r.shape === 'rod' ? (r.mass * r.size ** 2) / 12 : SHAPE_K[r.shape] * r.mass * r.size ** 2)
export const isRound = (r: Rigid) => r.shape !== 'rod'

export type RAct = {
  key: string; kind: 'gravity' | 'applied' | 'normal' | 'friction' | 'hinge' | 'torque' | 'tension' | 'spring'
  fx: number; fy: number
  /** where it acts, and its torque about the centre */
  px: number; py: number; tq: number
}
export type Mode = 'rolling' | 'slipping' | 'sliding' | 'static' | 'hinged' | 'air'
export type RSample = {
  x: number; y: number; th: number; vx: number; vy: number; w: number; ax: number; ay: number; alpha: number
  mode: Mode
  /** inclination of what its main contact is with (degrees), 0 otherwise */
  angle: number
  /** the point of its main contact */
  contact: Vec | null
  /** speed of the contact point along the surface, relative to it: 0 when rolling */
  slip: number
  N: number
  f: number
  forces: RAct[]
  /** what the main contact is with: a surface, wall, block or body id, 'ground', or null */
  other: string | null
  /** acceleration along the surface relative to what it is on (differs from a only on a moving block) */
  aRel: number
}
/** an impulse: one given, or (with) an impact with that surface, wall, block or body */
export type RKick = { t: number; id: string; J: Vec; dv: Vec; L: number; dw: number; with?: string }
export type BodyRun = { samples: Record<string, RSample[]>; duration: number; kicks: RKick[] }
export type WorldRun = { run: Run; bodies: BodyRun }

const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y
const cross = (a: Vec, b: Vec) => a.x * b.y - a.y * b.x
const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y })

/** where a body starts: on its surface (round bodies sit with their rim on it) or at (x, y) */
export function startPose(scene: Scene, r: Rigid) {
  const surf = surfaceOf(scene, r.surf)
  if (surf) {
    const n = normal(surf), t = tangent(surf), c = pointAt(surf, r.s), lift = isRound(r) ? r.size : 0
    return { x: c.x + n.x * lift, y: c.y + n.y * lift, th: rad(isRound(r) ? r.phi : surf.angle), surf, vx: r.v0 * t.x, vy: r.v0 * t.y }
  }
  return { x: r.x, y: r.y, th: rad(r.phi), surf: undefined, vx: r.v0, vy: r.vy0 }
}

/** angle (degrees) that forces on this body are measured from: the surface it starts on, else horizontal */
export const refAngle = (scene: Scene, r: Rigid) => startPose(scene, r).surf?.angle ?? 0

/**
 * Where an offset applies: for a round body, along the surface normal (fixed in the surface frame, so
 * 'at the top' stays at the top as it turns); for a rod, along the rod (turning with it).
 */
export const offsetPoint = (r: Rigid, ref: number, c: Vec, th: number, off: number): Vec =>
  isRound(r) ? { x: c.x - off * Math.sin(rad(ref)), y: c.y + off * Math.cos(rad(ref)) } : { x: c.x + off * Math.cos(th), y: c.y + off * Math.sin(th) }

/**
 * Where a string or spring holds body r posed at p: for a rod, d along it; for a round body, where a line
 * from `to` touches the circle of radius |d|, on its left (seen from the body) for d > 0. So d = R is a string
 * wound on the rim, leaving it tangentially, and d = 0 the centre.
 */
export function attachAt(r: Rigid, p: { x: number; y: number; th: number }, d: number, to: Vec): Vec {
  if (!isRound(r)) return { x: p.x + d * Math.cos(p.th), y: p.y + d * Math.sin(p.th) }
  const D = Math.hypot(to.x - p.x, to.y - p.y)
  const a = Math.atan2(to.y - p.y, to.x - p.x) + Math.sign(d) * (D > Math.abs(d) ? Math.acos(Math.abs(d) / D) : Math.PI / 2)
  return { x: p.x + Math.abs(d) * Math.cos(a), y: p.y + Math.abs(d) * Math.sin(a) }
}

/** the hinge point of a rod at its start */
export function pivotOf(scene: Scene, r: Rigid): Vec | null {
  if (r.shape !== 'rod' || r.hinge === null || surfaceOf(scene, r.surf)) return null
  const p = startPose(scene, r)
  return { x: p.x + r.hinge * Math.cos(p.th), y: p.y + r.hinge * Math.sin(p.th) }
}

/** the corners of a block or wedge, counter-clockwise */
export function cornersOf(s: Pick<State, 'b' | 'x' | 'y' | 'angle'>): Vec[] {
  const c = centreAt(s, s.angle), a = rad(s.angle), hw = s.b.w / 2
  const local: [number, number][] = isWedge(s.b)
    ? [[-hw, -BH / 2], [hw, -BH / 2], [Math.sign(s.b.wedge!) * hw, wedgeHeight(s.b) - BH / 2]]
    : [[-hw, -BH / 2], [hw, -BH / 2], [hw, BH / 2], [-hw, BH / 2]]
  return local.map(([u, v]) => ({ x: c.x + u * Math.cos(a) - v * Math.sin(a), y: c.y + u * Math.sin(a) + v * Math.cos(a) }))
}

/** the nearest point of a polygon's outline to p, the outward normal there, and the signed distance (negative inside) */
export function nearestOnPolygon(P: Vec[], p: Vec) {
  let inside = true, best = { gap: -Infinity, n: { x: 0, y: 1 }, q: p }
  let near = { d: Infinity, q: p }
  for (let i = 0; i < P.length; i++) {
    const A = P[i], B = P[(i + 1) % P.length], e = sub(B, A), len = Math.hypot(e.x, e.y)
    const n = { x: e.y / len, y: -e.x / len }, h = dot(sub(p, A), n)
    if (h > 0) inside = false
    if (h > best.gap) best = { gap: h, n, q: { x: p.x - n.x * h, y: p.y - n.y * h } }
    const f = Math.min(1, Math.max(0, dot(sub(p, A), e) / (len * len))), q = { x: A.x + e.x * f, y: A.y + e.y * f }
    const d = Math.hypot(p.x - q.x, p.y - q.y)
    if (d < near.d) near = { d, q }
  }
  if (inside || near.d < 1e-12) return best
  return { gap: near.d, n: { x: (p.x - near.q.x) / near.d, y: (p.y - near.q.y) / near.d }, q: near.q }
}

/** the nearest point of segment AB to p */
function nearestOnSegment(A: Vec, B: Vec, p: Vec): Vec {
  const e = sub(B, A), f = Math.min(1, Math.max(0, dot(sub(p, A), e) / (dot(e, e) || 1)))
  return { x: A.x + e.x * f, y: A.y + e.y * f }
}

type Body = {
  r: Rigid; m: number; I: number; round: boolean
  /** radius, or half the length of a rod */
  R: number
  x: number; y: number; th: number
  /** velocity at the start of the step (after impulses), predicted with the steady forces, and while solving */
  ux: number; uy: number; uw: number
  px: number; py: number; pw: number
  vx: number; vy: number; w: number
  /** steady forces this step; everything acting once solved */
  acts: RAct[]; rec: RAct[]
  pivot: Vec | null; hinge: number
  out: RSample[]; done: boolean
  /** of the main contact this step: slip speed and acceleration along it, relative to what it touches */
  slip: number; aRel: number
}
/** one side of a row: a body (at r from its centre), a block, or nothing that moves */
type End = { o?: Body; h?: Holder; r: Vec }
/** a touch between body a and something else; n points from the other into a */
type Touch = {
  key: string; a: Body; b?: Body; block?: State; other: string
  /** the touching points of a and of the other */
  n: Vec; t: Vec; at: Vec; atb: Vec; gap: number
  target: number; impact: boolean; still: boolean
  ea: End; eb: End; jn: number; jf: number; mu: number
}
type Geo = Pick<Touch, 'a' | 'b' | 'block' | 'other' | 'n' | 'at' | 'atb' | 'gap'>
type Pull = { id: string; ea: End; eb: End; da: Vec; db: Vec; limit: number; j: number; bodyA?: Body; blockA?: string; bodyB?: Body; blockB?: string }

const vel = (e: End): Vec => (e.o ? { x: e.o.vx - e.o.w * e.r.y, y: e.o.vy + e.o.w * e.r.x } : e.h ? { x: e.h.vx, y: e.h.vy } : { x: 0, y: 0 })
const push = (e: End, J: Vec) => {
  if (e.o) { e.o.vx += J.x / e.o.m; e.o.vy += J.y / e.o.m; e.o.w += cross(e.r, J) / e.o.I }
  else if (e.h) { e.h.vx += J.x / e.h.s.b.mass; e.h.vy += J.y / e.h.s.b.mass }
}
const ease = (e: End, d: Vec) => (e.o ? dot(d, d) / e.o.m + cross(e.r, d) ** 2 / e.o.I : e.h ? dot(d, d) / e.h.s.b.mass : 0)
/** velocity of a point of a body, from its velocity at the start of the step */
const startVel = (o: Body, r: Vec): Vec => ({ x: o.ux - o.uw * r.y, y: o.uy + o.uw * r.x })

/** the bodies of a scene as a World that physics.ts steps with its blocks; g lets a test switch gravity off */
function makeWorld(scene: Scene, g: number) {
  const segments = [
    ...[...scene.surfaces, GROUND].map((s: Surface) => ({ id: s.id, A: pointAt(s, 0), B: pointAt(s, s.len), n: normal(s) })),
    ...(scene.walls ?? []).map(w => ({ id: w.id, A: { x: w.x, y: w.y }, B: { x: w.x + w.len * Math.cos(rad(w.angle)), y: w.y + w.len * Math.sin(rad(w.angle)) }, n: wallNormal(w) })),
  ]
  const bodies: Body[] = (scene.bodies ?? []).map(r => {
    const p = startPose(scene, r), round = isRound(r)
    const o: Body = {
      r, m: r.mass, I: inertia(r), round, R: round ? r.size : r.size / 2, x: p.x, y: p.y, th: p.th,
      ux: p.vx, uy: p.vy, uw: r.w0, px: 0, py: 0, pw: 0, vx: 0, vy: 0, w: 0, acts: [], rec: [], pivot: pivotOf(scene, r), hinge: r.hinge ?? 0, out: [], done: false, slip: 0, aRel: 0,
    }
    if (o.pivot) {
      // a hinged rod turns about its pivot
      o.ux = o.uw * o.hinge * Math.sin(o.th)
      o.uy = -o.uw * o.hinge * Math.cos(o.th)
    }
    return o
  })
  const byId = new Map(bodies.map(o => [o.r.id, o]))
  const smooth = scene.smooth
  const kicks: RKick[] = []
  let live: State[] = []
  let touches: Touch[] = []
  let pulls: Pull[] = []
  let blockForces = new Map<string, Acting[]>()
  const broken = new Set<string>()
  let step = 0, last = 0

  const ref = new Map(bodies.map(o => [o, refAngle(scene, o.r)]))
  const ends = (o: Body) => [-1, 1].map(s => ({ x: o.x + s * o.R * Math.cos(o.th), y: o.y + s * o.R * Math.sin(o.th) }))

  /** every place body o touches or is about to: fixed outlines, blocks, and (from `from` on) other bodies */
  function geometry(o: Body, others: Body[]): Geo[] {
    const out: Geo[] = []
    const c = { x: o.x, y: o.y }
    for (const s of segments) {
      if (o.round) {
        const q = nearestOnSegment(s.A, s.B, c), d = Math.hypot(c.x - q.x, c.y - q.y)
        const n = { x: (c.x - q.x) / d, y: (c.y - q.y) / d }
        if (d > 1e-9 && d < o.R + 1) out.push({ a: o, other: s.id, n, at: { x: c.x - n.x * o.R, y: c.y - n.y * o.R }, atb: q, gap: d - o.R })
      } else {
        const e = sub(s.B, s.A), len = Math.hypot(e.x, e.y)
        for (const p of ends(o)) {
          const along = dot(sub(p, s.A), e) / len, gap = dot(sub(p, s.A), s.n)
          if (along >= 0 && along <= len && gap > -0.3 && gap < 1) out.push({ a: o, other: s.id, n: s.n, at: p, atb: p, gap })
        }
      }
    }
    for (const st of live) {
      const P = cornersOf(st)
      for (const p of o.round ? [c] : ends(o)) {
        const hit = nearestOnPolygon(P, p), gap = hit.gap - (o.round ? o.R : 0)
        const on = o.round ? { x: c.x - hit.n.x * o.R, y: c.y - hit.n.y * o.R } : p
        if (gap > -0.5 && gap < 1) out.push({ a: o, block: st, other: st.b.id, n: hit.n, at: on, atb: hit.q, gap })
      }
    }
    for (const b of others) {
      if (!o.round && !b.round) continue // shortcut: rods do not touch rods
      const [a, z] = o.round ? [o, b] : [b, o]
      const q = z.round ? { x: z.x, y: z.y } : nearestOnSegment(...ends(z) as [Vec, Vec], { x: a.x, y: a.y })
      const d = Math.hypot(a.x - q.x, a.y - q.y)
      if (d < 1e-9) continue
      const n = { x: (a.x - q.x) / d, y: (a.y - q.y) / d }, gap = d - a.R - (z.round ? z.R : 0)
      if (gap < 1) out.push({ a, b: z, other: z.r.id, n, at: { x: a.x - n.x * a.R, y: a.y - n.y * a.R }, atb: z.round ? { x: z.x + n.x * z.R, y: z.y + n.y * z.R } : q, gap })
    }
    return out
  }

  /** where a string or spring end is now (half a step ahead when `ahead`), and what it is */
  const endOf = (id: string | null, d: number, toward: Vec | null, fixed: Vec, ahead = false): { o?: Body; st?: State; p: Vec; gone?: boolean } => {
    const o = id === null ? undefined : byId.get(id)
    const h = ahead ? DT / 2 : 0
    if (o) {
      const pose = { x: o.x + o.ux * h, y: o.y + o.uy * h, th: o.th + o.uw * h }
      return { o, p: toward ? attachAt(o.r, pose, d, toward) : pose }
    }
    const st = live.find(s => s.b.id === id)
    if (st) return { st, p: centreAt({ x: st.x + st.vx * h, y: st.y + st.vy * h }, st.angle) }
    // a block that has left the run holds nothing
    return { p: fixed, gone: id !== null }
  }
  const centreOf = (id: string | null, fixed: Vec): Vec => {
    const o = id === null ? undefined : byId.get(id)
    if (o) return { x: o.x, y: o.y }
    const st = live.find(s => s.b.id === id)
    return st ? centreAt(st, st.angle) : fixed
  }
  const mine = (o: { a: string; b: string | null }) => byId.has(o.a) || (o.b !== null && byId.has(o.b))
  const springs = scene.springs.filter(mine), strings = scene.strings.filter(mine)
  /** where each string's ends are, and its geometry */
  const lay = (l: (typeof strings)[number]) => {
    const over = scene.pulleys.find(p => p.id === l.over)
    const fixed = fixedEnd(l)
    const B = endOf(l.b, 0, null, fixed)
    // a string over a pulley heads for where it meets the wheel
    const A = endOf(l.a, l.d ?? 0, over ? rimPoints(over, centreOf(l.a, fixed), B.p)[0] : B.p, fixed)
    return { A, B, g: stringGeometry(scene, l, A.p, B.p) }
  }
  /** string length each string may have: grows as a wound string unwinds */
  const allowed = new Map(strings.map(l => [l.id, 0]))
  let started = false

  const world: World = {
    stop: false,
    alive: () => bodies.some(o => !o.done),
    prepare(i, states) {
      step = i
      live = states
      broken.clear()
      if (!started) {
        started = true
        for (const l of strings) allowed.set(l.id, lay(l).g.length)
      }
      const going = bodies.filter(o => !o.done)
      // impulses: instantaneous, so nothing else acts during them
      for (const o of going) {
        for (const f of o.r.forces) {
          if (f.at === null || Math.round(f.at / DT) !== i) continue
          const before = { x: o.ux, y: o.uy, w: o.uw }
          let L = 0, J: Vec = { x: 0, y: 0 }
          if (f.kind === 'torque') L = f.mag
          else {
            const p = offsetPoint(o.r, ref.get(o)!, o, o.th, f.d), a = rad(f.angle + ref.get(o)!)
            J = { x: f.mag * Math.cos(a), y: f.mag * Math.sin(a) }
            L = cross(sub(p, o.pivot ?? o), J)
            if (!o.pivot) { o.ux += J.x / o.m; o.uy += J.y / o.m }
          }
          if (o.pivot) {
            o.uw += L / (o.I + o.m * o.hinge ** 2)
            o.ux = o.uw * o.hinge * Math.sin(o.th)
            o.uy = -o.uw * o.hinge * Math.cos(o.th)
          } else o.uw += L / o.I
          kicks.push({ t: i * DT, id: o.r.id, J, dv: { x: o.ux - before.x, y: o.uy - before.y }, L, dw: o.uw - before.w })
        }
      }
      // steady forces: gravity, applied forces and couples, springs
      for (const o of going) {
        const c = { x: o.x, y: o.y }
        o.acts = [{ key: 'g', kind: 'gravity', fx: 0, fy: -o.m * g, px: o.x, py: o.y, tq: 0 }]
        for (const f of o.r.forces) {
          if (f.at !== null) continue
          if (f.kind === 'torque') { o.acts.push({ key: f.id, kind: 'torque', fx: 0, fy: 0, px: o.x, py: o.y, tq: f.mag }); continue }
          const p = offsetPoint(o.r, ref.get(o)!, c, o.th, f.d), a = rad(f.angle + ref.get(o)!)
          const fx = f.mag * Math.cos(a), fy = f.mag * Math.sin(a)
          o.acts.push({ key: f.id, kind: 'applied', fx, fy, px: p.x, py: p.y, tq: cross(sub(p, c), { x: fx, y: fy }) })
        }
      }
      blockForces = new Map()
      for (const k of springs) {
        // read half a step ahead, as for blocks, which keeps oscillations from growing
        const B = endOf(k.b, 0, null, k, true)
        const A = endOf(k.a, k.d ?? 0, B.p, k, true)
        if (A.gone || B.gone) continue
        const len = Math.hypot(B.p.x - A.p.x, B.p.y - A.p.y), eq = springEq(k)
        const pull = len > 1e-9 ? (eq.k * (len - eq.L0)) / len : 0
        const F = { x: pull * (B.p.x - A.p.x), y: pull * (B.p.y - A.p.y) }
        for (const [e, s] of [[A, 1], [B, -1]] as const) {
          if (e.o) e.o.acts.push({ key: k.id, kind: 'spring', fx: s * F.x, fy: s * F.y, px: e.p.x, py: e.p.y, tq: s * cross(sub(e.p, e.o), F) })
          else if (e.st) blockForces.set(e.st.b.id, [...(blockForces.get(e.st.b.id) ?? []), { key: k.id, kind: 'spring', fx: s * F.x, fy: s * F.y }])
        }
      }
      for (const o of going) {
        const F = o.acts.reduce((s, f) => ({ x: s.x + f.fx, y: s.y + f.fy, t: s.t + f.tq }), { x: 0, y: 0, t: 0 })
        o.px = o.ux + (F.x / o.m) * DT
        o.py = o.uy + (F.y / o.m) * DT
        o.pw = o.uw + (F.t / o.I) * DT
      }

      // contacts that are closed, or will close during this step
      touches = []
      const seen = new Map<string, number>()
      going.forEach((o, k) => {
        for (const geo of geometry(o, going.slice(k + 1))) {
          const ra = sub(geo.at, geo.a), rb = geo.b ? sub(geo.atb, geo.b) : { x: 0, y: 0 }
          const vb = geo.b ? startVel(geo.b, rb) : geo.block ? { x: geo.block.vx, y: geo.block.vy } : { x: 0, y: 0 }
          const rel = sub(startVel(geo.a, ra), vb)
          const approach = -dot(rel, geo.n)
          // a near one is kept too: its row only pushes if the step would close the gap
          if (geo.gap - approach * DT > 0.01) continue
          // an impact is one that closes within this step
          const impact = approach > 0.2 && geo.gap - approach * DT <= 1e-6
          const t = { x: geo.n.y, y: -geo.n.x }
          const base = `${geo.a.r.id}|${geo.other}`, count = (seen.get(base) ?? 0) + 1
          seen.set(base, count)
          touches.push({
            ...geo, key: `${base}|${count}`, t, target: impact ? scene.e * approach : geo.gap > 0 ? -geo.gap / DT : 0, impact,
            still: Math.abs(dot(rel, t)) < REST, ea: { o: geo.a, r: ra }, eb: { o: geo.b, r: rb }, jn: 0, jf: 0, mu: 0,
          })
        }
      })

      // strings: the length cannot grow past what is allowed; a stretched one is pulled back a third each step
      pulls = strings.flatMap(l => {
        const { A, B, g: geo } = lay(l)
        if (A.gone || B.gone) return []
        const slack = allowed.get(l.id)! - geo.length
        const n = falls(l)
        return [{
          id: l.id, ea: { o: A.o, r: A.o ? sub(A.p, A.o) : { x: 0, y: 0 } }, eb: { o: B.o, r: { x: 0, y: 0 } },
          da: { x: -n * geo.ua.x, y: -n * geo.ua.y }, db: { x: -geo.ub.x, y: -geo.ub.y },
          limit: (slack > 0 ? slack : slack * 0.3) / DT, j: 0, bodyA: A.o, blockA: A.st?.b.id, bodyB: B.o, blockB: B.st?.b.id,
        }]
      })
      // the run ends when something on a string with a body reaches its pulley
      for (const l of strings) {
        const p = scene.pulleys.find(p => p.id === l.over)
        if (p && i > 0 && [l.a, l.b].some(id => id !== null && Math.hypot(centreOf(id, p).x - p.x, centreOf(id, p).y - p.y) < PULLEY_R + 0.3 + (byId.get(id)?.R ?? 0.4))) world.stop = true
      }
    },
    forces: id => blockForces.get(id) ?? [],
    begin(holders) {
      const holder = (st?: State, id?: string) => holders.find(h => h.s === st || (id !== undefined && h.s.b.id === id))
      for (const o of bodies) { o.vx = o.px; o.vy = o.py; o.w = o.pw; o.rec = [] }
      for (const c of touches) {
        c.jn = 0; c.jf = 0
        if (c.block) c.eb = { h: holder(c.block), r: c.eb.r }
        c.mu = smooth ? 0 : c.still && !broken.has(c.key) ? avg(c, 'mus') : avg(c, 'muk')
      }
      for (const p of pulls) {
        p.j = 0
        if (p.blockA) p.ea = { h: holder(undefined, p.blockA), r: p.ea.r }
        if (p.blockB) p.eb = { h: holder(undefined, p.blockB), r: p.eb.r }
      }
      hinges = bodies.filter(o => o.pivot && !o.done).map(o => ({ o, jx: 0, jy: 0 }))
    },
    iterate() {
      let most = 0
      for (const hg of hinges) {
        // the pivot point of the rod stays still: both directions at once, exactly
        const o = hg.o, r = sub(o.pivot!, o), e: End = { o, r }
        const v = vel(e)
        const kxx = 1 / o.m + (r.y * r.y) / o.I, kyy = 1 / o.m + (r.x * r.x) / o.I, kxy = (-r.x * r.y) / o.I
        const det = kxx * kyy - kxy * kxy
        const jx = (-v.x * kyy + v.y * kxy) / det, jy = (-v.y * kxx + v.x * kxy) / det
        push(e, { x: jx, y: jy })
        hg.jx += jx; hg.jy += jy
        most = Math.max(most, Math.abs(jx), Math.abs(jy))
      }
      for (const c of touches) {
        const rel = sub(vel(c.ea), vel(c.eb))
        const kn = ease(c.ea, c.n) + ease(c.eb, c.n)
        const jn = Math.max(0, c.jn + (c.target - dot(rel, c.n)) / kn)
        const dn = jn - c.jn
        push(c.ea, { x: c.n.x * dn, y: c.n.y * dn }); push(c.eb, { x: -c.n.x * dn, y: -c.n.y * dn })
        c.jn = jn
        const kf = ease(c.ea, c.t) + ease(c.eb, c.t)
        const jf = Math.max(-c.mu * jn, Math.min(c.mu * jn, c.jf - dot(sub(vel(c.ea), vel(c.eb)), c.t) / kf))
        const df = jf - c.jf
        push(c.ea, { x: c.t.x * df, y: c.t.y * df }); push(c.eb, { x: -c.t.x * df, y: -c.t.y * df })
        c.jf = jf
        most = Math.max(most, Math.abs(dn), Math.abs(df))
      }
      for (const p of pulls) {
        const now = dot(p.da, vel(p.ea)) + dot(p.db, vel(p.eb))
        const K = ease(p.ea, p.da) + ease(p.eb, p.db)
        if (K === 0) continue
        const j = Math.max(0, p.j + (-p.limit - now) / K), dj = j - p.j
        push(p.ea, { x: p.da.x * dj, y: p.da.y * dj }); push(p.eb, { x: p.db.x * dj, y: p.db.y * dj })
        p.j = j
        most = Math.max(most, Math.abs(dj))
      }
      return most
    },
    broke() {
      let any = false
      for (const c of touches) {
        if (!c.still || broken.has(c.key) || smooth || avg(c, 'mus') <= avg(c, 'muk')) continue
        if (Math.abs(c.jf) >= c.mu * c.jn - 1e-12 && Math.abs(dot(sub(vel(c.ea), vel(c.eb)), c.t)) > 1e-7) { broken.add(c.key); any = true }
      }
      return any
    },
    finish(add) {
      const named = new Map<Body, number>()
      const record = (o: Body, f: RAct) => o.rec.push(f)
      // the main contact of each body is the one pressing hardest
      const main = new Map<Body, Touch>()
      for (const c of touches) for (const o of [c.a, c.b]) if (o && c.jn > (main.get(o)?.jn ?? 1e-12)) main.set(o, c)
      for (const c of touches) {
        const J = { x: c.n.x * c.jn + c.t.x * c.jf, y: c.n.y * c.jn + c.t.y * c.jf }
        if (c.eb.h && (c.jn > 0 || c.jf !== 0)) add(c.eb.h, c.a.r.id, 'contact', { x: -J.x, y: -J.y }, 1)
        for (const [o, s, otherId] of [[c.a, 1, c.other], [c.b, -1, c.a.r.id]] as const) {
          if (!o || (c.jn <= 1e-12 && Math.abs(c.jf) <= 1e-12)) continue
          const first = main.get(o) === c
          const k = (named.get(o) ?? 0) + (first ? 0 : 1)
          if (!first) named.set(o, k)
          const tag = first ? '' : `@${otherId}${k > 1 ? `#${k}` : ''}`
          const p = o === c.a ? c.at : c.atb, r = sub(p, o)
          const Fn = { x: (s * c.n.x * c.jn) / DT, y: (s * c.n.y * c.jn) / DT }, Ff = { x: (s * c.t.x * c.jf) / DT, y: (s * c.t.y * c.jf) / DT }
          if (c.jn > 1e-12) record(o, { key: `N${tag}`, kind: 'normal', fx: Fn.x, fy: Fn.y, px: p.x, py: p.y, tq: cross(r, Fn) })
          if (Math.abs(c.jf) > 1e-12) record(o, { key: `f${tag}`, kind: 'friction', fx: Ff.x, fy: Ff.y, px: p.x, py: p.y, tq: cross(r, Ff) })
          if (c.impact && c.jn > 0) {
            const Jo = { x: s * J.x, y: s * J.y }, L = cross(r, Jo)
            kicks.push({ t: step * DT, id: o.r.id, J: Jo, dv: { x: Jo.x / o.m, y: Jo.y / o.m }, L, dw: L / o.I, with: otherId })
          }
        }
      }
      for (const p of pulls) {
        if (p.j <= 0) continue
        if (p.ea.h) add(p.ea.h, p.id, 'tension', p.da, p.j)
        if (p.eb.h) add(p.eb.h, p.id, 'tension', p.db, p.j)
        for (const [e, d] of [[p.ea, p.da], [p.eb, p.db]] as const) {
          if (!e.o) continue
          const F = { x: (d.x * p.j) / DT, y: (d.y * p.j) / DT }, at = { x: e.o.x + e.r.x, y: e.o.y + e.r.y }
          record(e.o, { key: p.id, kind: 'tension', fx: F.x, fy: F.y, px: at.x, py: at.y, tq: cross(e.r, F) })
        }
      }
      for (const p of pulls) {
        // a string wound on a rim unwinds as the rim turns: its point moves along the string faster than the centre
        // (a point along a rod turns with the rod already, so only a round body's tangent point needs this)
        if (p.ea.o?.round) allowed.set(p.id, allowed.get(p.id)! + dot(p.da, { x: -p.ea.o.w * p.ea.r.y, y: p.ea.o.w * p.ea.r.x }) * DT)
      }
      for (const hg of hinges) {
        const o = hg.o, F = { x: hg.jx / DT, y: hg.jy / DT }
        record(o, { key: 'R', kind: 'hinge', fx: F.x, fy: F.y, px: o.pivot!.x, py: o.pivot!.y, tq: cross(sub(o.pivot!, o), F) })
      }
      mains = main
      // how the main contact point moves relative to what it touches, measured before anything moves
      for (const o of bodies) {
        const c = main.get(o)
        o.slip = 0; o.aRel = 0
        if (!c) continue
        const s = c.b === o ? -1 : 1, t = { x: s * c.t.x, y: s * c.t.y }
        const self: End = c.b === o ? c.eb : c.ea, there: End = c.b === o ? c.ea : c.eb
        o.slip = dot(sub(vel(self), vel(there)), t)
        const thatA = there.h ? { x: (there.h.vx - there.h.s.vx) / DT, y: (there.h.vy - there.h.s.vy) / DT }
          : there.o ? { x: (there.o.vx - there.o.ux) / DT, y: (there.o.vy - there.o.uy) / DT } : { x: 0, y: 0 }
        o.aRel = dot({ x: (o.vx - o.ux) / DT - thatA.x, y: (o.vy - o.uy) / DT - thatA.y }, t)
      }
    },
    advance(i) {
      for (const o of bodies) {
        if (o.done) continue
        const c = mains.get(o)
        const s = c && c.b === o ? -1 : 1
        const n = c ? { x: s * c.n.x, y: s * c.n.y } : { x: 0, y: 1 }, t = { x: n.y, y: -n.x }
        const { slip, aRel } = o
        const mode: Mode = o.pivot ? 'hinged' : !c ? 'air' : o.round ? (Math.abs(slip) < 1e-4 ? 'rolling' : 'slipping') : Math.abs(slip) < 1e-4 ? 'static' : 'sliding'
        const jn = c ? c.jn : 0
        const ax = (o.vx - o.ux) / DT, ay = (o.vy - o.uy) / DT, alpha = (o.w - o.uw) / DT
        o.out.push({
          x: o.x, y: o.y, th: o.th, vx: o.ux, vy: o.uy, w: o.uw, ax, ay, alpha, mode,
          angle: c ? (Math.atan2(t.y, t.x) * 180) / Math.PI : 0, contact: c ? (c.b === o ? c.atb : c.at) : null, slip, N: jn / DT,
          // seen from the other side both the tangent and the friction on it turn round, so f keeps its sign
          f: c ? c.jf / DT : 0,
          forces: [...o.acts, ...o.rec], other: c ? (c.b === o ? c.a.r.id : c.other) : null, aRel,
        })
        if (Math.hypot(o.ux, o.uy) > 1e-3 || Math.abs(o.uw) > 1e-3 || Math.hypot(ax, ay) > 1e-3 || Math.abs(alpha) > 1e-3) last = i * DT
        // trapezoidal: exact for steady acceleration
        o.x += ((o.ux + o.vx) / 2) * DT
        o.y += ((o.uy + o.vy) / 2) * DT
        o.th += ((o.uw + o.w) / 2) * DT
        if (o.pivot) {
          o.x = o.pivot.x - o.hinge * Math.cos(o.th)
          o.y = o.pivot.y - o.hinge * Math.sin(o.th)
        }
        o.ux = o.vx; o.uy = o.vy; o.uw = o.w
        if (o.y < -5 || Math.abs(o.x) > 250) o.done = true
      }
      // whatever overlaps after the step is pushed apart along the contact normal
      const going = bodies.filter(o => !o.done)
      going.forEach((o, k) => {
        for (const geo of geometry(o, going.slice(k + 1))) {
          if (geo.gap >= 0) continue
          const share = geo.b ? (geo.b.pivot ? 1 : geo.a.pivot ? 0 : geo.b.m / (geo.a.m + geo.b.m)) : 1
          if (!geo.a.pivot) { geo.a.x -= geo.n.x * geo.gap * share; geo.a.y -= geo.n.y * geo.gap * share }
          if (geo.b && !geo.b.pivot) { geo.b.x += geo.n.x * geo.gap * (1 - share); geo.b.y += geo.n.y * geo.gap * (1 - share) }
        }
      })
    },
  }
  let hinges: { o: Body; jx: number; jy: number }[] = []
  let mains = new Map<Body, Touch>()
  /** friction between two things: the body's own coefficient, or the mean of two bodies' */
  function avg(c: Touch, k: 'mus' | 'muk') {
    return c.b ? (c.a.r[k] + c.b.r[k]) / 2 : c.a.r[k]
  }

  const result = (): BodyRun => {
    const samples = Object.fromEntries(bodies.map(o => [o.r.id, o.out]))
    const latest = Math.max(0, ...bodies.flatMap(o => o.r.forces.map(f => f.at ?? 0)))
    const ran = Math.max(0, ...bodies.map(o => o.out.length - 1)) * DT
    const duration = scene.time ? Math.min(scene.time, ran) : Math.min(MAX_T, ran, Math.max(2, last + 0.25, latest + 1))
    return { samples, duration, kicks }
  }
  return { world, result }
}

const cache = new WeakMap<Scene, WorldRun>()

/** blocks and rotating bodies stepped together; options.g lets a test switch gravity off for the bodies */
export function simulateWorld(scene: Scene, options: { g?: number } = {}): WorldRun {
  const kept = options.g === undefined ? cache.get(scene) : undefined
  if (kept) return kept
  let out: WorldRun
  if (!scene.bodies?.length) out = { run: simulate(scene), bodies: { samples: {}, duration: 0, kicks: [] } }
  else {
    const { world, result } = makeWorld(scene, options.g ?? G)
    out = { run: simulate(scene, world), bodies: result() }
  }
  if (options.g === undefined) cache.set(scene, out)
  return out
}

export const simulateBodies = (scene: Scene, options: { g?: number } = {}): BodyRun => simulateWorld(scene, options).bodies

/** translational and rotational kinetic energy, and gravitational potential energy, per step */
export function bodyEnergy(r: Rigid, samples: RSample[]) {
  const I = inertia(r)
  return {
    Kt: samples.map(s => 0.5 * r.mass * (s.vx ** 2 + s.vy ** 2)),
    Kr: samples.map(s => 0.5 * I * s.w ** 2),
    U: samples.map(s => r.mass * G * s.y),
  }
}
