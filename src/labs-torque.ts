// Torque and rotation: a fixed axis, a free body pushed off-centre, a rod swinging from the horizontal, a massive pulley.

import {
  ACC, arrow, BLUE, circle, clamp, fmt, FORCE, G, INK, line, LINE, MUTE, path, pick, rad, rect, slider, text,
  trail, VEL, type Lab, type P, type Shape,
} from './lab.ts'

const FILL = '#2A3445'
/** point at distance r from c in direction a (anticlockwise on screen) */
const at = (c: [number, number], a: number, r: number): [number, number] => [c[0] + r * Math.cos(a), c[1] - r * Math.sin(a)]
const ok = (x: number) => Number.isFinite(x)

// ---- 1. torque on a body pivoted on a fixed axis ----

// k: I = k M s^2; s is R for round bodies and L for rods; reach: farthest the force can be from the axis
const BODIES = [
  { name: 'Uniform disc', formula: 'I = [1|2] M R^2', k: 1 / 2, s: 0.5, reach: 0.5 },
  { name: 'Ring', formula: 'I = M R^2', k: 1, s: 0.5, reach: 0.5 },
  { name: 'Solid sphere (about a diameter)', formula: 'I = [2|5] M R^2', k: 2 / 5, s: 0.5, reach: 0.5 },
  { name: 'Rod about its end', formula: 'I = [1|3] M L^2', k: 1 / 3, s: 1, reach: 1 },
  { name: 'Rod about its middle', formula: 'I = [1|12] M L^2', k: 1 / 12, s: 1, reach: 0.5 },
]

export function torqueBody(p: P) {
  const b = BODIES[p.body], I = b.k * p.M * b.s ** 2
  const r = p.rf * b.reach, d = r * Math.sin(rad(p.phi))
  const tau = d * p.F, net = tau - p.tf
  // friction cannot start the body: at rest it only matches the torque, up to its limit
  const alpha = net > 0 ? net / I : 0
  const w1 = alpha * p.T, decel = p.tf / I
  return { b, I, r, d, tau, net, alpha, w1, decel }
}

/** state t seconds in: the torque acts for T seconds, then only the bearing friction acts */
export function spin(p: P, t: number) {
  const c = torqueBody(p), on = Math.min(t, p.T), off = Math.max(0, t - p.T)
  const run = c.decel > 0 ? Math.min(off, c.w1 / c.decel) : off
  const th1 = 0.5 * c.alpha * on * on
  const w = off > 0 ? Math.max(0, c.w1 - c.decel * off) : c.alpha * on
  const theta = th1 + c.w1 * run - 0.5 * c.decel * run * run
  return { w, theta, thetaOn: th1, K: 0.5 * c.I * w * w, W: c.tau * th1 }
}

