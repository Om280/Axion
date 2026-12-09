// Rotating bodies: discs, rings, spheres and rods. Each body is its own system (no strings, springs
// or contact with blocks). Units as in physics.ts; counter-clockwise is positive for angles and torques.
// Three regimes: on a surface (rolls without slipping if friction allows, else slips with kinetic
// friction), hinged at a point (rod), or free in the air.
import {
  DT, G, junction, normal, pointAt, rad, surfaceOf, tangent,
  type Rigid, type RForce, type Scene, type Surface, type Vec,
} from './physics.ts'

const MAX_T = 10
const EPS = 1e-6
/** I = k m R² for the round shapes */
export const SHAPE_K = { disc: 1 / 2, ring: 1, sphere: 2 / 5 } as const
export const inertia = (r: Rigid) => (r.shape === 'rod' ? (r.mass * r.size ** 2) / 12 : SHAPE_K[r.shape] * r.mass * r.size ** 2)
export const isRound = (r: Rigid) => r.shape !== 'rod'

export type RAct = {
  key: string; kind: 'gravity' | 'applied' | 'normal' | 'friction' | 'hinge' | 'torque'
  fx: number; fy: number
  /** where it acts, and its torque about the centre */
  px: number; py: number; tq: number
}
export type Mode = 'rolling' | 'slipping' | 'sliding' | 'static' | 'hinged' | 'air'
export type RSample = {
  x: number; y: number; th: number; vx: number; vy: number; w: number; ax: number; ay: number; alpha: number
  mode: Mode
  /** inclination of the surface it is on (degrees), 0 otherwise */
  angle: number
  /** instantaneous point of contact, if on a surface */
  contact: Vec | null
  /** speed of the contact point along the surface: 0 when rolling */
  slip: number
  N: number
  f: number
  forces: RAct[]
}
export type RKick = { t: number; id: string; J: Vec; dv: Vec; L: number; dw: number }
export type BodyRun = { samples: Record<string, RSample[]>; duration: number; kicks: RKick[] }

const cross = (a: Vec, b: Vec) => a.x * b.y - a.y * b.x
const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0)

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

/** the hinge point of a rod at its start */
export function pivotOf(scene: Scene, r: Rigid): Vec | null {
  if (r.shape !== 'rod' || r.hinge === null || surfaceOf(scene, r.surf)) return null
  const p = startPose(scene, r)
  return { x: p.x + r.hinge * Math.cos(p.th), y: p.y + r.hinge * Math.sin(p.th) }
}

/** options.g lets a test switch gravity off */
export function simulateBodies(scene: Scene, options: { g?: number } = {}): BodyRun {
  const longest = scene.time ?? MAX_T
  const samples: Record<string, RSample[]> = {}
  const kicks: RKick[] = []
  let last = 0
  let latest = 0
  for (const r of scene.bodies ?? []) {
    const one = runOne(scene, r, options.g ?? G, longest)
    samples[r.id] = one.out
    kicks.push(...one.kicks)
    last = Math.max(last, one.last)
    latest = Math.max(latest, ...r.forces.map(f => f.at ?? 0))
  }
  const ran = Math.max(0, ...Object.values(samples).map(s => s.length - 1)) * DT
  const duration = scene.time ? Math.min(scene.time, ran) : Math.min(MAX_T, Math.max(2, last + 0.25, latest + 1))
  return { samples, duration, kicks }
}

