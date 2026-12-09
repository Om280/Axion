// Electrostatics, circuits, magnetism, AC, optics and the photoelectric effect.
import { ACC, BLUE, clamp, FIELD, fmt, FORCE, INK, LINE, MUTE, rad, VEL, type Control, type Lab, type P, type Shape } from './lab.ts'

// ---- point charges ----

export const COULOMB = 8.99e9
const PX = 100 // canvas units per metre

/** field (N/C, y up) and potential (V) at a canvas point, leaving out charge `skip` */
export function field(p: P, x: number, y: number, skip = 0) {
  let Ex = 0, Ey = 0, V = 0
  for (const i of [1, 2, 3]) {
    const q = p[`q${i}`] * 1e-6
    if (i === skip || !q) continue
    const dx = (x - p[`x${i}`]) / PX, dy = (p[`y${i}`] - y) / PX
    const r = Math.hypot(dx, dy)
    if (r < 0.05) continue
    Ex += (COULOMB * q * dx) / r ** 3
    Ey += (COULOMB * q * dy) / r ** 3
    V += (COULOMB * q) / r
  }
  return { Ex, Ey, E: Math.hypot(Ex, Ey), V }
}

const at = (key: string, value: number, max: number): Control => ({ key, label: key, value, min: 20, max: max - 20, hidden: true })
const charge = (i: number, value: number): Control => ({ key: `q${i}`, label: `Charge ${i}`, unit: 'µC', value, min: -5, max: 5, step: 0.5 })

export const electrostatics: Lab = {
  controls: [
    charge(1, 2), charge(2, -2), charge(3, 0),
    at('x1', 300, 800), at('y1', 250, 500), at('x2', 500, 800), at('y2', 250, 500),
    at('x3', 400, 800), at('y3', 380, 500), at('xp', 400, 800), at('yp', 150, 500),
  ],
  view(p) {
    const shapes: Shape[] = []
    for (let x = 25; x < 800; x += 50)
      for (let y = 25; y < 500; y += 50) {
        const f = field(p, x, y)
        if (!f.E) continue
        const dx = (f.Ex / f.E) * 14, dy = (-f.Ey / f.E) * 14
        shapes.push({ k: 'arrow', x1: x - dx, y1: y - dy, x2: x + dx, y2: y + dy, c: FIELD, w: 1, opacity: clamp((Math.log10(f.E) - 2.5) / 2.5, 0.12, 0.9) })
      }
    for (const i of [1, 2, 3]) {
      const q = p[`q${i}`]
      const x = p[`x${i}`], y = p[`y${i}`]
      shapes.push({ k: 'circle', x, y, r: 16, fill: q > 0 ? '#6B3A30' : q < 0 ? '#2C4470' : '#2A2D33', name: `Charge ${i}`, drag: (a, b) => ({ [`x${i}`]: a, [`y${i}`]: b }) })
      shapes.push({ k: 'text', x, y: y + 34, s: `q${'₁₂₃'[i - 1]} = ${fmt(q)}`, c: MUTE })
    }
    const f = field(p, p.xp, p.yp)
    const len = f.E ? clamp(Math.log10(f.E) * 14, 20, 80) / f.E : 0
    shapes.push({ k: 'arrow', x1: p.xp, y1: p.yp, x2: p.xp + f.Ex * len, y2: p.yp - f.Ey * len, c: ACC, w: 2.5, label: 'E' })
    shapes.push({ k: 'circle', x: p.xp, y: p.yp, r: 8, fill: INK, name: 'Test point', drag: (a, b) => ({ xp: a, yp: b }) })
    shapes.push({ k: 'text', x: p.xp - 18, y: p.yp - 10, s: 'P' })
    const on1 = field(p, p.x1, p.y1, 1)
    return {
      shapes,
      equations: [
        ['Field at P: vector sum', 'E = ∑ [k q_i|r_i^2] n_i', `n_i points from q_i to P
E = ${fmt(f.E)} N/C  (${fmt(f.Ex)}, ${fmt(f.Ey)})`],
        ['Potential at P: scalar sum', 'V = ∑ [k q_i|r_i]', `V = ${fmt(f.V)} V`],
        ['Force on charge 1', 'F_1 = q_1 E_{others}', `F₁ = ${fmt(Math.abs(p.q1) * 1e-6 * on1.E)} N`],
        ['Scale', 'k = [1|4 π ε_0]', `1 m = ${PX} units. Drag the charges and P.`],
      ],
      curves: [
        { title: 'V along the line through P, V', x: 'position (m)', from: 0, to: 8, at: p.xp / PX, f: u => clamp(field(p, u * PX, p.yp).V, -2e5, 2e5) },
        { title: 'E along the line through P, N/C', x: 'position (m)', from: 0, to: 8, at: p.xp / PX, f: u => Math.min(field(p, u * PX, p.yp).E, 4e5) },
      ],
    }
  },
}

