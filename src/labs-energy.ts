// Kinematics, and work, energy and power.
import { ACC, arrow, BLUE, circle, clamp, FIELD, fmt, FORCE, G, INK, line, LINE, MUTE, path, rad, rect, slider, text, trail, VEL, type Lab, type P, type Shape } from './lab.ts'

// ---- projectile ----

export function projectile(p: P) {
  const ux = p.u * Math.cos(rad(p.angle)), uy = p.u * Math.sin(rad(p.angle))
  const time = (uy + Math.sqrt(uy * uy + 2 * G * p.h)) / G
  return { ux, uy, time, range: ux * time, top: p.h + (uy > 0 ? (uy * uy) / (2 * G) : 0) }
}

export const projectileLab: Lab = {
  duration: p => projectile(p).time,
  controls: [
    slider('u', 'Launch speed', 20, 1, 40, 0.5, 'm/s'),
    slider('angle', 'Angle above horizontal', 45, -30, 89, 1, '°'),
    slider('h', 'Launch height', 5, 0, 40, 0.5, 'm'),
  ],
  view(p, t) {
    const c = projectile(p)
    const S = Math.min(660 / Math.max(c.range, 1), 360 / Math.max(c.top, 1))
    const at = (u: number): [number, number] => [70 + c.ux * u * S, 440 - (p.h + c.uy * u - (G * u * u) / 2) * S]
    const [x, y] = at(Math.min(t, c.time))
    const vy = c.uy - G * Math.min(t, c.time)
    const v = 90 / Math.max(p.u, 1)
    return {
      shapes: [
        line(40, 440, 780, 440, MUTE),
        rect(40, 440 - p.h * S, 30, p.h * S, '#2A2D33', LINE),
        path(trail(0, c.time, 80, at), BLUE, { dash: true }),
        circle(x, y, 8, INK),
        arrow(x, y, x + c.ux * v, y, VEL, 'vx'),
        arrow(x, y, x, y - vy * v, VEL, 'vy'),
        arrow(x, y, x, y + 45, ACC, 'g', { dash: true }),
        text(70 + (c.range * S) / 2, 470, `R = ${fmt(c.range)} m`, MUTE),
      ],
      equations: [
        ['Horizontal: no force', 'x = u cos θ t'],
        ['Vertical: constant acceleration', 'y = h + u sin θ t − [1|2] g t^2'],
        ['Path', 'y = h + x tan θ − [g x^2|2 u^2 cos^2 θ]'],
        ['Time of flight', 't_f = [u sin θ + sqrt{u^2 sin^2 θ + 2 g h}|g]', `t = ${fmt(c.time)} s,  range = ${fmt(c.range)} m,  highest = ${fmt(c.top)} m`],
        ['Velocity now', 'v = sqrt{v_x^2 + v_y^2}', `(${fmt(c.ux)}, ${fmt(vy)}) m/s,  speed ${fmt(Math.hypot(c.ux, vy))} m/s`],
      ],
      curves: [
        { title: 'Height, m', x: 't (s)', from: 0, to: c.time, at: Math.min(t, c.time), f: u => p.h + c.uy * u - (G * u * u) / 2 },
        { title: 'Vertical velocity, m/s', x: 't (s)', from: 0, to: c.time, at: Math.min(t, c.time), f: u => c.uy - G * u },
      ],
    }
  },
}

// ---- straight-line motion ----

export function straight(p: P) {
  const x = (t: number) => p.u * t + (p.a * t * t) / 2
  const turn = p.a !== 0 && -p.u / p.a > 0 && -p.u / p.a < p.T ? -p.u / p.a : null
  const path = turn === null ? Math.abs(x(p.T)) : Math.abs(x(turn)) + Math.abs(x(p.T) - x(turn))
  return { x, turn, displacement: x(p.T), distance: path }
}

