// Rigid bodies, gravity of spheres and pairs, and fluids at rest or in slow flow.

import {
  ACC, arrow, BLUE, circle, clamp, FIELD, fmt, FORCE, G, INK, line, LINE, MUTE, path, pick, rad, rect, slider, text,
  trail, VEL, type Lab, type P, type Shape,
} from './lab.ts'

// ---- centre of mass ----

export function centre(p: P) {
  const m = [p.m1, p.m2, p.m3]
  const M = m[0] + m[1] + m[2]
  const x = (p.m1 * p.x1 + p.m2 * p.x2 + p.m3 * p.x3) / M
  const y = (p.m1 * p.y1 + p.m2 * p.y2 + p.m3 * p.y3) / M
  const I = m.reduce((s, mi, i) => s + mi * ((p[`x${i + 1}`] - x) ** 2 + (p[`y${i + 1}`] - y) ** 2), 0)
  return { M, x, y, I }
}

const O: [number, number] = [120, 430], U = 60 // pixels per metre
const hidden = (key: string, value: number, min: number, max: number) => ({ key, label: key, value, min, max, step: 0.1, hidden: true })

export const comLab: Lab = {
  controls: [
    slider('m1', 'Mass 1 (drag it)', 2, 0.5, 10, 0.5, 'kg'),
    slider('m2', 'Mass 2', 3, 0.5, 10, 0.5, 'kg'),
    slider('m3', 'Mass 3', 5, 0.5, 10, 0.5, 'kg'),
    hidden('x1', 1, 0, 10), hidden('y1', 1, 0, 6), hidden('x2', 7, 0, 10), hidden('y2', 2, 0, 6), hidden('x3', 4, 0, 10), hidden('y3', 5, 0, 6),
  ],
  view(p) {
    const c = centre(p)
    const at = (x: number, y: number): [number, number] => [O[0] + x * U, O[1] - y * U]
    const shapes: Shape[] = [arrow(O[0], O[1], 760, O[1], MUTE, 'x'), arrow(O[0], O[1], O[0], 40, MUTE, 'y')]
    const [cx, cy] = at(c.x, c.y)
    for (const i of [1, 2, 3]) {
      const [x, y] = at(p[`x${i}`], p[`y${i}`])
      shapes.push(line(cx, cy, x, y, LINE, { dash: true }))
      shapes.push({
        k: 'circle', x, y, r: 8 + 5 * Math.cbrt(p[`m${i}`]), fill: '#2A3445', c: BLUE, name: `Mass ${i}`,
        drag: (px, py) => ({ [`x${i}`]: clamp((px - O[0]) / U, 0, 10), [`y${i}`]: clamp((O[1] - py) / U, 0, 6) }),
      })
      shapes.push(text(x, y + 4, `m${i}`))
    }
    shapes.push(circle(cx, cy, 6, ACC, ACC), text(cx, cy - 14, `centre of mass (${fmt(c.x)}, ${fmt(c.y)}) m`, ACC))
    return {
      shapes,
      equations: [
        ['Centre of mass', 'x_{cm} = [Σ m_i x_i|Σ m_i]', `x = ${fmt(c.x)} m,  y = ${fmt(c.y)} m`],
        ['Moment of the masses about it', 'Σ m_i ( r_i − r_{cm} ) = 0', 'that is what makes it the balance point'],
        ['Inertia about an axis through it', 'I_{cm} = Σ m_i d_i^2', `I = ${fmt(c.I)} kg m²,  M = ${fmt(c.M)} kg`],
        ['Motion of the centre', 'F_{ext} = M a_{cm}', 'internal forces never move it'],
      ],
      curves: [{ title: 'Inertia about a parallel axis at distance d, kg m²', x: 'd (m)', from: 0, to: 5, at: 0, f: d => c.I + c.M * d * d }],
    }
  },
}

// ---- moment of inertia ----

type Body = { name: string; formula: string; k: number; planar?: [string, number] }
export const BODIES: Body[] = [
  { name: 'Rod, about its middle', formula: 'I_{cm} = [M L^2|12]', k: 1 / 12 },
  { name: 'Ring', formula: 'I_{cm} = M R^2', k: 1, planar: ['a diameter', 1 / 2] },
  { name: 'Disc', formula: 'I_{cm} = [M R^2|2]', k: 1 / 2, planar: ['a diameter', 1 / 4] },
  { name: 'Square plate (side L)', formula: 'I_{cm} = [M L^2|6]', k: 1 / 6, planar: ['a mid-line', 1 / 12] },
  { name: 'Solid sphere', formula: 'I_{cm} = [2 M R^2|5]', k: 2 / 5 },
  { name: 'Hollow sphere', formula: 'I_{cm} = [2 M R^2|3]', k: 2 / 3 },
]