// ---- resistors ----

/** a cell with internal resistance, R1 in series with R2 ∥ R3 */
export function circuit(p: P) {
  const Rp = (p.R2 * p.R3) / (p.R2 + p.R3)
  const I = p.emf / (p.r + p.R1 + Rp)
  const Vp = I * Rp
  return { Rp, I, V: p.emf - I * p.r, V1: I * p.R1, Vp, I2: Vp / p.R2, I3: Vp / p.R3, P: I * I * (p.R1 + Rp) }
}

const ohm = (key: string, label: string, value: number): Control => ({ key, label, unit: 'Ω', value, min: 1, max: 50, step: 1 })

export const current: Lab = {
  duration: 6,
  controls: [
    { key: 'emf', label: 'EMF ε', unit: 'V', value: 12, min: 1, max: 24, step: 0.5 },
    { key: 'r', label: 'Internal resistance r', unit: 'Ω', value: 1, min: 0, max: 10, step: 0.5 },
    ohm('R1', 'R₁', 3), ohm('R2', 'R₂', 6), ohm('R3', 'R₃', 12),
  ],
  view(p, t) {
    const c = circuit(p)
    const wire = (...pts: [number, number][]): Shape => ({ k: 'path', pts, c: MUTE })
    const box = (x: number, y: number, name: string, note: string): Shape[] => [
      { k: 'rect', x: x - 45, y: y - 15, width: 90, height: 30, fill: '#2A2D33' },
      { k: 'text', x, y: y + 5, s: name },
      { k: 'text', x, y: y - 24, s: note, c: MUTE },
    ]
    // charges drift along a branch at a speed set by its current
    const dots = (from: [number, number], to: [number, number], I: number): Shape[] => {
      const len = Math.hypot(to[0] - from[0], to[1] - from[1])
      return Array.from({ length: Math.floor(len / 40) }, (_, i) => {
        const u = ((i * 40 + t * I * 30) % len) / len
        return { k: 'circle', x: from[0] + (to[0] - from[0]) * u, y: from[1] + (to[1] - from[1]) * u, r: 3, fill: VEL, c: VEL }
      })
    }
    return {
      shapes: [
        wire([150, 400], [150, 120], [450, 120]), wire([450, 70], [450, 180], [650, 180], [650, 70], [450, 70]),
        wire([650, 120], [720, 120], [720, 400], [430, 400]), wire([370, 400], [150, 400]),
        ...dots([150, 400], [150, 120], c.I), ...dots([150, 120], [450, 120], c.I),
        ...dots([450, 70], [650, 70], c.I2), ...dots([450, 180], [650, 180], c.I3),
        ...dots([720, 120], [720, 400], c.I), ...dots([720, 400], [430, 400], c.I), ...dots([370, 400], [150, 400], c.I),
        ...box(300, 120, 'R₁', `${fmt(c.V1)} V`),
        ...box(550, 70, 'R₂', `${fmt(c.I2)} A`),
        ...box(550, 180, 'R₃', `${fmt(c.I3)} A`),
        { k: 'line', x1: 385, y1: 372, x2: 385, y2: 428, w: 2 },
        { k: 'line', x1: 415, y1: 386, x2: 415, y2: 414, w: 5 },
        { k: 'text', x: 400, y: 460, s: `ε = ${fmt(p.emf)} V,  r = ${fmt(p.r)} Ω`, c: MUTE },
        { k: 'text', x: 105, y: 265, s: `${fmt(c.I)} A`, c: VEL },
      ],
      equations: [
        ['Parallel pair', '[1|R_p] = [1|R_2] + [1|R_3]', `R_p = ${fmt(c.Rp)} Ω`],
        ['Current from the cell', 'I = [ε|r + R_1 + R_p]', `I = ${fmt(c.I)} A`],
        ['Terminal voltage', 'V = ε − I r', `V = ${fmt(c.V)} V`],
        ['Current divides', 'I_2 R_2 = I_3 R_3 = I R_p', `${fmt(c.Vp)} V across the pair`],
        ['Power to the external circuit', 'P = I^2 ( R_1 + R_p )', `P = ${fmt(c.P)} W, largest when R₁ + R_p = r`],
      ],
      curves: [
        { title: 'Power delivered, W', x: 'R₁ (Ω)', from: 1, to: 50, at: p.R1, f: u => circuit({ ...p, R1: u }).P },
        { title: 'Cell current, A', x: 'R₁ (Ω)', from: 1, to: 50, at: p.R1, f: u => circuit({ ...p, R1: u }).I },
      ],
    }
  },
}