export const lineMotionLab: Lab = {
  duration: p => p.T,
  controls: [
    slider('u', 'Initial velocity', 12, -20, 20, 0.5, 'm/s'),
    slider('a', 'Acceleration', -4, -10, 10, 0.5, 'm/s²'),
    slider('T', 'Time interval', 5, 1, 10, 0.5, 's'),
  ],
  view(p, t) {
    const c = straight(p)
    const xs = trail(0, p.T, 100, u => [u, c.x(u)]).map(q => q[1])
    const lo = Math.min(0, ...xs), hi = Math.max(0, ...xs)
    const S = 640 / Math.max(hi - lo, 1)
    const px = (x: number) => 80 + (x - lo) * S
    const now = Math.min(t, p.T)
    const v = p.u + p.a * now
    return {
      shapes: [
        line(60, 260, 740, 260, MUTE),
        line(px(0), 250, px(0), 270), text(px(0), 292, 'start', MUTE),
        rect(px(c.x(now)) - 16, 236, 32, 22, '#2A2D33'),
        arrow(px(c.x(now)), 215, px(c.x(now)) + v * 6, 215, VEL, 'v'),
        arrow(px(c.x(now)), 180, px(c.x(now)) + p.a * 8, 180, ACC, 'a', { dash: true }),
        text(400, 360, `displacement ${fmt(c.x(now))} m`),
      ],
      equations: [
        ['Velocity', 'v = u + a t', `v = ${fmt(v)} m/s`],
        ['Position', 's = u t + [1|2] a t^2', `s = ${fmt(c.x(now))} m`],
        ['Without time', 'v^2 = u^2 + 2 a s'],
        ['Whole interval', 'v_{avg} = [displacement|time]', `average velocity ${fmt(c.displacement / p.T)} m/s,  average speed ${fmt(c.distance / p.T)} m/s`],
        ['Turning point', 'v = 0 at t = − [u|a]', c.turn === null ? 'none in this interval' : `turns back at ${fmt(c.turn)} s`],
      ],
      curves: [
        { title: 'Position, m', x: 't (s)', from: 0, to: p.T, at: now, f: c.x },
        { title: 'Velocity, m/s', x: 't (s)', from: 0, to: p.T, at: now, f: u => p.u + p.a * u },
      ],
    }
  },
}

// ---- relative velocity: a boat crossing a river ----

export function crossing(p: P) {
  const vx = p.river + p.boat * Math.cos(rad(p.heading)), vy = p.boat * Math.sin(rad(p.heading))
  const time = p.width / vy
  return { vx, vy, time, drift: vx * time }
}

export const riverLab: Lab = {
  duration: 6,
  controls: [
    slider('boat', 'Boat speed in still water', 5, 1, 10, 0.5, 'm/s'),
    slider('river', 'River speed', 3, 0, 10, 0.5, 'm/s'),
    slider('heading', 'Heading from downstream', 90, 20, 160, 1, '°'),
    slider('width', 'River width', 100, 20, 200, 10, 'm'),
  ],
  view(p, t) {
    const c = crossing(p)
    const S = Math.min(320 / p.width, 340 / Math.max(Math.abs(c.drift), 1))
    const s = (t / 6) * c.time
    const x0 = 400, y0 = 410
    const x = x0 + c.vx * s * S, y = y0 - c.vy * s * S
    const top = y0 - p.width * S
    const best = p.boat > p.river ? `heading ${fmt((Math.acos(-p.river / p.boat) * 180) / Math.PI)}°` : 'not possible: the river is faster than the boat'
    return {
      shapes: [
        rect(0, top, 800, p.width * S, 'rgba(95,211,227,0.08)', LINE),
        line(x0, y0, x0 + c.drift * S, top, BLUE, { dash: true }),
        circle(x, y, 8, INK),
        arrow(x, y, x + p.boat * Math.cos(rad(p.heading)) * 12, y - c.vy * 12, ACC, 'boat'),
        arrow(x, y, x + p.river * 12, y, FIELD, 'river'),
        arrow(x, y, x + c.vx * 12, y - c.vy * 12, VEL, 'ground'),
        text(x0 + (c.drift * S) / 2, top - 12, `drift ${fmt(c.drift)} m`, MUTE),
      ],
      equations: [
        ['Velocities add', 'v_{bg} = v_{br} + v_{rg}', `ground velocity (${fmt(c.vx)}, ${fmt(c.vy)}) m/s`],
        ['Time to cross', 't = [d|v_{br} sin θ]', `t = ${fmt(c.time)} s; shortest (θ = 90°) is ${fmt(p.width / p.boat)} s`],
        ['Drift', 'x = ( v_{rg} + v_{br} cos θ ) t', `x = ${fmt(c.drift)} m`],
        ['Zero drift needs', 'cos θ = − [v_{rg}|v_{br}]', best],
      ],
      curves: [
        { title: 'Drift, m', x: 'heading (°)', from: 20, to: 160, at: p.heading, f: u => crossing({ ...p, heading: u }).drift },
        { title: 'Crossing time, s', x: 'heading (°)', from: 20, to: 160, at: p.heading, f: u => crossing({ ...p, heading: u }).time },
      ],
    }
  },
}

