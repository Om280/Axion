// Rotation, gravitation, fluids, thermodynamics and waves.
import { ACC, BLUE, clamp, FIELD, fmt, FORCE, G, INK, LINE, MUTE, rad, VEL, type Lab, type P, type Shape } from './lab.ts'

// ---- rolling down an incline ----

const BODIES = ['Ring', 'Disc', 'Solid sphere', 'Hollow sphere']
const K = [1, 1 / 2, 2 / 5, 2 / 3] // I = k m R²
export const RAMP = 5 // metres

export function rolling(p: P) {
  const k = K[p.body], th = rad(p.theta)
  const needed = (k * Math.tan(th)) / (1 + k)
  const rolls = p.mu >= needed
  const a = rolls ? (G * Math.sin(th)) / (1 + k) : G * (Math.sin(th) - p.mu * Math.cos(th))
  const friction = rolls ? p.m * k * a : p.mu * p.m * G * Math.cos(th)
  const alpha = friction / (p.m * k * p.R)
  return { k, rolls, needed, a, alpha, friction, time: Math.sqrt((2 * RAMP) / a) }
}

export const rotation: Lab = {
  duration: p => rolling(p).time,
  controls: [
    { key: 'body', label: 'Body', value: 2, options: BODIES },
    { key: 'theta', label: 'Incline angle', unit: '°', value: 30, min: 5, max: 60, step: 1 },
    { key: 'mu', label: 'Friction μ', value: 0.4, min: 0, max: 1, step: 0.01 },
    { key: 'm', label: 'Mass', unit: 'kg', value: 1, min: 0.1, max: 10, step: 0.1 },
    { key: 'R', label: 'Radius', unit: 'm', value: 0.3, min: 0.1, max: 1, step: 0.05 },
  ],
  view(p, t) {
    const r = rolling(p), th = rad(p.theta)
    const now = Math.min(t, r.time)
    const s = (r.a * now * now) / 2
    const len = Math.min(560 / Math.cos(th), 300 / Math.sin(th))
    const top = { x: 120, y: 120 }
    const along = { x: Math.cos(th), y: Math.sin(th) }, out = { x: Math.sin(th), y: -Math.cos(th) }
    const R = 28
    const d = 40 + (s / RAMP) * (len - 80)
    const c = { x: top.x + along.x * d + out.x * R, y: top.y + along.y * d + out.y * R }
    const touch = { x: c.x - out.x * R, y: c.y - out.y * R }
    const phi = (r.alpha * now * now) / 2
    const scale = 90 / (p.m * G)
    const N = p.m * G * Math.cos(th)
    const shapes: Shape[] = [
      { k: 'line', x1: top.x, y1: top.y, x2: top.x + along.x * len, y2: top.y + along.y * len },
      { k: 'line', x1: top.x, y1: top.y + along.y * len, x2: top.x + along.x * len, y2: top.y + along.y * len, c: LINE },
      { k: 'text', x: top.x + along.x * len - 60, y: top.y + along.y * len - 10, s: 'θ', c: MUTE },
      { k: 'circle', x: c.x, y: c.y, r: R, fill: '#2A2D33' },
      { k: 'line', x1: c.x, y1: c.y, x2: c.x + R * Math.cos(phi), y2: c.y + R * Math.sin(phi), c: BLUE },
      { k: 'arrow', x1: c.x, y1: c.y, x2: c.x, y2: c.y + p.m * G * scale, c: FORCE, label: 'mg' },
      { k: 'arrow', x1: touch.x, y1: touch.y, x2: touch.x + out.x * N * scale, y2: touch.y + out.y * N * scale, c: FORCE, label: 'N' },
      { k: 'arrow', x1: touch.x, y1: touch.y, x2: touch.x - along.x * r.friction * scale, y2: touch.y - along.y * r.friction * scale, c: FORCE, label: r.friction > 1e-9 ? 'f' : '' },
      { k: 'arrow', x1: c.x + out.x * 44, y1: c.y + out.y * 44, x2: c.x + out.x * 44 + along.x * r.a * 10, y2: c.y + out.y * 44 + along.y * r.a * 10, c: ACC, dash: true, label: 'a' },
    ]
    return {
      shapes,
      equations: [
        ['Along the incline', 'm g sin θ − f = m a'],
        ['Torque about the centre', 'f R = I α', `I = ${fmt(r.k)} m R²`],
        r.rolls
          ? ['Rolling without slipping', 'a = α R = [g sin θ|1 + [I|m R^2]]', `a = ${fmt(r.a)} m/s²,  f = ${fmt(r.friction)} N`]
          : ['Slipping: kinetic friction', 'a = g ( sin θ − μ cos θ )', `a = ${fmt(r.a)} m/s²,  α R = ${fmt(r.alpha * p.R)} m/s²`],
        ['Friction needed to roll', 'μ ≥ [k tan θ|1 + k]', `needs ${fmt(r.needed)}, has ${fmt(p.mu)}`],
        ['Time to the bottom', 't = sqrt{[2 L|a]}', `L = ${RAMP} m,  t = ${fmt(r.time)} s`],
      ],
      curves: [
        { title: 'Speed of centre, m/s', x: 't (s)', from: 0, to: r.time, f: u => r.a * u, at: now },
        { title: 'Distance, m', x: 't (s)', from: 0, to: r.time, f: u => (r.a * u * u) / 2, at: now },
      ],
    }
  },
}