// ---- crossed fields ----

const E_CHARGE = 1.602e-19
const PARTICLES = [
  { name: 'Proton', m: 1.673e-27, q: E_CHARGE },
  { name: 'Alpha particle', m: 6.645e-27, q: 2 * E_CHARGE },
  { name: 'Electron', m: 9.109e-31, q: -E_CHARGE },
]

/** starts along +x; B into the page, E towards −y, so the two forces oppose and v = E/B goes straight */
export function particle(p: P, time: number) {
  const s = PARTICLES[p.kind]
  const v = p.v * 1e5, w = (s.q * p.B) / s.m
  const u = (p.E * 1e3) / p.B
  const c = Math.cos(w * time), n = Math.sin(w * time)
  return {
    x: u * time + ((v - u) * n) / w, y: ((v - u) * (1 - c)) / w,
    vx: u + (v - u) * c, vy: (v - u) * n,
    v, u, w, r: Math.abs(v / w), T: (2 * Math.PI) / Math.abs(w), s,
  }
}

export const magnetism: Lab = {
  duration: 8,
  controls: [
    { key: 'kind', label: 'Particle', value: 0, options: PARTICLES.map(s => s.name) },
    { key: 'v', label: 'Speed', unit: '×10⁵ m/s', value: 2, min: 0.1, max: 10, step: 0.1 },
    { key: 'B', label: 'Magnetic field B', unit: 'T', value: 0.1, min: 0.01, max: 1, step: 0.01 },
    { key: 'E', label: 'Electric field E', unit: 'kV/m', value: 0, min: 0, max: 100, step: 1 },
  ],
  view(p, t) {
    const T = particle(p, 0).T
    const whole = 2 * T
    const now = particle(p, (t / 8) * whole)
    const path = Array.from({ length: 241 }, (_, i) => particle(p, (whole * i) / 240))
    const xs = path.map(a => a.x), ys = path.map(a => a.y)
    const wide = Math.max(...xs) - Math.min(...xs), tall = Math.max(...ys) - Math.min(...ys)
    const S = Math.min(600 / (wide || 1e-12), 340 / (tall || 1e-12))
    const mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys)) / 2
    const to = (x: number, y: number): [number, number] => [400 + (x - mx) * S, 250 - (y - my) * S]
    const [x, y] = to(now.x, now.y)
    const scale = 70 / Math.max(now.v, Math.abs(2 * now.u - now.v))
    const marks: Shape[] = []
    for (let a = 60; a < 800; a += 90) for (let b = 50; b < 500; b += 90) marks.push({ k: 'text', x: a, y: b, s: '×', c: LINE })
    // magnetic force per unit charge is v×B = (−vy, vx) B
    const q = Math.sign(now.s.q), Fm = { x: -now.vy * q, y: now.vx * q }
    return {
      shapes: [
        ...marks,
        { k: 'path', pts: path.map(a => to(a.x, a.y)), c: BLUE, dash: true },
        { k: 'circle', x, y, r: 8, fill: q > 0 ? '#6B3A30' : '#2C4470' },
        { k: 'arrow', x1: x, y1: y, x2: x + now.vx * scale, y2: y - now.vy * scale, c: VEL, label: 'v' },
        { k: 'arrow', x1: x, y1: y, x2: x + Fm.x * scale * 0.8, y2: y - Fm.y * scale * 0.8, c: FORCE, label: 'qvB' },
        ...(p.E ? [{ k: 'arrow', x1: x, y1: y, x2: x, y2: y + q * 50, c: FIELD, label: 'qE' } as Shape] : []),
        { k: 'text', x: 400, y: 490, s: `× B into the page${p.E ? ',  E downwards' : ''} · picture is ${fmt((800 / S) * 100)} cm wide`, c: MUTE },
      ],
      equations: [
        ['Lorentz force', 'F = q ( E + v × B )'],
        ['Radius of the circle (E = 0)', 'r = [m v|q B]', `r = ${fmt(now.r * 100)} cm at the launch speed`],
        ['Period, independent of speed', 'T = [2 π m|q B]', `T = ${fmt(T * 1e9)} ns`],
        ['Undeflected speed', 'v = [E|B]', `E/B = ${fmt(now.u / 1e5)} ×10⁵ m/s,  launched at ${fmt(p.v)}`],
      ],
      curves: [
        { title: 'x, cm', x: 't (ns)', from: 0, to: whole * 1e9, at: (t / 8) * whole * 1e9, f: u => particle(p, u * 1e-9).x * 100 },
        { title: 'y, cm', x: 't (ns)', from: 0, to: whole * 1e9, at: (t / 8) * whole * 1e9, f: u => particle(p, u * 1e-9).y * 100 },
      ],
    }
  },
}