export const torqueLab: Lab = {
  duration: 6,
  controls: [
    pick('body', 'Body', BODIES.map(b => b.name), 0),
    slider('M', 'Mass', 2, 0.5, 10, 0.5, 'kg'),
    slider('F', 'Force', 10, 1, 50, 1, 'N'),
    slider('rf', 'Distance from axis, as a fraction of the most', 1, 0.1, 1, 0.05),
    slider('phi', 'Angle φ between force and lever arm', 90, 0, 180, 5, '°'),
    slider('T', 'Force acts for', 3, 0.5, 6, 0.5, 's'),
    slider('tf', 'Friction torque at the bearing', 0, 0, 4, 0.1, 'N m'),
  ],
  view(p, t) {
    const c = torqueBody(p), s = spin(p, t), A: [number, number] = [400, 250], S = 170
    const th = s.theta, on = t <= p.T
    const R = c.b.s * S, dir = (a: number, r: number) => at(A, a, r)
    const shapes: Shape[] = []
    if (p.body >= 3) {
      const [x2, y2] = dir(th, p.body === 3 ? R : R / 2), [x1, y1] = p.body === 3 ? A : dir(th + Math.PI, R / 2)
      shapes.push(path([[x1, y1], [x2, y2]], BLUE, { w: 10 }))
    } else {
      shapes.push(circle(A[0], A[1], R, p.body === 1 ? 'none' : FILL, BLUE))
      if (p.body === 1) shapes.push(circle(A[0], A[1], R - 7, 'none', BLUE))
      shapes.push(line(...A, ...dir(th + Math.PI / 2, R), MUTE))
      shapes.push(line(...A, ...dir(th + Math.PI, R), MUTE))
    }
    // the lever arm is drawn along the body so the turning is visible
    const P = dir(th, c.r * S), u: [number, number] = [Math.cos(th + rad(p.phi)), -Math.sin(th + rad(p.phi))]
    shapes.push(line(...A, ...P, INK, { w: 2 }), circle(P[0], P[1], 4, FORCE, FORCE))
    if (on) {
      const len = 30 + 2.2 * p.F, k = (P[0] - A[0]) * u[0] + (P[1] - A[1]) * u[1]
      const foot: [number, number] = [P[0] - k * u[0], P[1] - k * u[1]]
      shapes.push(line(P[0] - 220 * u[0], P[1] - 220 * u[1], P[0] + 220 * u[0], P[1] + 220 * u[1], MUTE, { dash: true }))
      shapes.push(line(...A, ...foot, ACC, { dash: true, w: 2 }))
      shapes.push(arrow(P[0], P[1], P[0] + len * u[0], P[1] + len * u[1], FORCE, 'F'))
      shapes.push(text((A[0] + foot[0]) / 2 + 8, (A[1] + foot[1]) / 2 - 6, 'r sin φ', ACC))
    }
    shapes.push(circle(A[0], A[1], 5, ACC, ACC))
    if (c.alpha > 0) {
      shapes.push(path(trail(0, 4.2, 20, a => at(A, a, 16)), ACC, { w: 2 }))
      const [qx, qy] = at(A, 4.2, 16), [rx, ry] = at(A, 4.2 + 0.2, 16)
      shapes.push(arrow(qx, qy, rx, ry, ACC))
    }
    shapes.push(text(40, 470, on ? 'force acts: anticlockwise torque, out of the page' : 'force released: no torque except the bearing friction', INK))
    const tauT = c.tau, wEnd = c.w1
    return {
      shapes,
      equations: [
        ['Torque of the force', 'τ = r F sin φ', `${fmt(c.r)} × ${fmt(p.F)} × sin ${fmt(p.phi)}° = ${fmt(tauT)} N m  (lever arm ${fmt(c.d)} m)`],
        ['Moment of inertia', c.b.formula, `I = ${fmt(c.I)} kg m²`],
        ['Angular acceleration', 'α = [τ − τ_{f}|I]', c.alpha > 0 ? `α = ${fmt(c.alpha)} rad/s²` : 'friction is at least as large as the torque, so it does not turn'],
        ['Angular speed', 'ω = α t', on ? `ω = ${fmt(s.w)} rad/s` : c.decel > 0 ? `ω = ${fmt(s.w)} rad/s, slowing at ${fmt(c.decel)} rad/s² by friction` : `ω = α T = ${fmt(wEnd)} rad/s, constant: no torque acts`],
        ['Angle turned', 'θ = [1|2] α t^2', `θ = ${fmt(s.theta)} rad = ${fmt(s.theta / (2 * Math.PI))} turns`],
        ['Rotational kinetic energy', 'K = [1|2] I ω^2', `K = ${fmt(s.K)} J`],
        ['Work done by the torque', 'W = τ θ', `W = ${fmt(s.W)} J while it acts; friction takes ${fmt(p.tf * s.theta)} J`],
      ],
      curves: [
        { title: 'Angular speed, rad/s', x: 'time (s)', from: 0, to: 6, at: t, f: u => spin(p, u).w },
        { title: 'Angle turned, rad', x: 'time (s)', from: 0, to: 6, at: t, f: u => spin(p, u).theta },
        { title: 'Kinetic energy, J', x: 'time (s)', from: 0, to: 6, at: t, f: u => spin(p, u).K },
      ],
    }
  },
}