export function inertia(p: P) {
  const body = BODIES[p.body]
  const Icm = body.k * p.M * p.size ** 2
  const I = Icm + p.M * p.d ** 2
  return { body, Icm, I, gyration: Math.sqrt(I / p.M), alpha: p.torque / I }
}

export const inertiaLab: Lab = {
  duration: 5,
  controls: [
    pick('body', 'Body', BODIES.map(b => b.name), 2),
    slider('M', 'Mass', 4, 0.5, 20, 0.5, 'kg'),
    slider('size', 'Radius or length', 1, 0.2, 2, 0.1, 'm'),
    slider('d', 'Axis offset from centre', 0.5, 0, 2, 0.1, 'm'),
    slider('torque', 'Torque applied', 2, 0, 20, 0.5, 'N m'),
  ],
  view(p, t) {
    const c = inertia(p)
    const angle = 0.5 * c.alpha * t * t
    const S = 70, ax = 400, ay = 250
    // the axis stays put; the body's centre goes round it
    const cx = ax + p.d * S * Math.cos(angle), cy = ay - p.d * S * Math.sin(angle)
    const r = p.size * S
    const turn = (x: number, y: number): [number, number] => [cx + x * Math.cos(angle) - y * Math.sin(angle), cy - x * Math.sin(angle) - y * Math.cos(angle)]
    const shapes: Shape[] = []
    if (p.body === 0) shapes.push(path([turn(-r / 2, 0), turn(r / 2, 0)], BLUE, { w: 10 }))
    else if (p.body === 3) shapes.push(path([turn(-r / 2, -r / 2), turn(r / 2, -r / 2), turn(r / 2, r / 2), turn(-r / 2, r / 2), turn(-r / 2, -r / 2)], BLUE, { fill: '#2A3445' }))
    else {
      shapes.push(circle(cx, cy, r, p.body === 2 || p.body === 4 ? '#2A3445' : 'none', BLUE))
      shapes.push(path([turn(0, 0), turn(r, 0)], BLUE))
    }
    shapes.push(circle(cx, cy, 3, INK), line(ax, ay, cx, cy, MUTE, { dash: true }), circle(ax, ay, 6, ACC, ACC), text(ax, ay + 24, 'axis (out of the page)', ACC))
    return {
      shapes,
      equations: [
        ['About the centre', c.body.formula, `I_cm = ${fmt(c.Icm)} kg m²`],
        ['Parallel axis theorem', 'I = I_{cm} + M d^2', `I = ${fmt(c.I)} kg m²`],
        ['Radius of gyration', 'k = sqrt{[I|M]}', `k = ${fmt(c.gyration)} m`],
        c.body.planar
          ? ['Perpendicular axis theorem (flat body)', 'I_z = I_x + I_y', `about ${c.body.planar[0]}: ${fmt(c.body.planar[1] * p.M * p.size ** 2)} kg m²`]
          : ['Perpendicular axis theorem', 'I_z = I_x + I_y', 'holds for flat bodies only, so not used here'],
        ['Rotation under a torque', 'α = [τ|I]', `α = ${fmt(c.alpha)} rad/s²,  ω = ${fmt(c.alpha * t)} rad/s`],
      ],
      curves: [
        { title: 'Inertia, kg m²', x: 'axis offset (m)', from: 0, to: 2, at: p.d, f: d => c.Icm + p.M * d * d },
        { title: 'Angle turned, rad', x: 'time (s)', from: 0, to: 5, at: t, f: u => 0.5 * c.alpha * u * u },
      ],
    }
  },
}

// ---- metre scale ----

const TILT = rad(12)
export function balance(p: P) {
  // distances in metres from the pivot, positive to the right
  const loads = [[p.m1 / 1000, (p.x1 - p.pivot) / 100], [p.m2 / 1000, (p.x2 - p.pivot) / 100], [p.ms / 1000, (50 - p.pivot) / 100]]
  const torque = -G * loads.reduce((s, [m, d]) => s + m * d, 0) // anticlockwise positive
  const I = loads.reduce((s, [m, d]) => s + m * d * d, 0) + (p.ms / 1000) / 12
  const level = Math.abs(torque) < 5e-4
  // mass at x2 that would balance the others
  const need = p.x2 === p.pivot ? NaN : -(p.m1 * (p.x1 - p.pivot) + p.ms * (50 - p.pivot)) / (p.x2 - p.pivot)
  return { torque, I, level, need }
}

/** tilt after t seconds: swings until the lower end rests on the table */
export function tilt(p: P, t: number) {
  const b = balance(p)
  if (b.level) return 0
  return Math.sign(b.torque) * Math.min(TILT, 0.5 * Math.abs(b.torque / b.I) * t * t)
}