// ---- series LCR ----

export function lcr(p: P, f = p.f) {
  const L = p.L / 1000, C = p.C / 1e6, w = 2 * Math.PI * f
  const XL = w * L, XC = 1 / (w * C)
  const Z = Math.hypot(p.R, XL - XC)
  const I = p.V / Z
  return { XL, XC, Z, I, phi: Math.atan2(XL - XC, p.R), f0: 1 / (2 * Math.PI * Math.sqrt(L * C)), Q: Math.sqrt(L / C) / p.R, P: (I * I * p.R) / 2 }
}

export const alternating: Lab = {
  duration: 6,
  controls: [
    { key: 'V', label: 'Peak voltage', unit: 'V', value: 100, min: 1, max: 300, step: 1 },
    { key: 'f', label: 'Frequency', unit: 'Hz', value: 50, min: 5, max: 300, step: 1 },
    { key: 'R', label: 'R', unit: 'Ω', value: 40, min: 1, max: 500, step: 1 },
    { key: 'L', label: 'L', unit: 'mH', value: 200, min: 1, max: 1000, step: 1 },
    { key: 'C', label: 'C', unit: 'µF', value: 100, min: 1, max: 1000, step: 1 },
  ],
  view(p, t) {
    const c = lcr(p)
    const th = (2 * Math.PI * t) / 3 // slowed: one cycle every three seconds
    const VR = c.I * p.R, VL = c.I * c.XL, VC = c.I * c.XC
    const S = 190 / Math.max(p.V, VL, VC, VR)
    const phasor = (v: number, angle: number, color: string, label: string): Shape =>
      ({ k: 'arrow', x1: 400, y1: 250, x2: 400 + v * S * Math.cos(angle), y2: 250 - v * S * Math.sin(angle), c: color, label, w: 2 })
    // current is the reference phasor; the source leads it by φ
    const i = th - c.phi
    return {
      shapes: [
        { k: 'circle', x: 400, y: 250, r: p.V * S, c: LINE, dash: true },
        { k: 'line', x1: 150, y1: 250, x2: 650, y2: 250, c: LINE },
        phasor(VR, i, VEL, 'V_R'),
        phasor(VL, i + Math.PI / 2, ACC, 'V_L'),
        phasor(VC, i - Math.PI / 2, FIELD, 'V_C'),
        phasor(p.V, th, INK, 'V'),
        { k: 'text', x: 400, y: 485, s: 'phasors, slowed down', c: MUTE },
      ],
      equations: [
        ['Reactances', 'X_L = ω L , X_C = [1|ω C]', `X_L = ${fmt(c.XL)} Ω,  X_C = ${fmt(c.XC)} Ω`],
        ['Impedance', 'Z = sqrt{R^2 + ( X_L − X_C )^2}', `Z = ${fmt(c.Z)} Ω,  I₀ = ${fmt(c.I)} A`],
        ['Phase of source over current', 'tan φ = [X_L − X_C|R]', `φ = ${fmt((c.phi * 180) / Math.PI)}°: current ${c.phi > 0.001 ? 'lags' : c.phi < -0.001 ? 'leads' : 'is in step'}`],
        ['Resonance', 'f_0 = [1|2 π sqrt{L C}]', `f₀ = ${fmt(c.f0)} Hz,  Q = ${fmt(c.Q)}`],
        ['Average power', 'P = [1|2] I_0^2 R', `P = ${fmt(c.P)} W`],
      ],
      curves: [
        { title: 'Peak current, A', x: 'f (Hz)', from: 5, to: 300, at: p.f, f: u => lcr(p, u).I },
        { title: 'v(t), V', x: 'phase (cycles)', from: 0, to: 2, at: t / 3, f: u => p.V * Math.sin(2 * Math.PI * u) },
        { title: 'i(t), A', x: 'phase (cycles)', from: 0, to: 2, at: t / 3, f: u => c.I * Math.sin(2 * Math.PI * u - c.phi) },
      ],
    }
  },
}