// ---- satellite ----

const EARTH = 6.4e6

/** launched level (perpendicular to the radius) at k times the circular speed, ρ planet radii from the centre */
export function orbit(p: P) {
  const k2 = p.k * p.k
  const r0 = p.rho * EARTH
  const GM = G * EARTH * EARTH
  const vc = Math.sqrt(GM / r0)
  const bound = k2 < 2
  const other = bound ? k2 / (2 - k2) : Infinity // the opposite apsis, in units of r0
  const crash = Math.min(1, other) < 1 / p.rho
  const a = r0 / (2 - k2)
  const period = bound ? 2 * Math.PI * Math.sqrt(a ** 3 / GM) : Infinity
  return { k2, vc, v: p.k * vc, escape: Math.SQRT2 * vc, e: Math.abs(k2 - 1), other, crash, bound, period }
}

/** the path in units of r0 and sqrt(r0³/GM), until it closes, lands or leaves the picture */
let memo: { key: string; pts: ReturnType<typeof integrate> } | undefined
/** the path depends on the controls only, so playback reuses it */
function track(p: P) {
  const key = `${p.k},${p.rho}`
  if (memo?.key !== key) memo = { key, pts: integrate(p) }
  return memo.pts
}

function integrate(p: P) {
  const o = orbit(p)
  const planet = 1 / p.rho
  const stop = o.bound && o.other <= 6 && !o.crash ? 2 * Math.PI / (2 - o.k2) ** 1.5 : Infinity
  let x = 1, y = 0, vx = 0, vy = p.k, time = 0
  const pts = [{ time, x, y, v: p.k }]
  for (let i = 0; i < 20000 && time < stop; i++) {
    const r = Math.hypot(x, y)
    if (r <= planet || r > 6) break
    const dt = Math.min(0.01 * r ** 1.5, stop - time)
    // leapfrog: keeps the orbit closed over a whole turn
    x += (vx * dt) / 2; y += (vy * dt) / 2
    const q = Math.hypot(x, y) ** 3
    vx -= (x / q) * dt; vy -= (y / q) * dt
    x += (vx * dt) / 2; y += (vy * dt) / 2
    time += dt
    pts.push({ time, x, y, v: Math.hypot(vx, vy) })
  }
  return pts
}

/** index of the first point at or after a time (times only increase) */
function firstAt(pts: { time: number }[], time: number) {
  let lo = 0, hi = pts.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (pts[mid].time >= time) hi = mid
    else lo = mid + 1
  }
  return lo
}