// ---- 2. a force off-centre on a free body (seen from above) ----

const SHAPE_K = [1 / 12, 1 / 6, 1 / 8] // I = k M L^2: rod, square plate of side L, disc of diameter L
const SHAPE_I = ['I = [1|12] M L^2', 'I = [1|6] M L^2', 'I = [1|8] M L^2']

export function offsetBody(p: P) {
  const I = SHAPE_K[p.body] * p.M * p.size ** 2, d = p.df * p.size / 2
  const a = p.F / p.M, alpha = p.F * d / I
  return { I, d, a, alpha, x0: d > 0 ? I / (p.M * d) : Infinity, v: a * p.T, w: alpha * p.T }
}

/** the push is short, so a and α are taken as steady while it acts, then v and ω stay as they were left */
export function offsetAt(p: P, t: number) {
  const c = offsetBody(p), on = Math.min(t, p.T), off = Math.max(0, t - p.T)
  return { v: c.a * on, w: c.alpha * on, y: 0.5 * c.a * on * on + c.v * off, th: 0.5 * c.alpha * on * on + c.w * off }
}

export const offsetLab: Lab = {
  duration: 3,
  controls: [
    pick('body', 'Body', ['Rod', 'Square plate', 'Disc'], 0),
    slider('M', 'Mass', 2, 0.5, 10, 0.5, 'kg'),
    slider('size', 'Length (side, diameter)', 1, 0.4, 2, 0.1, 'm'),
    slider('F', 'Force', 20, 1, 50, 1, 'N'),
    slider('df', 'Offset d, as a fraction of half the length', 0.5, 0, 1, 0.05),
    slider('T', 'Force acts for', 0.2, 0.05, 0.5, 0.05, 's'),
  ],
  view(p, t) {
    const c = offsetBody(p), s = offsetAt(p, t), S = 120, C: [number, number] = [400, 250]
    const shapes: Shape[] = []
    // the view follows the centre, so fixed marks on the ground slide past
    const slide = ((s.y * S) % S + S) % S
    for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) {
      const x = C[0] + j * S, y = C[1] + k * S + slide
      if (y > 10 && y < 490) shapes.push(line(x - 5, y, x + 5, y, LINE), line(x, y - 5, x, y + 5, LINE))
    }
    const turn = (x: number, y: number): [number, number] => [C[0] + (x * Math.cos(s.th) - y * Math.sin(s.th)) * S, C[1] - (x * Math.sin(s.th) + y * Math.cos(s.th)) * S]
    const h = p.size / 2
    if (p.body === 0) shapes.push(path([turn(-h, 0), turn(h, 0)], BLUE, { w: 10 }))
    else if (p.body === 1) shapes.push(path([turn(-h, -h), turn(h, -h), turn(h, h), turn(-h, h), turn(-h, -h)], BLUE, { fill: FILL }))
    else shapes.push(circle(C[0], C[1], h * S, FILL, BLUE))
    if (p.body !== 0) shapes.push(line(...C, ...turn(h, 0), MUTE))
    const P = turn(c.d, 0)
    shapes.push(circle(C[0], C[1], 3, INK), circle(P[0], P[1], 4, FORCE, FORCE))
    if (t <= p.T) shapes.push(arrow(P[0], P[1] + 20 + 1.5 * p.F, P[0], P[1], FORCE, 'F'))
    if (s.v > 0.01) shapes.push(arrow(C[0], C[1], C[0], C[1] - Math.min(160, s.v * 30), VEL, 'v'))
    // the zero-velocity point stays a fixed distance to one side of the centre, v/ω, across the line of v
    if (ok(c.x0) && c.x0 * S < 380) {
      shapes.push(line(...C, C[0] - c.x0 * S, C[1], ACC, { dash: true }), circle(C[0] - c.x0 * S, C[1], 6, 'none', ACC), text(C[0] - c.x0 * S - 30, C[1] - 14, 'v = 0', ACC))
    } else shapes.push(text(40, 470, ok(c.x0) ? 'the zero-velocity point is off the screen' : 'no rotation: every point moves the same way', ACC))
    shapes.push(text(40, 30, 'seen from above, smooth surface; the view follows the centre', MUTE))
    return {
      shapes,
      equations: [
        ['Centre of mass', 'a_{cm} = [F|M]', `a = ${fmt(c.a)} m/s², wherever the force acts`],
        ['Moment of inertia (centre)', SHAPE_I[p.body], `I = ${fmt(c.I)} kg m²`],
        ['Rotation about the centre', 'α = [F d|I]', `d = ${fmt(c.d)} m, α = ${fmt(c.alpha)} rad/s²`],
        ['Point with zero velocity', 'x_{0} = [I|M d]', p.body === 0 ? `= [L^2|12 d] = ${fmt(c.x0)} m on the other side of the centre` : `= ${fmt(c.x0)} m on the other side of the centre`],
        ['After the push', 'v_{cm} = [F T|M],  ω = [F d T|I]', `v = ${fmt(c.v)} m/s and ω = ${fmt(c.w)} rad/s, both constant`],
        ['Energy split', 'K_{rot} / K_{trans} = [M d^2|I]', `= ${fmt(c.I > 0 ? p.M * c.d ** 2 / c.I : 0)}`],
      ],
      curves: [
        { title: 'Speed of the centre, m/s', x: 'time (s)', from: 0, to: 3, at: t, f: u => offsetAt(p, u).v },
        { title: 'Angular speed, rad/s', x: 'time (s)', from: 0, to: 3, at: t, f: u => offsetAt(p, u).w },
      ],
    }
  },
}