// ---- lenses and mirrors ----

const ELEMENTS = ['Convex lens', 'Concave lens', 'Concave mirror', 'Convex mirror']

/** Cartesian sign convention, light travelling left to right, lengths in cm */
export function image(p: P) {
  const lens = p.kind < 2
  const f = p.kind === 0 || p.kind === 3 ? p.f : -p.f
  const u = -p.d
  const inverse = lens ? 1 / f + 1 / u : 1 / f - 1 / u
  const v = Math.abs(inverse) < 1e-9 ? Infinity : 1 / inverse
  const m = (lens ? v : -v) / u
  const real = Number.isFinite(v) && (lens ? v > 0 : v < 0)
  return { lens, f, u, v, m, real }
}

export const rayOptics: Lab = {
  controls: [
    { key: 'kind', label: 'Element', value: 0, options: ELEMENTS },
    { key: 'f', label: 'Focal length |f|', unit: 'cm', value: 20, min: 5, max: 40, step: 1 },
    { key: 'd', label: 'Object distance', unit: 'cm', value: 50, min: 2, max: 90, step: 1 },
    { key: 'h', label: 'Object height', unit: 'cm', value: 10, min: 2, max: 25, step: 1 },
  ],
  view(p) {
    const o = image(p)
    const S = 4
    const tip = { x: 400 - p.d * S, y: 250 - p.h * S }
    const side = o.lens ? 1 : -1
    const I = Number.isFinite(o.v) ? { x: 400 + o.v * S, y: 250 - o.m * p.h * S } : null
    const ray = (hit: { x: number; y: number }, color: string): Shape[] => {
      // outgoing rays line up with the image; with the image at infinity they follow the ray through the centre
      let dx = I ? I.x - hit.x : side * (400 - tip.x), dy = I ? I.y - hit.y : 250 - tip.y
      if (Math.sign(dx) !== side) { dx = -dx; dy = -dy }
      const k = 900 / Math.hypot(dx, dy)
      return [
        { k: 'line', x1: tip.x, y1: tip.y, x2: hit.x, y2: hit.y, c: color },
        { k: 'arrow', x1: hit.x, y1: hit.y, x2: hit.x + dx * k, y2: hit.y + dy * k, c: color },
        ...(I && !o.real ? [{ k: 'line', x1: hit.x, y1: hit.y, x2: I.x, y2: I.y, c: color, dash: true } as Shape] : []),
      ]
    }
    const element: Shape[] = o.lens
      ? [{ k: 'path', c: BLUE, w: 2, pts: p.kind === 0
          ? [[400, 70], [414, 160], [418, 250], [414, 340], [400, 430], [386, 340], [382, 250], [386, 160], [400, 70]]
          : [[385, 70], [415, 70], [404, 250], [415, 430], [385, 430], [396, 250], [385, 70]] }]
      : [{ k: 'path', c: BLUE, w: 3, pts: Array.from({ length: 21 }, (_, i) => { const y = -180 + i * 18; return [400 + (p.kind === 2 ? -1 : 1) * (y / 180) ** 2 * 26, 250 + y] }) }]
    const dot = (x: number, label: string): Shape[] => [{ k: 'circle', x, y: 250, r: 3, fill: MUTE, c: MUTE }, { k: 'text', x, y: 274, s: label, c: MUTE }]
    return {
      shapes: [
        { k: 'line', x1: 0, y1: 250, x2: 800, y2: 250, c: LINE },
        ...element,
        ...(o.lens ? [...dot(400 - p.f * S, 'F'), ...dot(400 + p.f * S, 'F')] : [...dot(400 + o.f * S, 'F'), ...dot(400 + 2 * o.f * S, 'C')]),
        ...ray({ x: 400, y: tip.y }, FIELD),
        ...ray({ x: 400, y: 250 }, ACC),
        { k: 'arrow', x1: tip.x, y1: 250, x2: tip.x, y2: tip.y, c: INK, w: 3 },
        { k: 'circle', x: tip.x, y: tip.y, r: 7, fill: INK, name: 'Object tip', drag: (x, y) => ({ d: Math.round((400 - x) / S), h: Math.round((250 - y) / S) }) },
        ...(I ? [{ k: 'arrow', x1: I.x, y1: 250, x2: I.x, y2: I.y, c: VEL, w: 3, dash: !o.real } as Shape] : []),
      ],
      equations: [
        [o.lens ? 'Thin lens' : 'Mirror', o.lens ? '[1|v] − [1|u] = [1|f]' : '[1|v] + [1|u] = [1|f]', `u = ${fmt(o.u)} cm,  f = ${fmt(o.f)} cm`],
        ['Image distance', o.lens ? 'v = [u f|u + f]' : 'v = [u f|u − f]', `v = ${fmt(o.v)} cm`],
        ['Magnification', o.lens ? 'm = [v|u]' : 'm = − [v|u]', `m = ${fmt(o.m)}`],
        ['Image', 'h_i = m h_o', I ? `${o.real ? 'real' : 'virtual'}, ${o.m < 0 ? 'inverted' : 'upright'}, ${Math.abs(o.m) > 1.001 ? 'enlarged' : Math.abs(o.m) < 0.999 ? 'diminished' : 'same size'}` : 'at infinity'],
      ],
      curves: [
        { title: 'Image distance v, cm', x: 'object distance (cm)', from: 2, to: 90, at: p.d, f: u => clamp(image({ ...p, d: u }).v, -150, 150) },
        { title: 'Magnification', x: 'object distance (cm)', from: 2, to: 90, at: p.d, f: u => clamp(image({ ...p, d: u }).m, -8, 8) },
      ],
    }
  },
}