export const gravitation: Lab = {
  duration: 8,
  controls: [
    { key: 'k', label: 'Launch speed ÷ orbital speed', value: 1.2, min: 0.5, max: 1.6, step: 0.01 },
    { key: 'rho', label: 'Distance from centre', unit: 'Earth radii', value: 2, min: 1.1, max: 4, step: 0.1 },
  ],
  view(p, t) {
    const o = orbit(p)
    const pts = track(p)
    const end = pts[pts.length - 1].time
    const now = (t / 8) * end
    const i = firstAt(pts, now)
    const q = pts[i]
    const unit = Math.sqrt((p.rho * EARTH) ** 3 / (G * EARTH * EARTH))
    const reach = Math.max(1, ...pts.map(a => Math.min(6, Math.hypot(a.x, a.y))))
    const S = 215 / reach
    const at = (x: number, y: number): [number, number] => [400 + x * S, 250 - y * S]
    const [sx, sy] = at(q.x, q.y)
    const r = Math.hypot(q.x, q.y)
    const dir = i > 0 ? { x: q.x - pts[i - 1].x, y: q.y - pts[i - 1].y } : { x: 0, y: 1 }
    const dl = Math.hypot(dir.x, dir.y) || 1
    const kind = o.crash ? 'Falls to the planet' : Math.abs(p.k - 1) < 0.005 ? 'Circle' : o.bound ? 'Ellipse' : 'Escapes (hyperbola)'
    return {
      shapes: [
        { k: 'circle', x: 400, y: 250, r: S / p.rho, fill: '#2A2D33', c: MUTE },
        { k: 'path', pts: pts.map(a => at(a.x, a.y)), c: BLUE, dash: true },
        { k: 'circle', x: sx, y: sy, r: 7, fill: INK },
        { k: 'arrow', x1: sx, y1: sy, x2: sx + (dir.x / dl) * 55 * q.v, y2: sy - (dir.y / dl) * 55 * q.v, c: VEL, label: 'v' },
        { k: 'arrow', x1: sx, y1: sy, x2: sx - (q.x / r) * Math.min(60, 40 / (r * r)), y2: sy + (q.y / r) * Math.min(60, 40 / (r * r)), c: FORCE, label: 'F' },
        { k: 'text', x: 400, y: 30, s: kind },
      ],
      equations: [
        ['Orbital speed', 'v_c = sqrt{[G M|r]}', `v_c = ${fmt(o.vc / 1000)} km/s`],
        ['Escape speed', 'v_e = sqrt{2} v_c', `v_e = ${fmt(o.escape / 1000)} km/s,  launch ${fmt(o.v / 1000)} km/s`],
        ['Eccentricity of a level launch', 'e = | [v^2|v_c^2] − 1 |', `e = ${fmt(o.e)}`],
        o.bound && !o.crash
          ? ['Period', 'T = 2 π sqrt{[a^3|G M]}', `T = ${fmt(o.period / 60)} min,  other end of orbit ${fmt(o.other * p.rho)} Earth radii`]
          : ['Energy per unit mass', 'E = [v^2|2] − [G M|r]', o.bound ? 'bound, but the path meets the planet' : 'E ≥ 0: never returns'],
        ['Energy of a satellite', 'E = K + U = − [G M m|2 a]', o.bound
          ? 'for a circle K = −E and U = 2E; the binding energy is −E'
          : 'unbound: E is zero or positive, so this closed-orbit form does not apply'],
        ['Now', 'F = [G M m|r^2]', `elapsed ${fmt((q.time * unit) / 60)} min`],
      ],
      curves: [
        { title: 'Distance, Earth radii', x: 'time (min)', from: 0, to: (end * unit) / 60, at: (q.time * unit) / 60, f: u => { const a = pts[firstAt(pts, (u * 60) / unit - 1e-9)]; return Math.hypot(a.x, a.y) * p.rho } },
        { title: 'Speed, km/s', x: 'time (min)', from: 0, to: (end * unit) / 60, at: (q.time * unit) / 60, f: u => (pts[firstAt(pts, (u * 60) / unit - 1e-9)].v * o.vc) / 1000 },
      ],
    }
  },
}

// ---- efflux ----

export function efflux(p: P) {
  const h = clamp(p.h, 0.05, p.H - 0.05)
  const v = Math.sqrt(2 * G * (p.H - h))
  const fall = Math.sqrt((2 * h) / G)
  return { h, v, fall, range: v * fall }
}