export const balanceLab: Lab = {
  duration: 2,
  controls: [
    slider('pivot', 'Pivot at', 50, 20, 80, 1, 'cm'),
    slider('x1', 'Load 1 at', 20, 0, 100, 1, 'cm'),
    slider('m1', 'Load 1 mass', 100, 0, 500, 10, 'g'),
    slider('x2', 'Load 2 at', 70, 0, 100, 1, 'cm'),
    slider('m2', 'Load 2 mass', 150, 0, 500, 10, 'g'),
    slider('ms', 'Mass of the scale', 100, 50, 200, 10, 'g'),
  ],
  view(p, t) {
    const b = balance(p)
    const angle = tilt(p, t)
    const px = 100 + p.pivot * 6, py = 230
    const on = (cm: number): [number, number] => [px + (cm - p.pivot) * 6 * Math.cos(angle), py - (cm - p.pivot) * 6 * Math.sin(angle)]
    const shapes: Shape[] = [
      path([[px, py], [px - 18, py + 60], [px + 18, py + 60], [px, py]], MUTE, { fill: '#2A2D33' }),
      line(60, py + 60, 740, py + 60, LINE),
      path([on(0), on(100)], BLUE, { w: 8 }),
    ]
    for (const cm of [0, 25, 50, 75, 100]) { const [x, y] = on(cm); shapes.push(text(x, y - 12, `${cm}`, MUTE)) }
    for (const [cm, m, name] of [[p.x1, p.m1, 'm1'], [p.x2, p.m2, 'm2']] as const) {
      const [x, y] = on(cm)
      shapes.push(arrow(x, y, x, y + 20 + m / 4, FORCE, `${name} g`))
    }
    const [mx, my] = on(50)
    shapes.push(arrow(mx, my, mx, my + 75 + p.ms / 4, MUTE, 'Mg'))
    shapes.push(text(400, 60, b.level ? 'Balanced' : b.torque > 0 ? 'Left side goes down' : 'Right side goes down', b.level ? VEL : ACC))
    return {
      shapes,
      equations: [
        ['Principle of moments', 'Σ τ = 0', `net torque ${fmt(b.torque)} N m (anticlockwise positive)`],
        ['Torque of a weight', 'τ = m g d', `d is measured from the pivot at ${p.pivot} cm`],
        ['Load 2 needed to balance', 'm_2 = [m_1 d_1 + M d_s|d_2]', b.need >= 0 ? `${fmt(b.need)} g at ${p.x2} cm` : 'impossible at this position'],
        ['Equilibrium of a rigid body', 'Σ F = 0 , Σ τ = 0', `support pushes up with ${fmt(((p.m1 + p.m2 + p.ms) / 1000) * G)} N when level`],
      ],
      curves: [{ title: 'Net torque, N m', x: 'load 2 position (cm)', from: 0, to: 100, at: p.x2, f: x => balance({ ...p, x2: x }).torque }],
    }
  },
}

// ---- angular momentum ----

export function spin(p: P, t: number) {
  // two hand weights drawn in from r1 to r2 over the middle of the run
  const s = clamp((t - 1) / 2, 0, 1)
  const r = p.r1 + (p.r2 - p.r1) * s * s * (3 - 2 * s)
  const I = (x: number) => p.I0 + 2 * p.m * x * x
  const L = I(p.r1) * p.w
  return { r, I: I(r), w: L / I(r), L, K: (L * L) / (2 * I(r)), K1: (L * L) / (2 * I(p.r1)), K2: (L * L) / (2 * I(p.r2)) }
}

/** angle turned by time t */
function turned(p: P, t: number) {
  let a = 0
  const n = 200
  for (let i = 0; i < n; i++) a += spin(p, ((i + 0.5) * t) / n).w * (t / n)
  return a
}

export const angularLab: Lab = {
  duration: 6,
  controls: [
    slider('I0', 'Inertia of person and stool', 2, 1, 8, 0.5, 'kg m²'),
    slider('m', 'Each hand weight', 3, 0.5, 6, 0.5, 'kg'),
    slider('r1', 'Arms start at', 0.9, 0.2, 1, 0.05, 'm'),
    slider('r2', 'Arms end at', 0.2, 0.2, 1, 0.05, 'm'),
    slider('w', 'Initial spin', 2, 0.5, 5, 0.5, 'rad/s'),
  ],
  view(p, t) {
    const c = spin(p, t)
    const a = turned(p, t)
    const dx = Math.cos(a) * c.r * 180, dy = -Math.sin(a) * c.r * 180
    return {
      shapes: [
        circle(400, 250, 200, 'none', LINE),
        line(400 - dx, 250 - dy, 400 + dx, 250 + dy, MUTE, { w: 5 }),
        circle(400, 250, 30, '#2A2D33', INK),
        circle(400 + dx, 250 + dy, 8 + p.m * 2, '#2A3445', BLUE),
        circle(400 - dx, 250 - dy, 8 + p.m * 2, '#2A3445', BLUE),
        text(400, 30, 'seen from above', MUTE),
        text(400, 480, `ω = ${fmt(c.w)} rad/s`, VEL),
      ],
      equations: [
        ['No external torque', 'L = I ω = constant', `L = ${fmt(c.L)} kg m²/s`],
        ['Inertia now', 'I = I_0 + 2 m r^2', `I = ${fmt(c.I)} kg m² at r = ${fmt(c.r)} m`],
        ['Kinetic energy', 'K = [L^2|2 I]', `K = ${fmt(c.K)} J`],
        ['Where the extra energy comes from', 'W = K_2 − K_1', `${fmt(c.K2 - c.K1)} J of work by the arms`],
      ],
      curves: [
        { title: 'Spin, rad/s', x: 'time (s)', from: 0, to: 6, at: t, f: u => spin(p, u).w },
        { title: 'Kinetic energy, J', x: 'time (s)', from: 0, to: 6, at: t, f: u => spin(p, u).K },
      ],
    }
  },
}