// ---- circular motion on a banked road ----

export function banked(p: P) {
  const th = rad(p.theta), tan = Math.tan(th)
  const rg = p.r * G
  const ideal = Math.sqrt(rg * tan)
  const vmax = 1 - p.mu * tan > 0 ? Math.sqrt((rg * (tan + p.mu)) / (1 - p.mu * tan)) : Infinity
  const vmin = Math.sqrt(Math.max(0, (rg * (tan - p.mu)) / (1 + p.mu * tan)))
  const ac = (p.v * p.v) / p.r
  // per unit mass: friction along the slope (positive = down the slope) and the normal reaction
  const f = ac * Math.cos(th) - G * Math.sin(th)
  const N = G * Math.cos(th) + ac * Math.sin(th)
  return { ideal, vmax, vmin, ac, f, N, holds: Math.abs(f) <= p.mu * N + 1e-9 }
}

export const bankedLab: Lab = {
  controls: [
    slider('v', 'Speed', 20, 0, 50, 0.5, 'm/s'),
    slider('r', 'Radius of the bend', 80, 10, 300, 5, 'm'),
    slider('theta', 'Banking angle', 15, 0, 45, 1, '°'),
    slider('mu', 'Friction μs', 0.3, 0, 1, 0.01),
  ],
  view(p) {
    const c = banked(p)
    const th = rad(p.theta)
    const mid = { x: 400, y: 300 }
    const up = { x: Math.cos(th), y: -Math.sin(th) }, out = { x: -Math.sin(th), y: -Math.cos(th) }
    const car = { x: mid.x + out.x * 24, y: mid.y + out.y * 24 }
    const S = 9
    return {
      shapes: [
        line(mid.x - up.x * 260, mid.y - up.y * 260, mid.x + up.x * 260, mid.y + up.y * 260),
        line(mid.x - 260, mid.y - up.y * 260, mid.x + 260, mid.y - up.y * 260, LINE),
        circle(car.x, car.y, 22, '#2A2D33'),
        arrow(car.x, car.y, car.x, car.y + G * S, FORCE, 'mg'),
        arrow(car.x, car.y, car.x + out.x * clamp(c.N, 0, 30) * S, car.y + out.y * clamp(c.N, 0, 30) * S, FORCE, 'N'),
        arrow(car.x, car.y, car.x - up.x * clamp(c.f, -18, 18) * S, car.y - up.y * clamp(c.f, -18, 18) * S, FORCE, Math.abs(c.f) > 0.05 ? 'f' : ''),
        arrow(car.x, car.y - 110, car.x - clamp(c.ac, 0, 25) * S, car.y - 110, ACC, 'v²/r', { dash: true }),
        text(150, 60, 'centre of the bend ←', MUTE),
        text(400, 470, c.holds ? 'The car holds the bend' : c.f > 0 ? 'Too fast: it skids outwards' : 'Too slow: it slides inwards', c.holds ? INK : FORCE),
      ],
      equations: [
        ['Horizontal, towards the centre', 'N sin θ + f cos θ = [m v^2|r]'],
        ['Vertical', 'N cos θ − f sin θ = m g'],
        ['No friction needed at', 'v = sqrt{r g tan θ}', `${fmt(c.ideal)} m/s`],
        ['Fastest safe speed', 'v_{max}^2 = r g [tan θ + μ|1 − μ tan θ]', `${fmt(c.vmax)} m/s`],
        ['Slowest safe speed', 'v_{min}^2 = r g [tan θ − μ|1 + μ tan θ]', `${fmt(c.vmin)} m/s`],
        ['Friction needed now', '[f|N] ≤ μ', `needs ${fmt(Math.abs(c.f) / c.N)}, has ${fmt(p.mu)}`],
      ],
      curves: [
        { title: 'Friction needed ÷ normal', x: 'speed (m/s)', from: 0, to: 50, at: p.v, f: u => { const q = banked({ ...p, v: u }); return Math.abs(q.f) / q.N } },
      ],
    }
  },
}

// ---- work by a variable force ----