// ---- 3. a rod released from rest, hinged at one end ----

const DT = 0.0005, TMAX = 4
let swung: { key: string; th: Float64Array; w: Float64Array } | undefined

/** angle from the downward vertical and angular speed, integrated (velocity Verlet) and kept until the inputs change */
export function swing(p: P, t: number) {
  const key = `${p.L}|${p.theta0}`, n = Math.round(TMAX / DT)
  if (swung?.key !== key) {
    const th = new Float64Array(n + 1), w = new Float64Array(n + 1), acc = (x: number) => -(3 * G / (2 * p.L)) * Math.sin(x)
    let a = rad(p.theta0), v = 0
    th[0] = a
    for (let i = 0; i < n; i++) {
      const a0 = acc(a)
      a += v * DT + 0.5 * a0 * DT * DT
      v += 0.5 * (a0 + acc(a)) * DT
      th[i + 1] = a; w[i + 1] = v
    }
    swung = { key, th, w }
  }
  const x = clamp(t, 0, TMAX) / DT, i = Math.min(Math.floor(x), n - 1), f = x - i
  return { th: swung.th[i] * (1 - f) + swung.th[i + 1] * f, w: swung.w[i] * (1 - f) + swung.w[i + 1] * f }
}

/** force of the hinge on the rod when it is at angle th (from hanging) turning at w */
export function hinge(p: P, th: number, w: number) {
  const Hr = -p.M * w * w * p.L / 2 - p.M * G * Math.cos(th) // along the rod, outward
  const Ht = p.M * G * Math.sin(th) / 4 // across it: M(αL/2 + g sinθ) with α = −3g sinθ/2L
  const x = Hr * Math.sin(th) + Ht * Math.cos(th), y = -Hr * Math.cos(th) + Ht * Math.sin(th)
  return { x, y, N: Math.hypot(x, y) }
}

