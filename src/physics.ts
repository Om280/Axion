// 2D block mechanics. Units: m, kg, s, N; y points up; angles in degrees.
// All blocks are solved together by projected Gauss-Seidel on impulses, so friction,
// strings and contacts need no per-setup formulas.
export const G = 9.8
export const BW = 0.8, BH = 0.6, PULLEY_R = 0.45
const DT = 1 / 240
const MAX_T = 10
const REST = 1e-6
const ITERATIONS = 80

export type Surface = { id: string; x: number; y: number; len: number; angle: number }
/** angle is measured from the surface the block starts on (horizontal if it starts in the air) */
export type Force = { id: string; mag: number; angle: number }
export type Block = {
  id: string; mass: number; mus: number; muk: number
  /** initial velocity along the surface, or horizontal in the air */
  v0: number
  /** initial vertical velocity, used only in the air */
  vy0: number
  /** a given acceleration along the surface, vertical if hanging, else horizontal; null when the forces decide it */
  accel: number | null
  surf: string | null; s: number; x: number; y: number; forces: Force[]
}
export type Pulley = { id: string; x: number; y: number }
export type Link = { id: string; a: string; b: string; over: string | null }
export type Scene = {
  v: 1
  /** true switches all friction off without losing the blocks' coefficients */
  smooth: boolean
  /** coefficient of restitution between blocks */
  e: number
  surfaces: Surface[]; blocks: Block[]; pulleys: Pulley[]; strings: Link[]
}

export type Kind = 'gravity' | 'applied' | 'normal' | 'friction' | 'tension' | 'contact' | 'drive'
/** key is unique per block: g, N, f, drive, an applied force id, a string id or the other block's id */
export type Acting = { key: string; kind: Kind; fx: number; fy: number }
export type Sample = {
  x: number; y: number; vx: number; vy: number; ax: number; ay: number
  surf: string | null; sticking: boolean; forces: Acting[]
}
export type Run = { samples: Record<string, Sample[]>; duration: number; conflict: boolean }
export type Vec = { x: number; y: number }

export const GROUND: Surface = { id: 'ground', x: -30, y: 0, len: 80, angle: 0 }

export const rad = (d: number) => (d * Math.PI) / 180
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y
export const tangent = (s: Surface): Vec => ({ x: Math.cos(rad(s.angle)), y: Math.sin(rad(s.angle)) })
export const normal = (s: Surface): Vec => ({ x: -Math.sin(rad(s.angle)), y: Math.cos(rad(s.angle)) })
export const pointAt = (s: Surface, d: number): Vec => ({ x: s.x + d * tangent(s).x, y: s.y + d * tangent(s).y })
export const surfaceOf = (scene: Scene, id: string | null) =>
  id === GROUND.id ? GROUND : scene.surfaces.find(s => s.id === id)
export const worldForces = (scene: Scene, b: Block) => {
  const ref = surfaceOf(scene, b.surf)?.angle ?? 0
  return b.forces.map(f => ({ ...f, angle: f.angle + ref }))
}
export const baseOf = (scene: Scene, b: Block): Vec => {
  const surf = surfaceOf(scene, b.surf)
  return surf ? pointAt(surf, b.s) : { x: b.x, y: b.y }
}
export const centreAt = (scene: Scene, base: Vec, surfId: string | null): Vec => {
  const surf = surfaceOf(scene, surfId)
  const n = surf ? normal(surf) : { x: 0, y: 1 }
  return { x: base.x + (n.x * BH) / 2, y: base.y + (n.y * BH) / 2 }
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
  const length = p ? Math.hypot(a.x - pa.x, a.y - pa.y) + Math.hypot(b.x - pb.x, b.y - pb.y) : Math.hypot(a.x - b.x, a.y - b.y)
  return { pa, pb, length, ua: unit(pa, a), ub: unit(pb, b) }
}

const isTied = (scene: Scene, id: string) => scene.strings.some(l => l.a === id || l.b === id)

/** the axis a block's given motion is measured on, and its initial velocity */
export function startMotion(scene: Scene, b: Block) {
  const surf = surfaceOf(scene, b.surf)
  if (surf) return { axis: tangent(surf), speed: b.v0, vx: b.v0 * tangent(surf).x, vy: b.v0 * tangent(surf).y }
  if (isTied(scene, b.id)) return { axis: { x: 0, y: 1 }, speed: b.vy0, vx: 0, vy: b.vy0 }
  return { axis: { x: 1, y: 0 }, speed: b.v0, vx: b.v0, vy: b.vy0 }
}