/** pushed from rest or with speed v0 by F = a + b x on a rough floor */
export function pushed(p: P) {
  const friction = p.mu * p.m * G
  const work = (x: number) => p.a * x + (p.b * x * x) / 2
  const kinetic = (x: number) => (p.m * p.v0 * p.v0) / 2 + work(x) - friction * x
  let reach = p.X
  if (p.v0 === 0 && p.a <= friction) reach = 0
  else for (let i = 1; i <= 400; i++) if (kinetic((p.X * i) / 400) <= 0) { reach = (p.X * i) / 400; break }
  const K = Math.max(0, kinetic(reach))
  return { friction, work, kinetic, reach, K, v: Math.sqrt((2 * K) / p.m), power: Math.max(0, p.a + p.b * reach) * Math.sqrt((2 * K) / p.m) }
}

export const workLab: Lab = {
  controls: [
    slider('a', 'Force at start a', 20, 0, 60, 1, 'N'),
    slider('b', 'Force gradient b', 4, -10, 10, 0.5, 'N/m'),
    slider('m', 'Mass', 2, 0.5, 10, 0.5, 'kg'),
    slider('mu', 'Friction μk', 0.2, 0, 1, 0.01),
    slider('v0', 'Initial speed', 0, 0, 10, 0.5, 'm/s'),
    slider('X', 'Distance pushed', 6, 0.5, 10, 0.5, 'm'),
  ],
  view(p) {
    const c = pushed(p)
    const F = (x: number) => p.a + p.b * x
    const top = Math.max(10, F(0), F(p.X), c.friction), bottom = Math.min(0, F(p.X))
    const px = (x: number) => 90 + (x / p.X) * 620
    const py = (f: number) => 400 - ((f - bottom) / (top - bottom)) * 340
    return {
      shapes: [
        path([[px(0), py(0)], ...trail(0, c.reach, 40, x => [px(x), py(F(x))]), [px(c.reach), py(0)]], 'none', { fill: 'rgba(169,199,245,0.16)' }),
        arrow(90, py(0), 750, py(0), MUTE, 'x'),
        arrow(90, 400, 90, 40, MUTE, 'F'),
        line(px(0), py(F(0)), px(p.X), py(F(p.X)), FIELD, { w: 2 }),
        line(px(0), py(c.friction), px(p.X), py(c.friction), FORCE, { dash: true }),
        text(700, py(c.friction) - 8, 'friction', FORCE),
        text(400, 450, c.reach < p.X ? (c.reach === 0 ? 'The block does not move' : `It stops after ${fmt(c.reach)} m`) : `Speed at ${fmt(p.X)} m: ${fmt(c.v)} m/s`),
      ],
      equations: [
        ['Work is the area under F–x', 'W = ∫ F d x = a x + [1|2] b x^2', `W = ${fmt(c.work(c.reach))} J`],
        ['Work against friction', 'W_f = − μ m g x', `${fmt(-c.friction * c.reach)} J`],
        ['Work–energy theorem', 'W + W_f = [1|2] m v^2 − [1|2] m v_0^2', `v = ${fmt(c.v)} m/s`],
        ['Instantaneous power of the push', 'P = F v', `P = ${fmt(c.power)} W`],
      ],
      curves: [
        { title: 'Kinetic energy, J', x: 'x (m)', from: 0, to: Math.max(c.reach, 0.01), f: x => (c.reach === 0 ? 0 : Math.max(0, c.kinetic(x))) },
        { title: 'Work by the push, J', x: 'x (m)', from: 0, to: p.X, f: c.work },
      ],
    }
  },
}

// ---- vertical circle ----

export function loop(p: P) {
  const k = (p.u * p.u) / (G * p.R)
  const kind = k >= 5 - 1e-9 ? 'full' : k > 2 ? 'slack' : 'swing'
  // angle from the bottom where the string goes slack, or where a swing turns back
  const angle = kind === 'slack' ? Math.acos((2 - k) / 3) : kind === 'swing' ? Math.acos(1 - k / 2) : Math.PI
  return { kind, angle, need: Math.sqrt(5 * G * p.R), v2: (th: number) => p.u * p.u - 2 * G * p.R * (1 - Math.cos(th)) }
}