// ---- double slit ----

export const SLAB_MU = 1.5

/** y in mm on the screen; intensity as a fraction of the central maximum */
export function slit(p: P, y: number) {
  const lambda = p.lambda * 1e-9, d = p.d * 1e-3
  const path = (d * y * 1e-3) / p.D - (SLAB_MU - 1) * p.t * 1e-6
  return {
    I: Math.cos((Math.PI * path) / lambda) ** 2,
    beta: ((lambda * p.D) / d) * 1000,
    shift: (((SLAB_MU - 1) * p.t * 1e-6 * p.D) / d) * 1000,
  }
}

const tint = (nm: number) => `hsl(${clamp(270 - ((nm - 400) / 300) * 270, 0, 270)} 90% 65%)`

export const waveOptics: Lab = {
  controls: [
    { key: 'lambda', label: 'Wavelength λ', unit: 'nm', value: 600, min: 400, max: 700, step: 5 },
    { key: 'd', label: 'Slit separation d', unit: 'mm', value: 0.5, min: 0.2, max: 1, step: 0.05 },
    { key: 'D', label: 'Screen distance D', unit: 'm', value: 1, min: 0.5, max: 3, step: 0.1 },
    { key: 't', label: `Slab on one slit (μ = ${SLAB_MU})`, unit: 'µm', value: 0, min: 0, max: 5, step: 0.1 },
  ],
  view(p) {
    const color = tint(p.lambda)
    const c = slit(p, 0)
    const bands: Shape[] = Array.from({ length: 400 }, (_, i) => {
      const I = slit(p, 10 - i / 20).I
      return { k: 'rect', x: 620, y: 50 + i, width: 120, height: 1, c: 'none', fill: `color-mix(in srgb, ${color} ${Math.round(I * 100)}%, #101114)` }
    })
    const py = (mm: number) => 250 - mm * 20
    return {
      shapes: [
        ...bands,
        { k: 'line', x1: 160, y1: 50, x2: 160, y2: 228 }, { k: 'line', x1: 160, y1: 236, x2: 160, y2: 264 }, { k: 'line', x1: 160, y1: 272, x2: 160, y2: 450 },
        ...(p.t ? [{ k: 'rect', x: 164, y: 220, width: 6 + p.t * 3, height: 24, fill: '#2A2D33', c: BLUE } as Shape] : []),
        { k: 'line', x1: 160, y1: 232, x2: 620, y2: py(c.shift), c: color, dash: true },
        { k: 'line', x1: 160, y1: 268, x2: 620, y2: py(c.shift), c: color, dash: true },
        { k: 'line', x1: 160, y1: 250, x2: 620, y2: 250, c: LINE },
        { k: 'text', x: 130, y: 255, s: 'd', c: MUTE },
        { k: 'text', x: 390, y: 474, s: 'D', c: MUTE },
        { k: 'text', x: 680, y: 474, s: '20 mm of screen', c: MUTE },
      ],
      equations: [
        ['Path difference', 'Δ = [d y|D] − ( μ − 1 ) t', 'valid for y much smaller than D'],
        ['Fringe width', 'β = [λ D|d]', `β = ${fmt(c.beta)} mm`],
        ['Intensity', 'I = I_0 cos^2 [π Δ|λ]'],
        ['Shift of the central fringe', 'y_0 = [( μ − 1 ) t D|d]', `y₀ = ${fmt(c.shift)} mm, towards the covered slit`],
      ],
      curves: [{ title: 'Intensity ÷ maximum', x: 'y (mm)', from: -5, to: 5, f: u => slit(p, u).I }],
    }
  },
}