type State = { b: Block; x: number; y: number; vx: number; vy: number; surf: string | null; done: boolean; out: Sample[] }

/** one time step for every live block: returns the new velocities and records the forces */
function solve(scene: Scene, live: State[], lengths: number[], time: number) {
  const slipping = new Set<State>()
  for (;;) {
    const bodies = live.map(s => {
      const surf = surfaceOf(scene, s.surf)
      const applied = worldForces(scene, s.b).map(f => ({
        key: f.id, kind: 'applied' as Kind, fx: f.mag * Math.cos(rad(f.angle)), fy: f.mag * Math.sin(rad(f.angle)),
      }))
      const forces: Acting[] = [{ key: 'g', kind: 'gravity', fx: 0, fy: -s.b.mass * G }, ...applied]
      const vx = s.vx + (DT * forces.reduce((t, f) => t + f.fx, 0)) / s.b.mass
      const vy = s.vy + (DT * forces.reduce((t, f) => t + f.fy, 0)) / s.b.mass
      // vertical for a hanging block, so a given acceleration acts along its string
      const t = surf ? tangent(surf) : isTied(scene, s.b.id) ? { x: 0, y: 1 } : { x: 1, y: 0 }
      const n = surf ? normal(surf) : { x: 0, y: 1 }
      const vt = s.vx * t.x + s.vy * t.y
      const atRest = Math.abs(vt) < REST
      const mu = scene.smooth ? 0 : atRest && !slipping.has(s) ? s.b.mus : s.b.muk
      return { s, surf, t, n, vt, atRest, mu, forces, vx, vy, jn: 0, jf: 0, jd: 0, centre: centreAt(scene, s, s.surf) }
    })
    type Body = (typeof bodies)[number]
    const push = (o: Body, d: Vec, j: number) => {
      o.vx += (j * d.x) / o.s.b.mass
      o.vy += (j * d.y) / o.s.b.mass
    }

    const strings = scene.strings.flatMap((l, i) => {
      const a = bodies.find(o => o.s.b.id === l.a), b = bodies.find(o => o.s.b.id === l.b)
      if (!a || !b) return []
      const g = stringGeometry(scene, l, a.centre, b.centre)
      const slack = lengths[i] - g.length
      // largest rate the string may lengthen at; negative pulls a stretched string back
      return [{ id: l.id, a, b, ua: g.ua, ub: g.ub, limit: (slack > 0 ? slack : slack * 0.1) / DT, j: 0 }]
    })

    const contacts = bodies.flatMap((a, i) => bodies.slice(i + 1).flatMap(other => {
      if (!a.surf || a.s.surf !== other.s.surf) return []
      const along = (o: Body) => dot({ x: o.s.x - a.surf!.x, y: o.s.y - a.surf!.y }, a.t)
      const [low, high] = along(a) <= along(other) ? [a, other] : [other, a]
      const gap = along(high) - along(low) - BW
      const closing = low.s.vx * a.t.x + low.s.vy * a.t.y - (high.s.vx * a.t.x + high.s.vy * a.t.y)
      if (gap - closing * DT > 1e-6) return []
      const target = closing > 0.2 ? scene.e * closing : Math.max(0, -gap) * 0.1 / DT
      return [{ low, high, t: a.t, target, j: 0 }]
    }))

    const impulses = () => [...bodies.flatMap(o => [o.jn, o.jf, o.jd]), ...strings.map(c => c.j), ...contacts.map(c => c.j)]
    for (let it = 0; it < ITERATIONS; it++) {
      const before = impulses()
      for (const o of bodies) {
        if (o.surf) {
          const jn = Math.max(0, o.jn - (o.vx * o.n.x + o.vy * o.n.y) * o.s.b.mass)
          push(o, o.n, jn - o.jn)
          o.jn = jn
          let jf = 0
          if (o.s.b.accel === null) {
            const want = o.jf - (o.vx * o.t.x + o.vy * o.t.y) * o.s.b.mass
            jf = Math.max(-o.mu * o.jn, Math.min(o.mu * o.jn, want))
          } else {
            // the motion is given, so friction is kinetic and opposes it
            const moving = o.vt || startMotion(scene, o.s.b).speed + o.s.b.accel * (time + DT)
            jf = -Math.sign(moving) * (scene.smooth ? 0 : o.s.b.muk) * o.jn
          }
          push(o, o.t, jf - o.jf)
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
        const rate = dot(c.ua, { x: c.a.vx, y: c.a.vy }) + dot(c.ub, { x: c.b.vx, y: c.b.vy })
        const j = Math.max(0, c.j + (rate - c.limit) / (1 / c.a.s.b.mass + 1 / c.b.s.b.mass))
        push(c.a, c.ua, c.j - j)
        push(c.b, c.ub, c.j - j)
        c.j = j
      }
      for (const c of contacts) {
        const rel = (c.high.vx - c.low.vx) * c.t.x + (c.high.vy - c.low.vy) * c.t.y
        const j = Math.max(0, c.j + (c.target - rel) / (1 / c.low.s.b.mass + 1 / c.high.s.b.mass))
        push(c.high, c.t, j - c.j)
        push(c.low, c.t, c.j - j)
        c.j = j
      }
      // stop once no impulse is still changing
      if (impulses().every((j, i) => Math.abs(j - before[i]) < 1e-10)) break
    }

    // a block that broke free of static friction slides with kinetic friction: solve again
    const broke = bodies.filter(o =>
      o.atRest && !slipping.has(o.s) && o.s.b.accel === null && o.mu > o.s.b.muk && Math.abs(o.vx * o.t.x + o.vy * o.t.y) > 1e-7)
    if (broke.length) {
      broke.forEach(o => slipping.add(o.s))
      continue
    }

    const add = (o: Body, key: string, kind: Kind, d: Vec, j: number) => {
      if (Math.abs(j) > 1e-9) o.forces.push({ key, kind, fx: (j * d.x) / DT, fy: (j * d.y) / DT })
    }
    for (const o of bodies) {
      add(o, 'N', 'normal', o.n, o.jn)
      add(o, 'f', 'friction', o.t, o.jf)
      add(o, 'drive', 'drive', o.t, o.jd)
    }
    for (const c of strings) {
      add(c.a, c.id, 'tension', c.ua, -c.j)
      add(c.b, c.id, 'tension', c.ub, -c.j)
    }
    for (const c of contacts) {
      add(c.high, c.low.s.b.id, 'contact', c.t, c.j)
      add(c.low, c.high.s.b.id, 'contact', c.t, -c.j)
    }
    return bodies
  }
}

/** another surface (or the ground) that carries on from the end point p */
function junction(scene: Scene, from: Surface, p: Vec, vx: number) {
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
    return
  }
  o.surf = null
  for (const c of [...scene.surfaces, GROUND]) {
    const t = tangent(c), n = normal(c)
    const height = (x: number, y: number) => dot({ x: x - c.x, y: y - c.y }, n)
    const along = dot({ x: o.x - c.x, y: o.y - c.y }, t)
    if (height(px, py) >= -1e-9 && height(o.x, o.y) < -1e-9 && along >= 0 && along <= c.len) {
      const speed = dot({ x: o.vx, y: o.vy }, t)
      o.surf = c.id
      ;({ x: o.x, y: o.y } = pointAt(c, along))
      o.vx = speed * t.x
      o.vy = speed * t.y
      return
    }
  }
}