export const fluids: Lab = {
  controls: [
    { key: 'H', label: 'Water level H', unit: 'm', value: 4, min: 0.5, max: 5, step: 0.1 },
    { key: 'h', label: 'Hole height h', unit: 'm', value: 1, min: 0.05, max: 4.95, step: 0.05 },
  ],
  view(p) {
    const e = efflux(p)
    const S = 75, floor = 440, wall = 250
    const y = (m: number) => floor - m * S
    return {
      shapes: [
        { k: 'rect', x: 110, y: y(p.H), width: wall - 110, height: p.H * S, fill: '#22333C', c: FIELD },
        { k: 'line', x1: 110, y1: y(5.3), x2: 110, y2: floor },
        { k: 'line', x1: wall, y1: y(5.3), x2: wall, y2: floor },
        { k: 'line', x1: 40, y1: floor, x2: 780, y2: floor, c: MUTE },
        { k: 'path', c: FIELD, w: 3, pts: Array.from({ length: 41 }, (_, i) => { const u = (e.fall * i) / 40; return [wall + e.v * u * S, y(e.h - (G * u * u) / 2)] }) },
        { k: 'arrow', x1: wall, y1: y(e.h), x2: wall + e.v * 10, y2: y(e.h), c: VEL, label: 'v' },
        { k: 'circle', x: wall, y: y(e.h), r: 7, fill: BLUE, name: 'Hole', drag: (_, py) => ({ h: clamp((floor - py) / S, 0.05, p.H - 0.05) }) },
        { k: 'text', x: 180, y: y(p.H) - 8, s: `H = ${fmt(p.H)} m`, c: MUTE },
        { k: 'text', x: wall + (e.range * S) / 2, y: floor + 28, s: `R = ${fmt(e.range)} m`, c: MUTE },
      ],
      equations: [
        ['Bernoulli between surface and hole', 'ρ g H = ρ g h + [1|2] ρ v^2', 'both open to the air; the surface barely moves'],
        ['Speed of efflux', 'v = sqrt{2 g ( H − h )}', `v = ${fmt(e.v)} m/s`],
        ['Time to fall', 't = sqrt{[2 h|g]}', `t = ${fmt(e.fall)} s`],
        ['Range', 'R = v t = 2 sqrt{h ( H − h )}', `R = ${fmt(e.range)} m, largest when h = H/2`],
      ],
      curves: [
        { title: 'Range, m', x: 'h (m)', from: 0, to: p.H, at: e.h, f: u => 2 * Math.sqrt(Math.max(0, u * (p.H - u))) },
        { title: 'Efflux speed, m/s', x: 'h (m)', from: 0, to: p.H, at: e.h, f: u => Math.sqrt(Math.max(0, 2 * G * (p.H - u))) },
      ],
    }
  },
}

// ---- ideal gas ----

export const GAS_R = 8.314
const PROCESSES = ['Isothermal', 'Adiabatic', 'Isobaric', 'Isochoric']

/** state a fraction s of the way through; with V in litres, P comes out in kPa and P·V in joules */
export function gas(p: P, s: number) {
  const gamma = p.gas ? 7 / 5 : 5 / 3
  const iso = p.process === 3
  const V = iso ? p.V1 : p.V1 + (p.V2 - p.V1) * s
  const T = p.process === 0 ? p.T1 : p.process === 1 ? p.T1 * (p.V1 / V) ** (gamma - 1) : p.process === 2 ? (p.T1 * V) / p.V1 : p.T1 + (p.T2 - p.T1) * s
  const P = (p.n * GAS_R * T) / V
  const dU = (p.n * GAS_R * (T - p.T1)) / (gamma - 1)
  const W = p.process === 0 ? p.n * GAS_R * p.T1 * Math.log(V / p.V1) : p.process === 1 ? -dU : p.process === 2 ? P * (V - p.V1) : 0
  return { gamma, V, T, P, dU, W, Q: dU + W }
}