// ---- slide or topple ----

export function topple(p: P) {
  const slide = p.mu * p.m * G
  const tip = (p.m * G * p.b) / 2 / p.h
  const F = p.F
  const first = Math.min(slide, tip)
  return { slide, tip, moves: F > first + 1e-9, mode: F <= first + 1e-9 ? 'stays at rest' : slide < tip ? 'slides' : 'topples' }
}

export const toppleLab: Lab = {
  controls: [
    slider('m', 'Mass of block', 5, 1, 20, 1, 'kg'),
    slider('b', 'Width', 0.4, 0.1, 1, 0.05, 'm'),
    slider('H', 'Height', 1, 0.2, 1.5, 0.05, 'm'),
    slider('h', 'Push applied at height', 0.8, 0.05, 1.5, 0.05, 'm'),
    slider('mu', 'Friction coefficient', 0.5, 0, 1.2, 0.05),
    slider('F', 'Push', 10, 0, 150, 1, 'N'),
  ],
  view(p) {
    const q = { ...p, h: Math.min(p.h, p.H) }
    const c = topple(q)
    const S = 220, x = 340, floor = 430
    const w = p.b * S, H = p.H * S, y = floor - q.h * S
    const angle = c.mode === 'topples' ? rad(20) : 0
    const shift = c.mode === 'slides' ? 60 : 0
    // tipping turns the block about its far bottom edge
    const pivot: [number, number] = [x + w + shift, floor]
    const turn = (px: number, py: number): [number, number] => {
      const dx = px - pivot[0], dy = py - pivot[1]
      return [pivot[0] + dx * Math.cos(angle) - dy * Math.sin(angle), pivot[1] + dx * Math.sin(angle) + dy * Math.cos(angle)]
    }
    const corners: [number, number][] = [[x + shift, floor], [x + w + shift, floor], [x + w + shift, floor - H], [x + shift, floor - H], [x + shift, floor]]
    const [fx, fy] = turn(x + shift, y)
    const [cx, cy] = turn(x + w / 2 + shift, floor - H / 2)
    return {
      shapes: [
        line(80, floor, 740, floor, LINE, { w: 2 }),
        path(corners.map(([a, b]) => turn(a, b)), BLUE, { fill: '#2A3445' }),
        arrow(fx - 30 - p.F, fy, fx, fy, FORCE, 'F'),
        arrow(cx, cy, cx, cy + 60, MUTE, 'mg'),
        text(400, 40, `The block ${c.mode}`, c.moves ? ACC : VEL),
      ],
      equations: [
        ['Sliding starts at', 'F_s = μ m g', `${fmt(c.slide)} N`],
        ['Tipping starts at', 'F_t = [m g b|2 h]', `${fmt(c.tip)} N, about the far edge, h = ${fmt(q.h)} m`],
        ['Topples before sliding if', 'μ > [b|2 h]', `μ = ${p.mu},  b/2h = ${fmt(p.b / (2 * q.h))}`],
        ['On a slope instead', 'tan θ > [b|H]', `this block tips past ${fmt((Math.atan(p.b / p.H) * 180) / Math.PI)}° if it does not slide first`],
      ],
      curves: [
        { title: 'Force to tip it, N', x: 'push height (m)', from: 0.05, to: p.H, at: q.h, f: h => (p.m * G * p.b) / 2 / h },
        { title: 'Force to slide it, N', x: 'friction coefficient', from: 0, to: 1.2, at: p.mu, f: mu => mu * p.m * G },
      ],
    }
  },
}

// ---- gravity of a sphere ----

export function sphere(shell: boolean, x: number) {
  // field in units of GM/R², potential in units of GM/R, x = r/R
  if (x >= 1) return { g: 1 / (x * x), V: -1 / x }
  return shell ? { g: 0, V: -1 } : { g: x, V: -(3 - x * x) / 2 }
}

const RE = 6400 // km