/** ids tied to the block by strings, itself included */
function tied(scene: Scene, id: string) {
  const out = new Set([id])
  for (const i of out) for (const l of scene.strings) if (l.a === i || l.b === i) out.add(l.a === i ? l.b : l.a)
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
      if (l.a !== a.b.id && l.b !== a.b.id) continue
      const b = states.find(s => s.b.id === (l.a === a.b.id ? l.b : l.a))!
      const g = stringGeometry(scene, l, centreAt(scene, a, a.surf), centreAt(scene, b, b.surf))
      const [mine, theirs] = l.a === a.b.id ? [g.ua, g.ub] : [g.ub, g.ua]
      const { axis } = startMotion(scene, b.b)
      const along = dot(axis, theirs)
      if (Math.abs(along) < 0.1) continue
      const speed = -dot({ x: a.vx, y: a.vy }, mine) / along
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

export function simulate(scene: Scene): Run {
  const states: State[] = scene.blocks.map(b => {
    const { vx, vy } = startMotion(scene, b)
    return { b, ...baseOf(scene, b), vx, vy, surf: surfaceOf(scene, b.surf)?.id ?? null, done: false, out: [] }
  })
  let conflict = shareVelocities(scene, states)
  const lengths = scene.strings.map(l => {
    const [a, b] = [l.a, l.b].map(id => states.find(s => s.b.id === id)!)
    return stringGeometry(scene, l, centreAt(scene, a, a.surf), centreAt(scene, b, b.surf)).length
  })
  let last = 0
  for (let i = 0; i <= MAX_T / DT; i++) {
    const live = states.filter(s => !s.done)
    if (!live.length) break
    const bodies = solve(scene, live, lengths, i * DT)
    for (const o of bodies) {
      const s = o.s
      const sum = (k: 'fx' | 'fy') => o.forces.reduce((t, f) => t + f[k], 0) / s.b.mass
      s.out.push({
        x: s.x, y: s.y, vx: s.vx, vy: s.vy, ax: sum('fx'), ay: sum('fy'),
        surf: s.surf, sticking: o.atRest && Math.abs(o.vx * o.t.x + o.vy * o.t.y) < REST, forces: o.forces,
      })
      if (Math.hypot(s.vx, s.vy) > 1e-3 || Math.hypot(sum('fx'), sum('fy')) > 1e-3) last = i * DT
      // two given motions that the strings or contacts cannot both satisfy
      if (i === 0 && s.b.accel !== null && Math.abs(o.vx * o.t.x + o.vy * o.t.y - (startMotion(scene, s.b).speed + s.b.accel * DT)) > 0.01) conflict = true
    }
    for (const o of bodies) advance(scene, o.s, o.vx, o.vy, o.jn === 0 && o.vx * o.n.x + o.vy * o.n.y > 1e-6)
    for (const s of live) {
      const c = centreAt(scene, s, s.surf)
      const atPulley = scene.strings.some(l => (l.a === s.b.id || l.b === s.b.id) &&
        scene.pulleys.some(p => p.id === l.over && Math.hypot(c.x - p.x, c.y - p.y) < PULLEY_R + BW / 2))
      // the run ends for everything on the same strings
      if ((atPulley && i > 0) || s.x < -4 || s.x > 16 || s.y < -0.5) {
        const group = tied(scene, s.b.id)
        states.forEach(o => { if (group.has(o.b.id)) o.done = true })
      }
    }
  }
  const samples = Object.fromEntries(states.map(s => [s.b.id, s.out]))
  return { samples, duration: Math.min(MAX_T, Math.max(2, last + 0.25)), conflict }
}

export const sampleIndex = (r: unknown[], t: number) => Math.min(r.length - 1, Math.round(t / DT))
export const sampleTime = (i: number) => i * DT

/** the axis a block's main equation is written along */
export function axisOf(scene: Scene, id: string, s: Sample): Vec {
  const surf = surfaceOf(scene, s.surf)
  if (surf) return tangent(surf)
  return scene.strings.some(l => l.a === id || l.b === id) ? { x: 0, y: 1 } : { x: 1, y: 0 }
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
export function senses(scene: Scene, run: Run): Record<string, number> {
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
    out[root.id] = evidence(root.id) || 1
    const queue = [root.id]
    for (const id of queue) {
      const a = first(id)
      const axis = axisOf(scene, id, a)
      const e = { x: axis.x * out[id], y: axis.y * out[id] }
      const visit = (other: string, sign: (t: Vec) => number) => {
        if (out[other]) return
        out[other] = Math.sign(sign(axisOf(scene, other, first(other)))) || 1
        queue.push(other)
      }
      for (const l of scene.strings) {
        if (l.a !== id && l.b !== id) continue
        const [p, q] = [first(l.a), first(l.b)]
        const g = stringGeometry(scene, l, centreAt(scene, p, p.surf), centreAt(scene, q, q.surf))
        const [mine, theirs] = l.a === id ? [g.ua, g.ub] : [g.ub, g.ua]
        visit(l.a === id ? l.b : l.a, t => -dot(e, mine) * dot(t, theirs))
      }
      for (const f of a.forces) if (f.kind === 'contact') visit(f.key, t => dot(e, t))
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