/** the motion in metres from the centre: on the string, then a projectile while it is slack */
function loopTrack(p: P, duration: number) {
  const dt = 1 / 600
  let th = 0, w = p.u / p.R
  let free: { x: number; y: number; vx: number; vy: number } | null = null
  const out: { x: number; y: number; th: number; v: number; T: number }[] = []
  for (let i = 0; i * dt <= duration; i++) {
    let T = 0
    if (!free) {
      T = p.m * (p.R * w * w + G * Math.cos(th))
      const v = p.R * w
      if (T < 0) free = { x: p.R * Math.sin(th), y: -p.R * Math.cos(th), vx: v * Math.cos(th), vy: v * Math.sin(th) }
    }
    if (free) {
      free.x += free.vx * dt
      free.y += free.vy * dt - (G * dt * dt) / 2
      free.vy -= G * dt
      const r = Math.hypot(free.x, free.y)
      if (r > p.R && free.x * free.vx + free.y * free.vy > 0) {
        // the string snaps taut: the radial speed is lost
        th = Math.atan2(free.x, -free.y)
        w = (free.vx * Math.cos(th) + free.vy * Math.sin(th)) / p.R
        free = null
      }
    } else {
      w -= (G / p.R) * Math.sin(th) * dt
      th += w * dt
    }
    if (i % 10 === 0) {
      const x = free ? free.x : p.R * Math.sin(th), y = free ? free.y : -p.R * Math.cos(th)
      out.push({ x, y, th, v: free ? Math.hypot(free.vx, free.vy) : Math.abs(p.R * w), T: free ? 0 : Math.max(0, T) })
    }
  }
  return out
}

export const loopLab: Lab = {
  duration: 6,
  controls: [
    slider('u', 'Speed at the bottom', 6, 1, 14, 0.1, 'm/s'),
    slider('R', 'String length', 1, 0.5, 2, 0.1, 'm'),
    slider('m', 'Mass', 1, 0.1, 5, 0.1, 'kg'),
  ],
  view(p, t) {
    const c = loop(p)
    const track = loopTrack(p, 6)
    const sample = (u: number) => track[clamp(Math.round(u * 60), 0, track.length - 1)]
    const now = sample(t)
    const S = 170 / p.R
    const x = 400 + now.x * S, y = 250 - now.y * S
    const pull = Math.min(110, now.T * (60 / (p.m * G)) / 3)
    const d = Math.hypot(400 - x, 250 - y) || 1
    const shapes: Shape[] = [
      circle(400, 250, 170, 'none', LINE),
      circle(400, 250, 4, MUTE, MUTE),
      line(400, 250, x, y, now.T > 0 ? INK : LINE, { dash: now.T <= 0 }),
      circle(x, y, 12, BLUE),
      arrow(x, y, x, y + 55, FORCE, 'mg'),
      arrow(x, y, x + ((400 - x) / d) * pull, y + ((250 - y) / d) * pull, FORCE, now.T > 0 ? 'T' : ''),
      text(400, 40, c.kind === 'full' ? 'Completes the circle' : c.kind === 'slack' ? `String goes slack at ${fmt((c.angle * 180) / Math.PI)}° from the bottom` : `Swings to ${fmt((c.angle * 180) / Math.PI)}° and back`),
    ]
    return {
      shapes,
      equations: [
        ['Energy', 'v^2 = u^2 − 2 g R ( 1 − cos θ )', `v = ${fmt(now.v)} m/s`],
        ['Along the string', 'T − m g cos θ = [m v^2|R]', `T = ${fmt(now.T)} N`],
        ['To complete the circle', 'u ≥ sqrt{5 g R}', `needs ${fmt(c.need)} m/s`],
        ['String goes slack when T = 0', 'cos θ = [2 g R − u^2|3 g R]'],
      ],
      curves: [
        { title: 'Speed, m/s', x: 't (s)', from: 0, to: 6, at: t, f: u => sample(u).v },
        { title: 'Tension, N', x: 't (s)', from: 0, to: 6, at: t, f: u => sample(u).T },
      ],
    }
  },
}

// ---- collisions ----