export const hingedRodLab: Lab = {
  duration: TMAX,
  controls: [
    slider('M', 'Mass', 1, 0.2, 5, 0.1, 'kg'),
    slider('L', 'Length', 1, 0.3, 2, 0.1, 'm'),
    slider('theta0', 'Released at θ from the downward vertical (90° = horizontal)', 90, 20, 90, 5, '°'),
  ],
  view(p, t) {
    const { th, w } = swing(p, t), H = hinge(p, th, w), A: [number, number] = [400, 180], S = 150
    const tip: [number, number] = [A[0] + p.L * S * Math.sin(th), A[1] + p.L * S * Math.cos(th)]
    const mid: [number, number] = [(A[0] + tip[0]) / 2, (A[1] + tip[1]) / 2], k = 55 / (p.M * G)
    const shapes: Shape[] = [
      line(A[0] - 60, A[1], A[0] + 60, A[1], INK, { w: 3 }),
      line(A[0], A[1], A[0], A[1] + p.L * S, LINE, { dash: true }),
      path([A, tip], BLUE, { w: 10 }),
      circle(A[0], A[1], 6, ACC, ACC), circle(mid[0], mid[1], 3, INK),
      arrow(mid[0], mid[1], mid[0], mid[1] + 55, MUTE, 'Mg'),
      arrow(A[0], A[1], A[0] + H.x * k, A[1] - H.y * k, FORCE, 'N'),
      text(40, 470, 'hinge force N drawn to the same scale as Mg', MUTE),
    ]
    const a0 = (3 * G / (2 * p.L)) * Math.sin(rad(p.theta0))
    return {
      shapes,
      equations: [
        ['Torque of the weight about the hinge', 'τ = M g [L|2] sin θ', `I = [1|3] M L^2 = ${fmt(p.M * p.L ** 2 / 3)} kg m²`],
        ['Angular acceleration', 'α = [3 g|2 L] sin θ', `at release α = ${fmt(a0)} rad/s²; from the horizontal [3 g|2 L] = ${fmt(3 * G / (2 * p.L))}`],
        ['Energy conservation', 'ω^2 = [3 g|L] (cos θ − cos θ_{0})', `now θ = ${fmt(th * 180 / Math.PI)}°, ω = ${fmt(w)} rad/s`],
        ['Lowest point', 'ω = sqrt{[3 g|L]}', `ω = ${fmt(Math.sqrt(3 * G / p.L))} rad/s, centre speed ${fmt(Math.sqrt(3 * G / p.L) * p.L / 2)} m/s (for a release from the horizontal)`],
        ['Hinge force at release (horizontal)', 'N = [M g|4]', `N = ${fmt(p.M * G / 4)} N upward; no horizontal part`],
        ['Hinge force at the lowest point', 'N = [5 M g|2]', `N = ${fmt(2.5 * p.M * G)} N upward (M g plus the M ω^2 L/2 that turns the centre)`],
        ['Hinge force now', 'N = M g + M ω^2 [L|2]  at θ = 0', `N = ${fmt(H.N)} N (horizontal ${fmt(H.x)}, vertical ${fmt(H.y)})`],
      ],
      curves: [
        { title: 'Angular speed, rad/s', x: 'time (s)', from: 0, to: TMAX, at: t, f: u => swing(p, u).w },
        { title: 'Hinge force, N', x: 'time (s)', from: 0, to: TMAX, at: t, f: u => { const s = swing(p, u); return hinge(p, s.th, s.w).N } },
      ],
    }
  },
}

// ---- 4. a hanging mass on a string round a disc pulley ----

export function pulley(p: P) {
  const I = 0.5 * p.M * p.R ** 2
  // m g − T = m a and T R − τf = I a/R; friction cannot drive the mass up, and at rest it only matches the pull
  const a = Math.max(0, (p.m * G - p.tf / p.R) / (p.m + p.M / 2))
  return { I, a, T: p.m * (G - a), fall: a > 0 ? Math.min(8, Math.sqrt(2 * p.h / a)) : 3 }
}

export function dropAt(p: P, t: number) {
  const c = pulley(p), u = Math.min(t, c.fall), s = Math.min(p.h, 0.5 * c.a * u * u), v = c.a * u
  return { s, v, w: v / p.R, theta: s / p.R }
}