export const sphereLab: Lab = {
  controls: [pick('shell', 'Body', ['Solid sphere (like a planet)', 'Thin shell']), slider('x', 'Distance from centre', 1.5, 0, 3, 0.05, 'R')],
  view(p) {
    const shell = p.shell === 1
    const c = sphere(shell, p.x)
    const cx = 220, cy = 250, R = 130
    const px = cx + p.x * R
    return {
      shapes: [
        circle(cx, cy, R, shell ? 'none' : '#2A2D33', MUTE),
        line(cx, cy, 760, cy, LINE, { dash: true }),
        { k: 'circle', x: px, y: cy, r: 8, fill: INK, name: 'Field point', drag: x => ({ x: clamp((x - cx) / R, 0, 3) }) },
        ...(c.g > 0.01 ? [arrow(px, cy, px - c.g * 110, cy, FIELD, 'g')] : [text(px, cy - 20, 'g = 0', FIELD)]),
        text(cx, cy + R + 24, 'radius R', MUTE),
      ],
      equations: [
        ['Outside', 'g = [G M|r^2] , V = − [G M|r]', 'the whole mass acts as if at the centre'],
        shell
          ? ['Inside a shell', 'g = 0 , V = − [G M|R]', 'no field anywhere inside']
          : ['Inside a solid sphere', 'g = [G M r|R^3]', 'only the mass nearer the centre pulls'],
        ['Here', 'g(r) , V(r)', `g = ${fmt(c.g)} g_surface,  V = ${fmt(c.V)} GM/R`],
        ['Above the Earth by h', 'g_h = [g|{( 1 + h / R )}^2]', p.x >= 1 ? `h = ${fmt((p.x - 1) * RE)} km: ${fmt(G * c.g)} m/s²` : 'move outside the sphere to use'],
        ['Below the surface by d', 'g_d = g ( 1 − [d|R] )', !shell && p.x < 1 ? `d = ${fmt((1 - p.x) * RE)} km: ${fmt(G * c.g)} m/s²` : 'uniform density, inside only'],
      ],
      curves: [
        { title: 'Field g ÷ surface value', x: 'r / R', from: 0, to: 3, at: p.x, f: x => sphere(shell, x).g },
        { title: 'Potential ÷ GM/R', x: 'r / R', from: 0, to: 3, at: p.x, f: x => sphere(shell, x).V },
      ],
    }
  },
}

// ---- binary stars ----

const SUN = 1.989e30, AU = 1.496e11, BIGG = 6.674e-11

export function binary(p: P) {
  const m1 = p.m1 * SUN, m2 = p.m2 * SUN, d = p.d * AU
  const w = Math.sqrt((BIGG * (m1 + m2)) / d ** 3)
  return { w, T: (2 * Math.PI) / w, r1: (p.d * p.m2) / (p.m1 + p.m2), r2: (p.d * p.m1) / (p.m1 + p.m2), F: (BIGG * m1 * m2) / d ** 2 }
}

export const binaryLab: Lab = {
  duration: 8,
  controls: [
    slider('m1', 'Star 1 mass', 3, 0.5, 10, 0.5, 'Suns'),
    slider('m2', 'Star 2 mass', 1, 0.5, 10, 0.5, 'Suns'),
    slider('d', 'Separation', 2, 0.5, 5, 0.1, 'AU'),
  ],
  view(p, t) {
    const c = binary(p)
    const a = (t / 8) * 2 * Math.PI // one revolution per run
    const S = 190 / Math.max(c.r1, c.r2)
    const at = (r: number, angle: number): [number, number] => [400 + r * S * Math.cos(angle), 250 - r * S * Math.sin(angle)]
    const [x1, y1] = at(c.r1, a), [x2, y2] = at(c.r2, a + Math.PI)
    return {
      shapes: [
        path(trail(0, 2 * Math.PI, 80, u => at(c.r1, u)), BLUE, { dash: true }),
        path(trail(0, 2 * Math.PI, 80, u => at(c.r2, u)), ACC, { dash: true }),
        line(x1, y1, x2, y2, LINE),
        circle(x1, y1, 8 + 5 * Math.cbrt(p.m1), '#2A3445', BLUE),
        circle(x2, y2, 8 + 5 * Math.cbrt(p.m2), '#4A3F22', ACC),
        circle(400, 250, 4, INK),
        text(400, 275, 'centre of mass', MUTE),
        arrow(x1, y1, x1 - 55 * Math.sin(a), y1 - 55 * Math.cos(a), VEL, 'v_1'),
        arrow(x2, y2, x2 + 55 * Math.sin(a), y2 + 55 * Math.cos(a), VEL, 'v_2'),
      ],
      equations: [
        ['Both circle the centre of mass', 'm_1 r_1 = m_2 r_2', `r₁ = ${fmt(c.r1)} AU,  r₂ = ${fmt(c.r2)} AU`],
        ['Same angular speed', 'ω = sqrt{[G ( m_1 + m_2 )|d^3]}', `ω = ${fmt(c.w)} rad/s`],
        ['Period', 'T = [2 π|ω]', `${fmt(c.T / 86400)} days`],
        ['Gravity supplies each circle', '[G m_1 m_2|d^2] = m_1 ω^2 r_1', `F = ${fmt(c.F)} N`],
      ],
      curves: [{ title: 'Period, days', x: 'separation (AU)', from: 0.5, to: 5, at: p.d, f: d => binary({ ...p, d }).T / 86400 }],
    }
  },
}