// ---- photoelectric effect ----

const METALS = [
  { name: 'Caesium', phi: 2.14 },
  { name: 'Sodium', phi: 2.28 },
  { name: 'Zinc', phi: 4.3 },
  { name: 'Platinum', phi: 5.65 },
]
export const HC = 1239.84 // eV·nm
const H_EV = 4.1357e-15

export function photo(p: P) {
  const phi = METALS[p.metal].phi
  const E = HC / p.lambda
  const f = 2.998e17 / p.lambda
  return { phi, E, f, f0: phi / H_EV, lambda0: HC / phi, K: Math.max(0, E - phi), emits: E > phi }
}

export const modern: Lab = {
  duration: 8,
  controls: [
    { key: 'metal', label: 'Metal', value: 1, options: METALS.map(m => m.name) },
    { key: 'lambda', label: 'Wavelength', unit: 'nm', value: 400, min: 100, max: 700, step: 5 },
    { key: 'N', label: 'Intensity', unit: '%', value: 50, min: 10, max: 100, step: 10 },
  ],
  view(p, t) {
    const c = photo(p)
    const color = p.lambda < 400 ? '#B9A6FF' : tint(p.lambda)
    const count = p.N / 10
    const photons: Shape[] = Array.from({ length: count }, (_, i) => {
      const u = (t * 0.6 + i / count) % 1
      return { k: 'circle', x: 120 + u * 130, y: 60 + u * 220 + (i % 3) * 30, r: 4, fill: color, c: color }
    })
    // fastest electrons only; slower ones come out with every speed below this
    const electrons: Shape[] = c.emits ? Array.from({ length: count }, (_, i) => {
      const u = (t * 0.2 * Math.sqrt(c.K + 0.05) + i / count) % 1
      return { k: 'circle', x: 262 + u * 370, y: 200 + (i % 5) * 38, r: 4, fill: VEL, c: VEL }
    }) : []
    return {
      shapes: [
        { k: 'rect', x: 240, y: 150, width: 18, height: 220, fill: '#5A5F69' },
        { k: 'rect', x: 636, y: 150, width: 18, height: 220, fill: '#5A5F69' },
        ...photons, ...electrons,
        { k: 'text', x: 250, y: 400, s: METALS[p.metal].name, c: MUTE },
        { k: 'text', x: 645, y: 400, s: 'collector', c: MUTE },
        { k: 'text', x: 400, y: 60, s: c.emits ? 'Electrons are emitted' : 'No emission: photons too weak, at any intensity', c: c.emits ? INK : FORCE },
      ],
      equations: [
        ['Photon energy', 'E = h ν = [h c|λ]', `E = ${fmt(c.E)} eV,  ν = ${fmt(c.f / 1e14)} ×10¹⁴ Hz`],
        ['Threshold', 'λ_0 = [h c|φ]', `φ = ${fmt(c.phi)} eV,  λ₀ = ${fmt(c.lambda0)} nm`],
        ['Einstein’s equation', 'K_{max} = h ν − φ', c.emits ? `K_max = ${fmt(c.K)} eV` : 'no electrons'],
        ['Stopping potential', 'e V_0 = K_{max}', `V₀ = ${fmt(c.K)} V, unchanged by intensity`],
      ],
      curves: [
        { title: 'Stopping potential, V', x: 'ν (×10¹⁴ Hz)', from: 0, to: 30, at: c.f / 1e14, f: u => Math.max(0, H_EV * u * 1e14 - c.phi) },
        { title: 'Max kinetic energy, eV', x: 'λ (nm)', from: 100, to: 700, at: p.lambda, f: u => Math.max(0, HC / u - c.phi) },
      ],
    }
  },
}