export const pulleyLab: Lab = {
  duration: p => pulley(p).fall,
  controls: [
    slider('m', 'Hanging mass', 1, 0.1, 5, 0.1, 'kg'),
    slider('M', 'Pulley mass', 2, 0.2, 10, 0.2, 'kg'),
    slider('R', 'Pulley radius', 0.3, 0.15, 0.5, 0.05, 'm'),
    slider('tf', 'Friction torque at the axle', 0, 0, 1, 0.05, 'N m'),
    slider('h', 'Height to fall', 2, 0.5, 3, 0.1, 'm'),
  ],
  view(p, t) {
    const c = pulley(p), d = dropAt(p, t), S = 85, C: [number, number] = [330, 130]
    const Rp = p.R * S, x = C[0] + Rp, top = C[1] + 60 + d.s * S, mid = top + 22
    const shapes: Shape[] = [
      line(C[0], C[1], C[0], 60, MUTE), line(C[0] - 40, 60, C[0] + 40, 60, INK, { w: 3 }),
      line(180, C[1] + 60 + p.h * S + 44, 480, C[1] + 60 + p.h * S + 44, INK),
      circle(C[0], C[1], Rp, FILL, BLUE),
    ]
    for (let i = 0; i < 4; i++) shapes.push(line(C[0], C[1], C[0] + Rp * Math.cos(d.theta + i * Math.PI / 2), C[1] + Rp * Math.sin(d.theta + i * Math.PI / 2), i === 0 ? BLUE : MUTE))
    shapes.push(
      circle(C[0], C[1], 4, ACC, ACC), line(x, C[1], x, top, INK),
      rect(x - 22, top, 44, 44, FILL, BLUE),
      arrow(x, mid, x, mid + 60, FORCE, 'mg'),
      arrow(x, top, x, top - 60 * c.T / (p.m * G), FORCE, 'T'),
    )
    if (d.v > 0.01) shapes.push(arrow(x + 36, mid, x + 36, mid + Math.min(100, d.v * 12), VEL, 'v'))
    if (c.a === 0) shapes.push(text(40, 470, 'friction holds the pulley: nothing moves', MUTE))
    const free = p.M * p.m * G / (2 * p.m + p.M)
    return {
      shapes,
      equations: [
        ['Hanging mass', 'm g − T = m a', `T = m (g − a) = ${fmt(c.T)} N, less than m g = ${fmt(p.m * G)} N`],
        ['Pulley (disc)', 'T R − τ_{f} = [1|2] M R^2 α', `I = ${fmt(c.I)} kg m²`],
        ['String does not slip', 'a = α R', `α = ${fmt(c.a / p.R)} rad/s²`],
        ['Acceleration', 'a = [m g − τ_{f}/R|m + M/2]', `a = ${fmt(c.a)} m/s²; with no friction a = [m g|m + M/2] and g if M → 0`],
        ['Tension without friction', 'T = [M m g|2 m + M]', `= ${fmt(free)} N`],
        ['Energy', 'm g s = [1|2] m v^2 + [1|2] I ω^2 + τ_{f} θ', `s = ${fmt(d.s)} m: ${fmt(p.m * G * d.s)} J = ${fmt(0.5 * p.m * d.v ** 2)} + ${fmt(0.5 * c.I * d.w ** 2)} + ${fmt(p.tf * d.theta)} J`],
        ['Speed', 'v = a t', `v = ${fmt(d.v)} m/s, ω = ${fmt(d.w)} rad/s`],
      ],
      curves: [
        { title: 'Speed of the mass, m/s', x: 'time (s)', from: 0, to: c.fall, at: t, f: u => dropAt(p, u).v },
        { title: 'Acceleration, m/s²', x: 'pulley mass (kg)', from: 0.2, to: 10, at: p.M, f: M => pulley({ ...p, M }).a },
      ],
    }
  },
}