const LAWS = [
  ['P V = n R T = constant', 'W = n R T ln [V_2|V_1]'],
  ['P V^γ = constant', 'W = [n R ( T_1 − T_2 )|γ − 1]'],
  ['[V|T] = constant', 'W = P ( V_2 − V_1 )'],
  ['[P|T] = constant', 'W = 0'],
]

export const thermodynamics: Lab = {
  duration: 4,
  controls: [
    { key: 'process', label: 'Process', value: 0, options: PROCESSES },
    { key: 'gas', label: 'Gas', value: 0, options: ['Monatomic', 'Diatomic'] },
    { key: 'n', label: 'Amount', unit: 'mol', value: 1, min: 0.1, max: 5, step: 0.1 },
    { key: 'T1', label: 'Start temperature', unit: 'K', value: 300, min: 100, max: 1000, step: 10 },
    { key: 'V1', label: 'Start volume', unit: 'L', value: 10, min: 5, max: 50, step: 1 },
    { key: 'V2', label: 'End volume', unit: 'L', value: 25, min: 5, max: 50, step: 1 },
    { key: 'T2', label: 'End temperature (isochoric)', unit: 'K', value: 600, min: 100, max: 1000, step: 10 },
  ],
  view(p, t) {
    const s = t / 4
    const now = gas(p, s)
    const states = Array.from({ length: 61 }, (_, i) => gas(p, i / 60))
    const top = Math.max(...states.map(a => a.P)) * 1.15
    const px = (V: number) => 330 + (V / 55) * 430
    const py = (P: number) => 430 - (P / top) * 370
    const height = (now.V / 50) * 320
    const warm = clamp((now.T - 100) / 900, 0, 1)
    return {
      shapes: [
        { k: 'rect', x: 80, y: 430 - height, width: 150, height, fill: `rgba(${Math.round(80 + 150 * warm)}, 110, ${Math.round(200 - 130 * warm)}, 0.28)`, c: LINE },
        { k: 'path', pts: [[80, 80], [80, 430], [230, 430], [230, 80]] },
        { k: 'rect', x: 80, y: 416 - height, width: 150, height: 14, fill: MUTE, c: MUTE },
        { k: 'text', x: 155, y: 462, s: `T = ${fmt(now.T)} K`, c: INK },
        { k: 'arrow', x1: 330, y1: 430, x2: 780, y2: 430, c: MUTE, label: 'V' },
        { k: 'arrow', x1: 330, y1: 430, x2: 330, y2: 40, c: MUTE, label: 'P' },
        { k: 'path', pts: [[px(states[0].V), 430], ...states.filter((_, i) => i / 60 <= s).map(a => [px(a.V), py(a.P)] as [number, number]), [px(now.V), py(now.P)], [px(now.V), 430]], fill: 'rgba(169,199,245,0.14)', c: 'none' },
        { k: 'path', pts: states.map(a => [px(a.V), py(a.P)]), c: BLUE, w: 2 },
        { k: 'circle', x: px(states[0].V), y: py(states[0].P), r: 5, fill: MUTE, c: MUTE },
        { k: 'circle', x: px(now.V), y: py(now.P), r: 7, fill: INK },
      ],
      equations: [
        ['Process', LAWS[p.process][0], `P = ${fmt(now.P)} kPa,  V = ${fmt(now.V)} L,  T = ${fmt(now.T)} K`],
        ['Work done by the gas', LAWS[p.process][1], `W = ${fmt(now.W)} J`],
        ['Change in internal energy', 'Δ U = [n R Δ T|γ − 1]', `γ = ${fmt(now.gamma)},  ΔU = ${fmt(now.dU)} J`],
        ['First law', 'Q = Δ U + W', `Q = ${fmt(now.Q)} J`],
      ],
      curves: [
        { title: 'Work done, J', x: 'progress', from: 0, to: 1, at: s, f: u => gas(p, u).W },
        { title: 'Heat added, J', x: 'progress', from: 0, to: 1, at: s, f: u => gas(p, u).Q },
      ],
    }
  },
}

// ---- two waves ----

export function wave(p: P, x: number, t: number) {
  const y1 = p.A1 * Math.sin(2 * Math.PI * p.f1 * (t - x / p.v))
  const y2 = p.A2 * Math.sin(2 * Math.PI * p.f2 * (t - ((p.dir ? -1 : 1) * x) / p.v) + rad(p.phi))
  return { y1, y2, y: y1 + y2 }
}