// ---- pressure and Pascal's law ----

const P0 = 101325

export function lift(p: P) {
  const F2 = (p.F1 * p.A2) / p.A1
  const gauge = p.rho * G * p.h
  return { F2, press: p.F1 / (p.A1 * 1e-4), gauge, absolute: P0 + gauge }
}

export const pascalLab: Lab = {
  controls: [
    slider('F1', 'Force on small piston', 100, 10, 500, 10, 'N'),
    slider('A1', 'Small piston area', 10, 5, 50, 5, 'cm²'),
    slider('A2', 'Large piston area', 200, 50, 500, 10, 'cm²'),
    slider('rho', 'Liquid density', 1000, 700, 13600, 100, 'kg/m³'),
    slider('h', 'Depth of the gauge', 2, 0, 10, 0.5, 'm'),
  ],
  view(p) {
    const c = lift(p)
    const w1 = 30 + p.A1, w2 = 80 + p.A2 / 3
    const top = 220, bottom = 380
    return {
      shapes: [
        rect(160, top, w1, bottom - top, '#1F3A44', FIELD),
        rect(640 - w2, top, w2, bottom - top, '#1F3A44', FIELD),
        rect(160, bottom - 40, 480, 40, '#1F3A44', FIELD),
        rect(160, top - 14, w1, 14, '#2A2D33', INK),
        rect(640 - w2, top - 14, w2, 14, '#2A2D33', INK),
        arrow(160 + w1 / 2, top - 80, 160 + w1 / 2, top - 16, FORCE, 'F_1'),
        arrow(640 - w2 / 2, top - 16, 640 - w2 / 2, top - 90 - Math.min(80, c.F2 / 100), FORCE, 'F_2'),
        text(400, 410, `gauge at depth ${p.h} m reads ${fmt(c.gauge / 1000)} kPa`, MUTE),
      ],
      equations: [
        ['Pascal’s law', '[F_1|A_1] = [F_2|A_2]', `pressure ${fmt(c.press / 1000)} kPa everywhere at the same level`],
        ['Hydraulic lift', 'F_2 = F_1 [A_2|A_1]', `${fmt(c.F2)} N, enough to hold ${fmt(c.F2 / G)} kg`],
        ['Work is not multiplied', 'F_1 d_1 = F_2 d_2', `large piston rises ${fmt(p.A1 / p.A2)} cm per cm pushed`],
        ['Pressure with depth', 'P = P_0 + ρ g h', `${fmt(c.absolute / 1000)} kPa absolute, ${fmt(c.gauge / 1000)} kPa gauge`],
      ],
      curves: [{ title: 'Absolute pressure, kPa', x: 'depth (m)', from: 0, to: 10, at: p.h, f: h => (P0 + p.rho * G * h) / 1000 }],
    }
  },
}

// ---- floating ----

export function float(p: P) {
  const V = p.side ** 3 // m³
  const weight = p.rhos * V * G
  const floats = p.rhos <= p.rhol
  const fraction = floats ? p.rhos / p.rhol : 1
  const buoyant = p.rhol * V * fraction * G
  return { V, weight, floats, fraction, buoyant, apparent: Math.max(0, weight - buoyant) }
}

export const buoyancyLab: Lab = {
  controls: [
    slider('rhos', 'Block density', 600, 100, 8000, 100, 'kg/m³'),
    slider('rhol', 'Liquid density', 1000, 700, 13600, 100, 'kg/m³'),
    slider('side', 'Cube side', 0.2, 0.05, 0.5, 0.05, 'm'),
  ],
  view(p) {
    const c = float(p)
    const level = 220, s = 80 + p.side * 160
    const top = c.floats ? level - s * (1 - c.fraction) : 450 - s
    const cx = 400, cy = top + s / 2
    const k = 110 / Math.max(c.weight, c.buoyant)
    const normal = c.weight - c.buoyant
    return {
      shapes: [
        rect(180, level, 440, 450 - level, '#1F3A44', FIELD),
        line(180, 160, 180, 450, INK, { w: 2 }), line(620, 160, 620, 450, INK, { w: 2 }), line(180, 450, 620, 450, INK, { w: 2 }),
        rect(cx - s / 2, top, s, s, '#4A3F22', ACC),
        arrow(cx - 12, cy, cx - 12, cy + c.weight * k, FORCE, 'W'),
        arrow(cx + 12, cy, cx + 12, cy - c.buoyant * k, VEL, 'U'),
        ...(normal > 1e-9 ? [arrow(cx + 40, 450, cx + 40, 450 - Math.max(8, normal * k), INK, 'N')] : []),
        text(400, 60, c.floats ? `floats with ${fmt(c.fraction * 100)}% under` : 'sinks', ACC),
      ],
      equations: [
        ['Archimedes’ principle', 'U = ρ_l V_{sub} g', `U = ${fmt(c.buoyant)} N`],
        ['Weight', 'W = ρ_s V g', `W = ${fmt(c.weight)} N,  V = ${fmt(c.V)} m³`],
        c.floats
          ? ['Floating', '[V_{sub}|V] = [ρ_s|ρ_l]', `${fmt(c.fraction)}`]
          : ['Apparent weight when sunk', 'W^′ = W ( 1 − [ρ_l|ρ_s] )', `${fmt(c.apparent)} N`],
      ],
      curves: [{ title: 'Fraction under the surface', x: 'block density (kg/m³)', from: 100, to: 8000, at: p.rhos, f: r => Math.min(1, r / p.rhol) }],
    }
  },
}