/** disc 1 (speed u1 along +x) meets disc 2; `offset` is the miss distance as a fraction of the contact distance */
export function collision(p: P) {
  const sin = p.offset, cos = Math.sqrt(1 - sin * sin)
  const n = { x: cos, y: -sin } // from disc 1 to disc 2 at contact
  const u1 = { x: p.u1, y: 0 }, u2 = { x: p.u2, y: 0 }
  const closing = (u1.x - u2.x) * n.x
  const J = closing > 0 ? ((1 + p.e) * closing) / (1 / p.m1 + 1 / p.m2) : 0
  const v1 = { x: u1.x - (J * n.x) / p.m1, y: u1.y - (J * n.y) / p.m1 }
  const v2 = { x: u2.x + (J * n.x) / p.m2, y: u2.y + (J * n.y) / p.m2 }
  const ke = (m: number, v: { x: number; y: number }) => (m * (v.x * v.x + v.y * v.y)) / 2
  return { n, v1, v2, J, hits: closing > 0, before: ke(p.m1, u1) + ke(p.m2, u2), after: ke(p.m1, v1) + ke(p.m2, v2) }
}

export const collisionLab: Lab = {
  duration: 4,
  controls: [
    slider('m1', 'Mass 1', 2, 0.5, 10, 0.5, 'kg'),
    slider('u1', 'Velocity 1', 4, 0, 10, 0.5, 'm/s'),
    slider('m2', 'Mass 2', 2, 0.5, 10, 0.5, 'kg'),
    slider('u2', 'Velocity 2', 0, -10, 10, 0.5, 'm/s'),
    slider('e', 'Restitution e', 1, 0, 1, 0.05),
    slider('offset', 'Off-centre (0 = head on)', 0, 0, 0.95, 0.05),
  ],
  view(p, t) {
    const c = collision(p)
    const S = 25, R = 0.8, since = t - 1.5
    const start1 = { x: -c.n.x * R, y: -c.n.y * R }, start2 = { x: c.n.x * R, y: c.n.y * R }
    const where = (from: { x: number; y: number }, u: number, v: { x: number; y: number }) =>
      !c.hits || since < 0 ? { x: from.x + u * since, y: from.y } : { x: from.x + v.x * since, y: from.y + v.y * since }
    const a = where(start1, p.u1, c.v1), b = where(start2, p.u2, c.v2)
    const at = (q: { x: number; y: number }) => ({ x: 400 + q.x * S, y: 250 - q.y * S })
    const A = at(a), B = at(b)
    const va = c.hits && since >= 0 ? c.v1 : { x: p.u1, y: 0 }, vb = c.hits && since >= 0 ? c.v2 : { x: p.u2, y: 0 }
    const speed = (v: { x: number; y: number }) => Math.hypot(v.x, v.y)
    return {
      shapes: [
        line(0, 250, 800, 250, LINE),
        circle(A.x, A.y, R * S, '#6B3A30'), circle(B.x, B.y, R * S, '#2C4470'),
        text(A.x, A.y + 5, '1'), text(B.x, B.y + 5, '2'),
        arrow(A.x, A.y, A.x + va.x * 12, A.y - va.y * 12, VEL, 'v₁'),
        arrow(B.x, B.y, B.x + vb.x * 12, B.y - vb.y * 12, VEL, 'v₂'),
        text(400, 470, c.hits ? (since < 0 ? 'before' : 'after') : 'They never meet', MUTE),
      ],
      equations: [
        ['Momentum is conserved', 'm_1 u_1 + m_2 u_2 = m_1 v_1 + m_2 v_2', `${fmt(p.m1 * p.u1 + p.m2 * p.u2)} kg m/s along x`],
        ['Restitution, along the line of centres', 'e = [separation speed|approach speed]'],
        p.offset ? ['Smooth surfaces', 'tangential velocities are unchanged'] : ['Head-on result', 'v_1 = [( m_1 − e m_2 ) u_1 + ( 1 + e ) m_2 u_2|m_1 + m_2]'],
        ['Impulse on each', 'J = [( 1 + e ) m_1 m_2|m_1 + m_2] u_{approach}', `J = ${fmt(c.J)} N s`],
        ['Kinetic energy lost', 'Δ K = K_{before} − K_{after}', `${fmt(c.before)} J → ${fmt(c.after)} J`],
        ['After', 'v = sqrt{v_x^2 + v_y^2}', `v₁ = ${fmt(speed(c.v1))} m/s, v₂ = ${fmt(speed(c.v2))} m/s`],
      ],
      curves: [
        { title: 'Total kinetic energy, J', x: 't (s)', from: 0, to: 4, at: t, f: u => (c.hits && u >= 1.5 ? c.after : c.before) },
      ],
    }
  },
}