export const waves: Lab = {
  duration: 8,
  controls: [
    { key: 'A1', label: 'Amplitude 1', unit: 'cm', value: 1, min: 0, max: 2, step: 0.1 },
    { key: 'f1', label: 'Frequency 1', unit: 'Hz', value: 1, min: 0.2, max: 3, step: 0.1 },
    { key: 'A2', label: 'Amplitude 2', unit: 'cm', value: 1, min: 0, max: 2, step: 0.1 },
    { key: 'f2', label: 'Frequency 2', unit: 'Hz', value: 1, min: 0.2, max: 3, step: 0.1 },
    { key: 'phi', label: 'Phase of wave 2', unit: '°', value: 60, min: 0, max: 360, step: 5 },
    { key: 'v', label: 'Wave speed', unit: 'm/s', value: 3, min: 1, max: 10, step: 0.5 },
    { key: 'dir', label: 'Wave 2 travels', value: 0, options: ['Same way', 'Opposite way'] },
  ],
  view(p, t) {
    const xs = Array.from({ length: 321 }, (_, i) => i / 32)
    const line = (pick: 'y1' | 'y2' | 'y'): [number, number][] => xs.map(x => [60 + x * 68, 250 - wave(p, x, t)[pick] * 50])
    const equal = p.f1 === p.f2
    const A = Math.sqrt(p.A1 ** 2 + p.A2 ** 2 + 2 * p.A1 * p.A2 * Math.cos(rad(p.phi)))
    return {
      shapes: [
        { k: 'line', x1: 60, y1: 250, x2: 740, y2: 250, c: LINE },
        { k: 'path', pts: line('y1'), c: FIELD, w: 1, dash: true },
        { k: 'path', pts: line('y2'), c: ACC, w: 1, dash: true },
        { k: 'path', pts: line('y'), c: INK, w: 2.5 },
        { k: 'text', x: 740, y: 280, s: 'x = 10 m', c: MUTE },
        { k: 'text', x: 120, y: 40, s: 'y₁', c: FIELD },
        { k: 'text', x: 180, y: 40, s: 'y₂', c: ACC },
        { k: 'text', x: 260, y: 40, s: 'y₁ + y₂' },
      ],
      equations: [
        ['Wave 1', 'y_1 = A_1 sin 2 π f_1 ( t − [x|v] )', `λ₁ = ${fmt(p.v / p.f1)} m`],
        ['Wave 2', p.dir ? 'y_2 = A_2 sin ( 2 π f_2 ( t + [x|v] ) + φ )' : 'y_2 = A_2 sin ( 2 π f_2 ( t − [x|v] ) + φ )', `λ₂ = ${fmt(p.v / p.f2)} m`],
        ['Superposition', 'y = y_1 + y_2'],
        !equal ? ['Beats at a fixed point', 'f_{beat} = | f_1 − f_2 |', `${fmt(Math.abs(p.f1 - p.f2))} per second`]
          : !p.dir ? ['Interference', 'A = sqrt{A_1^2 + A_2^2 + 2 A_1 A_2 cos φ}', `A = ${fmt(A)} cm`]
            : p.A1 === p.A2 ? ['Standing wave: nodes half a wavelength apart', 'y = 2 A sin ( 2 π f t + [φ|2] ) cos ( [2 π x|λ] + [φ|2] )', `node spacing ${fmt(p.v / p.f1 / 2)} m`]
              : ['Partly standing wave', 'A_{max} = A_1 + A_2', `amplitude varies from ${fmt(Math.abs(p.A1 - p.A2))} to ${fmt(p.A1 + p.A2)} cm`],
      ],
      curves: [
        { title: 'y at x = 0, cm', x: 't (s)', from: 0, to: 8, at: t, f: u => wave(p, 0, u).y },
        { title: 'y at x = 5 m, cm', x: 't (s)', from: 0, to: 8, at: t, f: u => wave(p, 5, u).y },
      ],
    }
  },
}