// ---- terminal velocity ----

export const LIQUIDS = [
  { name: 'Glycerine', eta: 1.49, rho: 1260 },
  { name: 'Castor oil', eta: 0.99, rho: 960 },
  { name: 'Engine oil', eta: 0.2, rho: 880 },
]

export function terminal(p: P) {
  const l = LIQUIDS[p.liquid]
  const r = p.r / 1000
  const vt = (2 * r * r * G * (p.rhos - l.rho)) / (9 * l.eta)
  const tau = (2 * r * r * p.rhos) / (9 * l.eta)
  return { l, r, vt, tau, Re: (l.rho * Math.abs(vt) * 2 * r) / l.eta }
}

export const terminalLab: Lab = {
  duration: 4,
  controls: [
    pick('liquid', 'Liquid', LIQUIDS.map(l => l.name)),
    slider('r', 'Ball radius', 2, 0.5, 5, 0.1, 'mm'),
    slider('rhos', 'Ball density', 7800, 1500, 11000, 100, 'kg/m³'),
  ],
  view(p, t) {
    const c = terminal(p)
    // the run is slowed or sped so that it lasts eight time constants
    const real = (t / 4) * 8 * c.tau
    const v = c.vt * (1 - Math.exp(-real / c.tau))
    const fall = c.vt * (real - c.tau * (1 - Math.exp(-real / c.tau)))
    const total = c.vt * 7
    const y = 80 + (340 * fall) / (total * c.tau || 1)
    const w = (4 / 3) * Math.PI * c.r ** 3 * p.rhos * G
    const up = (4 / 3) * Math.PI * c.r ** 3 * c.l.rho * G
    const drag = 6 * Math.PI * c.l.eta * c.r * v
    const k = 80 / w
    return {
      shapes: [
        rect(300, 60, 200, 400, '#1F3A44', FIELD),
        circle(400, y, 6 + p.r * 3, '#2A2D33', INK),
        arrow(385, y, 385, y + w * k, FORCE, 'W'),
        arrow(415, y, 415, y - up * k, VEL, 'U'),
        ...(drag * k > 2 ? [arrow(445, y, 445, y - drag * k, ACC, 'F_v')] : []),
        text(400, 40, `${c.l.name}: v = ${fmt(v)} m/s`, INK),
        ...(c.Re > 1 ? [text(400, 485, `Reynolds number ${fmt(c.Re)}: too fast for Stokes' law to be accurate`, ACC)] : []),
      ],
      equations: [
        ['Stokes’ law', 'F_v = 6 π η r v', `η = ${c.l.eta} Pa s,  F = ${fmt(drag)} N`],
        ['Terminal velocity', 'v_t = [2 r^2 ( ρ − σ ) g|9 η]', `v_t = ${fmt(c.vt)} m/s,  ρ_liquid = ${c.l.rho}`],
        ['Approach to it', 'v = v_t ( 1 − e^{− t / τ} )', `τ = ${fmt(c.tau)} s`],
        ['Valid when', 'Re = [2 r v σ|η] < 1', `Re = ${fmt(c.Re)}`],
      ],
      curves: [
        { title: 'Speed, m/s', x: 'time (s)', from: 0, to: 8 * c.tau, at: real, f: u => c.vt * (1 - Math.exp(-u / c.tau)) },
        { title: 'Terminal speed, m/s', x: 'radius (mm)', from: 0.5, to: 5, at: p.r, f: r => terminal({ ...p, r }).vt },
      ],
    }
  },
}

// ---- surface tension ----

export function capillary(p: P) {
  const r = p.r / 1000
  const h = (2 * p.T * Math.cos(rad(p.angle))) / (p.rho * G * r)
  const R = p.R / 1000
  return { h, drop: (2 * p.T) / R, bubble: (4 * p.T) / R }
}