function runOne(scene: Scene, r: Rigid, g: number, longest: number) {
  const round = isRound(r)
  const m = r.mass, R = r.size, I = inertia(r), k = round ? SHAPE_K[r.shape as 'disc'] : 0
  const start = startPose(scene, r)
  // angles of forces are read from the surface the body starts on; round bodies take offsets along its normal
  const ref = start.surf?.angle ?? 0
  const mus = scene.smooth ? 0 : r.mus, muk = scene.smooth ? 0 : r.muk
  let surf: Surface | undefined = start.surf
  let { x, y, th, vx, vy } = start
  let w = r.w0
  const hinged = r.shape === 'rod' && r.hinge !== null && !surf
  const d = r.hinge ?? 0
  const P = { x: x + d * Math.cos(th), y: y + d * Math.sin(th) }
  const Ip = I + m * d * d
  const centreOf = (t: number): Vec => ({ x: P.x - d * Math.cos(t), y: P.y - d * Math.sin(t) })
  const centreVel = (t: number, om: number): Vec => ({ x: om * d * Math.sin(t), y: -om * d * Math.cos(t) })
  if (hinged) {
    ;({ x, y } = centreOf(th))
    ;({ x: vx, y: vy } = centreVel(th, w))
  }

  const point = (c: Vec, t: number, off: number) => offsetPoint(r, ref, c, t, off)
  const act = (f: RForce, c: Vec, t: number): RAct => {
    if (f.kind === 'torque') return { key: f.id, kind: 'torque', fx: 0, fy: 0, px: c.x, py: c.y, tq: f.mag }
    const p = point(c, t, f.d), a = rad(f.angle + ref)
    const fx = f.mag * Math.cos(a), fy = f.mag * Math.sin(a)
    return { key: f.id, kind: 'applied', fx, fy, px: p.x, py: p.y, tq: cross({ x: p.x - c.x, y: p.y - c.y }, { x: fx, y: fy }) }
  }
  const steady = (c: Vec, t: number) => r.forces.filter(f => f.at === null).map(f => act(f, c, t))
  const total = (acts: RAct[]) => ({ x: acts.reduce((s, a) => s + a.fx, 0), y: acts.reduce((s, a) => s + a.fy, 0), tq: acts.reduce((s, a) => s + a.tq, 0) })
  const gravity = (c: Vec): RAct => ({ key: 'g', kind: 'gravity', fx: 0, fy: -m * g, px: c.x, py: c.y, tq: 0 })
  /** angular acceleration of the hinged rod about its pivot */
  const alphaHinge = (t: number) => {
    const c = centreOf(t), rc = { x: c.x - P.x, y: c.y - P.y }
    let tq = cross(rc, { x: 0, y: -m * g })
    for (const a of steady(c, t)) tq += a.tq + cross(rc, { x: a.fx, y: a.fy })
    return tq / Ip
  }

  const out: RSample[] = []
  const done: RKick[] = []
  let last = 0
  for (let i = 0; i <= longest / DT; i++) {
    const t0 = surf ? tangent(surf) : { x: 1, y: 0 }
    const n0 = surf ? normal(surf) : { x: 0, y: 1 }
    const c = { x, y }

    // impulses: instantaneous, so friction and gravity do nothing during them
    for (const f of r.forces) {
      if (f.at === null || Math.round(f.at / DT) !== i) continue
      const before = { x: vx, y: vy, w }
      let L = 0
      let J: Vec = { x: 0, y: 0 }
      if (f.kind === 'torque') L = f.mag
      else {
        const a = act(f, c, th)
        J = { x: a.fx, y: a.fy }
        // the surface takes the part pushing into it
        const into = surf ? Math.min(0, J.x * n0.x + J.y * n0.y) : 0
        const Jc = { x: J.x - into * n0.x, y: J.y - into * n0.y }
        const about = hinged ? P : c
        L = cross({ x: a.px - about.x, y: a.py - about.y }, Jc)
        if (!hinged) {
          // a rod lying on a surface only slides
          const jt = Jc.x * t0.x + Jc.y * t0.y
          const along = surf && !round
          vx += (along ? jt * t0.x : Jc.x) / m
          vy += (along ? jt * t0.y : Jc.y) / m
        }
      }
      if (hinged) {
        w += L / Ip
        ;({ x: vx, y: vy } = centreVel(th, w))
      } else if (round || !surf) w += L / I
      done.push({ t: i * DT, id: r.id, J, dv: { x: vx - before.x, y: vy - before.y }, L, dw: w - before.w })
    }

    // leaves the surface if the forces pull it off
    if (surf && round) {
      const acts = steady(c, th)
      const normalForce = m * g * n0.y - (total(acts).x * n0.x + total(acts).y * n0.y)
      if (normalForce < 0) {
        const vt = vx * t0.x + vy * t0.y
        vx = vt * t0.x
        vy = vt * t0.y
        surf = undefined
      }
    }

    // ---- accelerations for this step
    let ax = 0, ay = 0, alpha = 0
    let mode: Mode = 'air'
    let N = 0, f = 0, slip = 0
    let acts: RAct[] = []
    let contact: Vec | null = null
    let angle = 0
    if (hinged) {
      mode = 'hinged'
      alpha = alphaHinge(th)
      const cc = centreOf(th)
      ax = alpha * d * Math.sin(th) + w * w * d * Math.cos(th)
      ay = -alpha * d * Math.cos(th) + w * w * d * Math.sin(th)
      const applied = steady(cc, th)
      const tot = total(applied)
      acts = [gravity(cc), ...applied, {
        key: 'R', kind: 'hinge', fx: m * ax - tot.x, fy: m * ay - tot.y + m * g, px: P.x, py: P.y, tq: 0,
      }]
      acts[acts.length - 1].tq = cross({ x: P.x - cc.x, y: P.y - cc.y }, { x: acts[acts.length - 1].fx, y: acts[acts.length - 1].fy })
    } else if (surf) {
      angle = surf.angle
      const applied = steady(c, th)
      const tot = total(applied)
      const Ft = tot.x * t0.x + tot.y * t0.y, Fn = tot.x * n0.x + tot.y * n0.y
      N = m * g * n0.y - Fn
      const vt = vx * t0.x + vy * t0.y
      const free = Ft - m * g * t0.y
      if (!round) {
        // a rod lying on the surface slides without turning
        const resting = Math.abs(vt) < EPS && Math.abs(free) <= mus * N + 1e-9
        f = resting ? -free : -muk * N * sign(Math.abs(vt) < EPS ? free : vt)
        ax = ((free + f) / m) * t0.x
        ay = ((free + f) / m) * t0.y
        mode = resting ? 'static' : 'sliding'
        contact = c
      } else {
        const u = vt + w * R
        const aRoll = (free - tot.tq / R) / (m * (1 + k))
        const fRoll = -(k * m * aRoll + tot.tq / R)
        let a: number
        if (Math.abs(u) < EPS && Math.abs(fRoll) <= mus * N + 1e-9) {
          mode = 'rolling'; f = fRoll; a = aRoll; alpha = -aRoll / R
        } else {
          const dirn = Math.abs(u) >= EPS ? sign(u) : sign(free / m + (R * tot.tq) / I)
          if (dirn === 0) { mode = 'rolling'; f = fRoll; a = aRoll; alpha = -aRoll / R } else {
            mode = 'slipping'; f = -muk * N * dirn; a = (free + f) / m; alpha = (R * f + tot.tq) / I
          }
        }
        ax = a * t0.x; ay = a * t0.y
        slip = u
        contact = { x: x - n0.x * R, y: y - n0.y * R }
      }
      acts = [gravity(c), ...applied]
      if (N > 0) acts.push({ key: 'N', kind: 'normal', fx: N * n0.x, fy: N * n0.y, px: (contact ?? c).x, py: (contact ?? c).y, tq: 0 })
      if (Math.abs(f) > 1e-9) acts.push({ key: 'f', kind: 'friction', fx: f * t0.x, fy: f * t0.y, px: (contact ?? c).x, py: (contact ?? c).y, tq: round ? R * f : 0 })
    } else {
      const applied = steady(c, th)
      const tot = total(applied)
      ax = tot.x / m; ay = tot.y / m - g; alpha = tot.tq / I
      acts = [gravity(c), ...applied]
    }

    out.push({ x, y, th, vx, vy, w, ax, ay, alpha, mode, angle, contact, slip, N, f, forces: acts })
    if (Math.hypot(vx, vy) > 1e-3 || Math.abs(w) > 1e-3 || Math.hypot(ax, ay) > 1e-3 || Math.abs(alpha) > 1e-3) last = i * DT
    // a body that is falling ends its run at the ground
    if (!surf && !hinged) {
      const low = round ? y - R : y - (R / 2) * Math.abs(Math.sin(th))
      if (low < -1e-9 && i > 0) break
    }

    // ---- integrate one step
    if (hinged) {
      const f2 = (t: number, om: number): [number, number] => [om, alphaHinge(t)]
      const [a1, b1] = f2(th, w)
      const [a2, b2] = f2(th + (DT / 2) * a1, w + (DT / 2) * b1)
      const [a3, b3] = f2(th + (DT / 2) * a2, w + (DT / 2) * b2)
      const [a4, b4] = f2(th + DT * a3, w + DT * b3)
      th += (DT / 6) * (a1 + 2 * a2 + 2 * a3 + a4)
      w += (DT / 6) * (b1 + 2 * b2 + 2 * b3 + b4)
      ;({ x, y } = centreOf(th))
      ;({ x: vx, y: vy } = centreVel(th, w))
    } else if (surf) {
      let left = DT
      let q = { a: ax * t0.x + ay * t0.y, alpha, mode, f }
      for (let n = 0; n < 3 && left > 1e-12; n++) {
        let dt = left
        let snap = false
        const vt = vx * t0.x + vy * t0.y
        if (q.mode === 'slipping') {
          const u = vt + w * R, du = q.a + R * q.alpha
          if (du !== 0 && u * (u + du * left) <= 0) { dt = Math.min(left, -u / du); snap = true }
        }
        // constant acceleration over dt, kept exactly on the surface
        const s = vt * dt + 0.5 * q.a * dt * dt
        x += s * t0.x; y += s * t0.y
        th += w * dt + 0.5 * q.alpha * dt * dt
        w += q.alpha * dt
        let vNew = vt + q.a * dt
        if (!round && q.mode === 'sliding' && vt * vNew < 0) vNew = 0
        vx = vNew * t0.x; vy = vNew * t0.y
        if (q.mode === 'rolling' || snap) w = -vNew / R
        left -= dt
        if (!snap || left <= 1e-12 || !round) break
        // slip just ended: decide again whether friction can hold it rolling
        const tot = total(steady({ x, y }, th))
        const free = tot.x * t0.x + tot.y * t0.y - m * g * t0.y
        const aRoll = (free - tot.tq / R) / (m * (1 + k))
        const fRoll = -(k * m * aRoll + tot.tq / R)
        q = Math.abs(fRoll) <= mus * N + 1e-9 ? { a: aRoll, alpha: -aRoll / R, mode: 'rolling', f: fRoll }
          : { a: (free - muk * N * sign(free)) / m, alpha: (R * -muk * N * sign(free) + tot.tq) / I, mode: 'slipping', f: -muk * N * sign(free) }
      }
      if (!round) w = 0
      // past an end: carry on onto a joining surface, else take off
      const pos = (x - surf.x) * t0.x + (y - surf.y) * t0.y
      if (pos < 0 || pos > surf.len) {
        const vt = vx * t0.x + vy * t0.y
        const j = junction(scene, surf, pointAt(surf, pos < 0 ? 0 : surf.len), vt * t0.x)
        if (j) {
          const to = tangent(j.surf), speed = j.dir * Math.abs(vt)
          const centre = pointAt(j.surf, j.s + j.dir * 0.001)
          const lift = round ? R : 0
          const nn = normal(j.surf)
          w = Math.abs(vt) > 1e-9 ? w * (speed / vt) : w
          x = centre.x + nn.x * lift; y = centre.y + nn.y * lift
          vx = speed * to.x; vy = speed * to.y
          surf = j.surf
        } else surf = undefined
      }
    } else {
      th += w * DT + 0.5 * alpha * DT * DT
      w += alpha * DT
      x += vx * DT + 0.5 * ax * DT * DT
      y += vy * DT + 0.5 * ay * DT * DT
      vx += ax * DT
      vy += ay * DT
    }
  }
  return { out, kicks: done, last }
}

/** translational and rotational kinetic energy, and gravitational potential energy, per step */
export function bodyEnergy(r: Rigid, samples: RSample[]) {
  const I = inertia(r)
  return {
    Kt: samples.map(s => 0.5 * r.mass * (s.vx ** 2 + s.vy ** 2)),
    Kr: samples.map(s => 0.5 * I * s.w ** 2),
    U: samples.map(s => r.mass * G * s.y),
  }
}