export const capillaryLab: Lab = {
  controls: [
    slider('T', 'Surface tension', 0.072, 0.02, 0.5, 0.002, 'N/m'),
    slider('angle', 'Angle of contact', 0, 0, 150, 5, '°'),
    slider('rho', 'Liquid density', 1000, 700, 13600, 100, 'kg/m³'),
    slider('r', 'Tube radius', 0.5, 0.2, 3, 0.1, 'mm'),
    slider('R', 'Drop or bubble radius', 5, 1, 30, 1, 'mm'),
  ],
  view(p) {
    const c = capillary(p)
    const level = 320, w = 14 + p.r * 14
    const rise = clamp(c.h * 1000 * 4, -110, 250)
    const top = level - rise
    // meniscus: concave when the liquid wets, convex when it does not
    const sag = (w / 2) * ((1 - Math.sin(rad(p.angle))) / (Math.cos(rad(p.angle)) || 1))
    const meniscus = trail(-1, 1, 20, u => [250 + (u * w) / 2, top - sag * (u * u - 0.5)])
    return {
      shapes: [
        rect(120, level, 280, 130, '#1F3A44', FIELD),
        rect(250 - w / 2, Math.min(top, level), w, Math.abs(rise), rise >= 0 ? '#1F3A44' : '#17181C', FIELD),
        line(250 - w / 2, 50, 250 - w / 2, 420, INK), line(250 + w / 2, 50, 250 + w / 2, 420, INK),
        path(meniscus, FIELD, { w: 2 }),
        text(250, 475, `h = ${fmt(c.h * 1000)} mm`, ACC),
        circle(600, 190, 20 + p.R * 2, '#1F3A44', FIELD),
        text(600, 190, `drop +${fmt(c.drop)} Pa`),
        circle(600, 380, 20 + p.R * 2, 'none', FIELD),
        circle(600, 380, 16 + p.R * 2, 'none', FIELD),
        text(600, 380, `bubble +${fmt(c.bubble)} Pa`),
      ],
      equations: [
        ['Capillary rise', 'h = [2 T cos θ|ρ g r]', `h = ${fmt(c.h * 1000)} mm`],
        ['Excess pressure in a drop', 'Δ P = [2 T|R]', `one surface: ${fmt(c.drop)} Pa`],
        ['Excess pressure in a soap bubble', 'Δ P = [4 T|R]', `two surfaces: ${fmt(c.bubble)} Pa`],
        ['Surface energy', 'W = T Δ A', `to blow this bubble from nothing: ${fmt(p.T * 8 * Math.PI * (p.R / 1000) ** 2)} J`],
      ],
      curves: [{ title: 'Rise, mm', x: 'tube radius (mm)', from: 0.2, to: 3, at: p.r, f: r => capillary({ ...p, r }).h * 1000 }],
    }
  },
}

// ---- draining tank ----

export function drain(p: P) {
  const ratio = p.a / 10000 / p.A // hole cm², tank m²
  const empty = Math.sqrt((2 * p.h0) / G) / ratio
  const height = (t: number) => Math.max(0, Math.sqrt(p.h0) - ratio * Math.sqrt(G / 2) * t) ** 2
  return { empty, height }
}

export const drainLab: Lab = {
  duration: 6,
  controls: [
    slider('h0', 'Starting height', 2, 0.5, 5, 0.5, 'm'),
    slider('A', 'Tank area', 1, 0.2, 3, 0.1, 'm²'),
    slider('a', 'Hole area', 10, 1, 50, 1, 'cm²'),
  ],
  view(p, t) {
    const c = drain(p)
    const now = (t / 6) * c.empty
    const h = c.height(now)
    const v = Math.sqrt(2 * G * h)
    const floor = 420, H = (h / 5) * 340
    return {
      shapes: [
        rect(200, floor - H, 260, H, '#1F3A44', FIELD),
        line(200, 60, 200, floor, INK, { w: 2 }), line(460, 60, 460, floor - 10, INK, { w: 2 }), line(200, floor, 460, floor, INK, { w: 2 }),
        ...(v > 0.1 ? [arrow(460, floor - 5, 460 + v * 22, floor - 5, VEL, 'v')] : []),
        text(330, 40, `t = ${fmt(now)} s,  h = ${fmt(h)} m`),
      ],
      equations: [
        ['Speed of outflow', 'v = sqrt{2 g h}', `v = ${fmt(v)} m/s`],
        ['Continuity', 'A ( − [d h|d t] ) = a v', 'what leaves the tank goes through the hole'],
        ['Height with time', 'sqrt{h} = sqrt{h_0} − [a|A] sqrt{[g|2]} t', 'holds while the hole is much smaller than the tank'],
        ['Time to empty', 't = [A|a] sqrt{[2 h_0|g]}', `${fmt(c.empty)} s`],
      ],
      curves: [{ title: 'Height, m', x: 'time (s)', from: 0, to: c.empty, at: now, f: c.height }],
    }
  },
}
