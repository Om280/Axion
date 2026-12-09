// Carnot cycle and kinetic theory; oscillations, standing waves and the Doppler effect.

import {
  ACC, arrow, BLUE, circle, clamp, FIELD, fmt, FORCE, G, INK, line, LINE, MUTE, path, pick, rad, rect, slider, text,
  trail, VEL, type Lab, type P, type Shape,
} from './lab.ts'

const R = 8.314, KB = 1.380649e-23, NA = 6.02214e23

// ---- Carnot ----

export function carnot(p: P) {
  const gamma = [5 / 3, 7 / 5][p.gas]
  const V1 = 1, V2 = p.ratio
  const stretch = (p.Th / p.Tc) ** (1 / (gamma - 1))
  const V3 = V2 * stretch, V4 = V1 * stretch
  const Qh = R * p.Th * Math.log(p.ratio) // one mole
  const Qc = R * p.Tc * Math.log(p.ratio)
  return { gamma, V: [V1, V2, V3, V4], Qh, Qc, W: Qh - Qc, eta: 1 - p.Tc / p.Th, cop: p.Tc / (p.Th - p.Tc) }
}

const STAGES = ['Isothermal expansion: takes heat from the hot body', 'Adiabatic expansion: cools to the cold temperature', 'Isothermal compression: gives heat to the cold body', 'Adiabatic compression: warms back up']

/** volume (L-like units), temperature and stage at fraction s of the cycle */
export function cycleAt(p: P, s: number) {
  const c = carnot(p)
  const stage = Math.min(3, Math.floor(s * 4))
  const u = s * 4 - stage
  const from = c.V[stage], to = c.V[(stage + 1) % 4]
  const V = from * (to / from) ** u
  const T = stage === 0 ? p.Th : stage === 2 ? p.Tc : stage === 1 ? p.Th * (c.V[1] / V) ** (c.gamma - 1) : p.Tc * (c.V[3] / V) ** (c.gamma - 1)
  return { V, T, P: (R * T) / V, stage }
}

export const carnotLab: Lab = {
  duration: 8,
  controls: [
    pick('gas', 'Gas', ['Monatomic', 'Diatomic']),
    slider('Th', 'Hot body', 500, 350, 900, 10, 'K'),
    slider('Tc', 'Cold body', 300, 100, 340, 10, 'K'),
    slider('ratio', 'Isothermal expansion V₂/V₁', 2, 1.2, 4, 0.1),
  ],
  view(p, t) {
    const c = carnot(p)
    const s = (t / 8) % 1
    const now = cycleAt(p, s)
    const Vmax = c.V[2], Pmax = (R * p.Th) / c.V[0]
    const at = (u: number): [number, number] => { const q = cycleAt(p, u); return [90 + (q.V / Vmax) * 420, 430 - (q.P / Pmax) * 380] }
    const [x, y] = at(s)
    const width = 20 + (now.V / Vmax) * 120
    const shapes: Shape[] = [
      arrow(90, 430, 540, 430, MUTE, 'V'), arrow(90, 430, 90, 30, MUTE, 'P'),
      path(trail(0, 0.9999, 160, at), BLUE, { w: 2, fill: '#2A3445' }),
      circle(x, y, 7, INK),
      rect(600, 200, width, 90, now.T > (p.Th + p.Tc) / 2 ? '#4A2E28' : '#1F3A44', INK),
      line(600 + width, 190, 600 + width, 300, INK, { w: 6 }),
      text(670, 330, `T = ${fmt(now.T)} K`),
      text(400, 480, STAGES[now.stage], ACC),
    ]
    for (let i = 0; i < 4; i++) { const [a, b] = at(i / 4); shapes.push(text(a + 12, b - 8, `${i + 1}`, MUTE)) }
    return {
      shapes,
      equations: [
        ['Efficiency', 'η = [W|Q_h] = 1 − [T_c|T_h]', `η = ${fmt(c.eta * 100)}%, the most any engine can reach here`],
        ['Heat in and out (one mole)', 'Q = n R T ln [V_2|V_1]', `Q_h = ${fmt(c.Qh)} J,  Q_c = ${fmt(c.Qc)} J,  W = ${fmt(c.W)} J`],
        ['Entropy over a cycle', '[Q_h|T_h] = [Q_c|T_c]', `ΔS = ${fmt(c.Qh / p.Th - c.Qc / p.Tc)}: reversible`],
        ['Run backwards as a fridge', 'COP = [T_c|T_h − T_c]', `COP = ${fmt(c.cop)}`],
        ['Second law', 'η < 1', 'no engine turns all the heat it takes into work'],
        ['Zeroth law', 'T_A = T_B , T_B = T_C ⇒ T_A = T_C', 'why temperature can be measured at all'],
      ],
      curves: [{ title: 'Efficiency', x: 'cold temperature (K)', from: 100, to: 340, at: p.Tc, f: Tc => 1 - Tc / p.Th }],
    }
  },
}

// ---- kinetic theory ----

export const GASES = [
  { name: 'Helium', M: 4.0, f: 3, d: 2.18e-10 },
  { name: 'Neon', M: 20.18, f: 3, d: 2.6e-10 },
  { name: 'Nitrogen', M: 28.01, f: 5, d: 3.7e-10 },
  { name: 'Oxygen', M: 32.0, f: 5, d: 3.6e-10 },
  { name: 'Hydrogen', M: 2.016, f: 5, d: 2.9e-10 },
]

export function kinetic(p: P) {
  const g = GASES[p.gas]
  const m = g.M / 1000 / NA
  const vrms = Math.sqrt((3 * KB * p.T) / m)
  const vmean = Math.sqrt((8 * KB * p.T) / (Math.PI * m))
  const vmp = Math.sqrt((2 * KB * p.T) / m)
  const n = (p.P * 1000) / (KB * p.T)
  const path = 1 / (Math.SQRT2 * Math.PI * g.d ** 2 * n)
  const maxwell = (v: number) => 4 * Math.PI * (m / (2 * Math.PI * KB * p.T)) ** 1.5 * v * v * Math.exp((-m * v * v) / (2 * KB * p.T))
  return { g, m, vrms, vmean, vmp, n, path, maxwell, Cv: (g.f / 2) * R, gamma: 1 + 2 / g.f }
}

// fixed spread of starting places and normal deviates, so playback is repeatable
const rand = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
const normal = (i: number) => Math.sqrt(-2 * Math.log(1 - rand(i) * 0.999)) * Math.cos(2 * Math.PI * rand(i + 1000))
const PARTICLES = Array.from({ length: 60 }, (_, i) => ({ x: rand(i + 1), y: rand(i + 101), vx: normal(i + 201), vy: normal(i + 301) }))
/** position of a particle bouncing between 0 and 1 */
const bounce = (u: number) => { const w = ((u % 2) + 2) % 2; return w > 1 ? 2 - w : w }

export const kineticLab: Lab = {
  duration: 10,
  controls: [
    pick('gas', 'Gas', GASES.map(g => g.name), 2),
    slider('T', 'Temperature', 300, 50, 1500, 10, 'K'),
    slider('P', 'Pressure', 100, 1, 1000, 1, 'kPa'),
  ],
  view(p, t) {
    const c = kinetic(p)
    // 500 m/s of one velocity component crosses a quarter of the box per second of playback
    const speed = Math.sqrt((KB * p.T) / c.m) / 2000
    const box = { x: 150, y: 70, w: 500, h: 360 }
    const shapes: Shape[] = [rect(box.x, box.y, box.w, box.h, 'none', INK)]
    for (const q of PARTICLES)
      shapes.push(circle(box.x + 5 + bounce(q.x + q.vx * speed * t) * (box.w - 10), box.y + 5 + bounce(q.y + q.vy * speed * t) * (box.h - 10), 4, FIELD, FIELD))
    shapes.push(text(400, 40, `${c.g.name} at ${p.T} K: molecules shown slowed enormously`, MUTE))
    const top = c.vmp * 3
    return {
      shapes,
      equations: [
        ['Pressure from collisions', 'P = [1|3] ρ v_{rms}^2', `n = ${fmt(c.n)} molecules per m³`],
        ['Speeds', 'v_{rms} = sqrt{[3 R T|M]}', `rms ${fmt(c.vrms)}, mean ${fmt(c.vmean)}, most probable ${fmt(c.vmp)} m/s`],
        ['Equipartition', 'U = [f|2] n R T', `f = ${c.g.f}: C_v = ${fmt(c.Cv)} J/(mol K),  γ = ${fmt(c.gamma)}`],
        ['Mean free path', 'λ = [1|sqrt{2} π d^2 n]', `λ = ${fmt(c.path * 1e9)} nm`],
        ['Energy of translation per molecule', 'K = [3|2] k T', `${fmt(1.5 * KB * p.T)} J, the same for every gas`],
      ],
      curves: [
        { title: 'Maxwell speed distribution', x: 'speed (m/s)', from: 0, to: top, at: c.vrms, f: c.maxwell },
        { title: 'rms speed, m/s', x: 'temperature (K)', from: 50, to: 1500, at: p.T, f: T => kinetic({ ...p, T }).vrms },
      ],
    }
  },
}

// ---- simple harmonic motion ----

export function shm(p: P) {
  const pendulum = p.kind === 1
  const k = pendulum ? (p.m * G) / p.L : p.k // restoring force per metre
  const w0 = Math.sqrt(k / p.m)
  const beta = p.b / (2 * p.m)
  const wd = Math.sqrt(Math.max(0, w0 * w0 - beta * beta))
  const x = (t: number) => {
    if (wd > 1e-9) return p.A * Math.exp(-beta * t) * (Math.cos(wd * t) + (beta / wd) * Math.sin(wd * t))
    const s = Math.sqrt(Math.max(0, beta * beta - w0 * w0))
    if (s < 1e-9) return p.A * (1 + beta * t) * Math.exp(-beta * t)
    return (p.A / (2 * s)) * ((s + beta) * Math.exp((s - beta) * t) + (s - beta) * Math.exp((-s - beta) * t))
  }
  const v = (t: number) => (x(t + 1e-5) - x(t - 1e-5)) / 2e-5
  return { pendulum, k, w0, wd, beta, x, v }
}

export const shmLab: Lab = {
  duration: 10,
  controls: [
    pick('kind', 'Oscillator', ['Block on a spring', 'Simple pendulum']),
    slider('m', 'Mass', 1, 0.2, 5, 0.1, 'kg'),
    slider('k', 'Spring stiffness (spring only)', 20, 5, 100, 1, 'N/m'),
    slider('L', 'Length (pendulum only)', 1, 0.2, 3, 0.1, 'm'),
    slider('A', 'Amplitude', 0.15, 0.02, 0.5, 0.01, 'm'),
    slider('b', 'Damping', 0.2, 0, 10, 0.1, 'kg/s'),
  ],
  view(p, t) {
    const c = shm(p)
    const x = c.x(t), v = c.v(t)
    const K = 0.5 * p.m * v * v, U = 0.5 * c.k * x * x
    const shapes: Shape[] = []
    if (c.pendulum) {
      const angle = x / p.L
      const len = 120 + p.L * 80
      const bx = 400 + len * Math.sin(angle), by = 50 + len * Math.cos(angle)
      shapes.push(line(320, 50, 480, 50, INK, { w: 3 }), line(400, 50, 400, 50 + len, LINE, { dash: true }), line(400, 50, bx, by, INK), circle(bx, by, 14 + p.m * 2, '#2A3445', BLUE))
      if (Math.abs(v) > 0.02) shapes.push(arrow(bx, by, bx + v * 80 * Math.cos(angle), by - v * 80 * Math.sin(angle), VEL, 'v'))
    } else {
      const bx = 400 + x * 400
      const coils = trail(0, 1, 80, u => [80 + u * (bx - 30 - 80), 250 + (u > 0.05 && u < 0.95 ? 14 * Math.sin(u * 20 * Math.PI) : 0)])
      shapes.push(line(80, 180, 80, 300, INK, { w: 3 }), line(80, 290, 740, 290, LINE), path(coils, MUTE), rect(bx - 30, 220, 60, 70, '#2A3445', BLUE), line(400, 150, 400, 300, LINE, { dash: true }))
      if (Math.abs(x) > 0.005) shapes.push(arrow(bx, 255, bx - clamp(x * c.k * 5, -250, 250), 255, FORCE, 'F'))
      if (Math.abs(v) > 0.02) shapes.push(arrow(bx, 200, bx + clamp(v * 80, -150, 150), 200, VEL, 'v'))
    }
    if (c.pendulum && p.A / p.L > rad(20)) shapes.push(text(400, 480, 'swing over 20°: the small-angle formula is only rough here', ACC))
    return {
      shapes,
      equations: [
        c.pendulum ? ['Period of a pendulum', 'T = 2 π sqrt{[L|g]}', `${fmt((2 * Math.PI) / c.w0)} s undamped`] : ['Period on a spring', 'T = 2 π sqrt{[m|k]}', `${fmt((2 * Math.PI) / c.w0)} s undamped`],
        ['Restoring force', 'a = − ω^2 x', `ω = ${fmt(c.w0)} rad/s`],
        ['Energy', 'E = [1|2] k x^2 + [1|2] m v^2', `U = ${fmt(U)} J,  K = ${fmt(K)} J,  total ${fmt(U + K)} J`],
        ['Damped motion', 'x = A e^{− b t / 2 m} cos ω_d t', c.wd > 0 ? `ω_d = ${fmt(c.wd)} rad/s,  Q = ${fmt(c.w0 / (2 * c.beta))}` : 'overdamped: creeps back without swinging'],
        ['Driven: steady amplitude', 'A = [F_0|sqrt{{( k − m ω^2 )}^2 + {( b ω )}^2}]', 'peaks near the natural frequency: resonance'],
      ],
      curves: [
        { title: 'Displacement, m', x: 'time (s)', from: 0, to: 10, at: t, f: c.x },
        { title: 'Total energy, J', x: 'time (s)', from: 0, to: 10, at: t, f: u => 0.5 * c.k * c.x(u) ** 2 + 0.5 * p.m * c.v(u) ** 2 },
        // undamped resonance is unbounded, so the curve is drawn with a trace of damping
        { title: 'Driven amplitude per newton, m', x: 'driving ω (rad/s)', from: 0, to: 3 * c.w0, at: c.w0, f: w => 1 / Math.hypot(c.k - p.m * w * w, Math.max(p.b, 0.1) * w) },
      ],
    }
  },
}

// ---- standing waves ----

export const SYSTEMS = ['Stretched string', 'Pipe open at both ends', 'Pipe closed at one end (resonance tube)']

export function standing(p: P) {
  const string = p.kind === 0
  const v = string ? Math.sqrt(p.T / (p.mu / 1000)) : 331 * Math.sqrt(1 + p.temp / 273)
  const e = string ? 0 : 0.6 * (p.r / 100) // end correction per open end
  const n = p.kind === 2 ? 2 * p.n - 1 : p.n // closed pipe allows odd harmonics only
  const length = p.L + (p.kind === 1 ? 2 * e : p.kind === 2 ? e : 0)
  const f = p.kind === 2 ? (n * v) / (4 * length) : (n * v) / (2 * length)
  return { v, e, n, f, wavelength: v / f }
}

/** displacement shape along 0…1 of the effective length */
export function mode(kind: number, n: number, u: number) {
  if (kind === 0) return Math.sin(n * Math.PI * u)
  if (kind === 1) return Math.cos(n * Math.PI * u)
  return Math.sin((n * Math.PI * u) / 2) // closed at u = 0
}

export const standingLab: Lab = {
  duration: 6,
  controls: [
    pick('kind', 'System', SYSTEMS),
    slider('n', 'Mode number', 1, 1, 6, 1),
    slider('L', 'Length', 1, 0.2, 2, 0.05, 'm'),
    slider('T', 'String tension (string)', 100, 10, 500, 10, 'N'),
    slider('mu', 'Mass per length (string)', 5, 1, 20, 1, 'g/m'),
    slider('temp', 'Air temperature (pipes)', 20, -10, 50, 1, '°C'),
    slider('r', 'Pipe radius (pipes)', 2, 0.5, 5, 0.5, 'cm'),
  ],
  view(p, t) {
    const c = standing(p)
    const phase = Math.cos(2 * Math.PI * 0.8 * t) // shown far slower than the real vibration
    const x = (u: number) => 100 + u * 600
    const curve = (sign: number) => trail(0, 1, 160, u => [x(u), 250 - sign * 80 * mode(p.kind, c.n, u)])
    const shapes: Shape[] = [
      path(curve(1), LINE, { dash: true }), path(curve(-1), LINE, { dash: true }),
      path(curve(phase), p.kind === 0 ? BLUE : FIELD, { w: 2 }),
    ]
    if (p.kind === 0) shapes.push(circle(100, 250, 5, INK), circle(700, 250, 5, INK))
    else {
      shapes.push(line(100, 150, 700, 150, INK, { w: 3 }), line(100, 350, 700, 350, INK, { w: 3 }))
      if (p.kind === 2) shapes.push(rect(88, 150, 12, 200, '#2A2D33', INK))
    }
    // nodes and antinodes fall every 1/(2n) of the length (1/n for the closed pipe)
    const steps = p.kind === 2 ? c.n : 2 * c.n
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      if (Math.abs(mode(p.kind, c.n, u)) < 0.5) shapes.push(text(x(u), 385, 'N', MUTE))
      else shapes.push(text(x(u), 125, 'A', ACC))
    }
    shapes.push(text(400, 60, `${c.f.toFixed(1)} Hz`, INK), text(400, 450, p.kind === 0 ? 'string displacement' : 'air displacement along the pipe, drawn sideways', MUTE))
    return {
      shapes,
      equations: [
        p.kind === 0 ? ['Wave speed on a string', 'v = sqrt{[T|μ]}', `v = ${fmt(c.v)} m/s`] : ['Speed of sound in air', 'v = 331 sqrt{1 + [t|273]}', `v = ${fmt(c.v)} m/s`],
        p.kind === 2
          ? ['Closed pipe', 'f = [( 2 n − 1 ) v|4 ( L + e )]', `harmonic ${c.n}: odd harmonics only`]
          : ['Both ends alike', p.kind === 0 ? 'f = [n v|2 L]' : 'f = [n v|2 ( L + 2 e )]', `harmonic ${c.n}`],
        ['Wavelength', 'λ = [v|f]', `λ = ${fmt(c.wavelength)} m; nodes (N) are λ/2 apart`],
        p.kind === 0
          ? ['Reflection at a fixed end', 'y_r = − y_i', 'the wave comes back inverted: a phase change of π']
          : ['End correction', 'e = 0.6 r', `${fmt(c.e * 100)} cm beyond each open end`],
        ...(p.kind === 2 ? [['Resonance tube method', 'v = 2 f ( l_2 − l_1 )', 'two successive resonant lengths cancel the end correction'] as [string, string, string]] : []),
      ],
      curves: [{ title: 'Fundamental frequency, Hz', x: 'length (m)', from: 0.2, to: 2, at: p.L, f: L => standing({ ...p, L, n: 1 }).f }],
    }
  },
}

// ---- Doppler ----

const START = -150 // where the source begins, metres from the middle

export function doppler(p: P) {
  // velocities positive to the right; toward says which side of the source the observer starts on
  const toward = p.xo >= START ? 1 : -1
  const f = (p.f * (p.c - toward * p.vo)) / (p.c - toward * p.vs)
  return { f, wavelength: (p.c - toward * p.vs) / p.f }
}

export const dopplerLab: Lab = {
  duration: 8,
  controls: [
    slider('f', 'Source frequency', 500, 100, 2000, 50, 'Hz'),
    slider('vs', 'Source velocity (right +)', 100, -250, 250, 10, 'm/s'),
    slider('vo', 'Observer velocity (right +)', 0, -100, 100, 5, 'm/s'),
    slider('c', 'Speed of sound', 340, 320, 360, 1, 'm/s'),
    { key: 'xo', label: 'xo', value: 200, min: -380, max: 380, step: 10, hidden: true },
  ],
  view(p, t) {
    const c = doppler(p)
    // slow motion: 8 s of playback is 1.2 s of sound; pixels stand for metres
    const now = t * 0.15
    const source = START + p.vs * now, observer = p.xo + p.vo * now
    const X = (m: number) => 400 + m
    const shapes: Shape[] = [line(20, 250, 780, 250, LINE, { dash: true })]
    // one crest drawn for each tenth of a second of emission
    for (let te = 0; te <= now + 1e-9; te += 0.1) {
      const r = p.c * (now - te)
      if (r > 3 && r < 600) shapes.push(circle(X(START + p.vs * te), 250, r, 'none', FIELD))
    }
    shapes.push(circle(X(source), 250, 9, ACC, ACC), text(X(source), 232, 'source', ACC))
    shapes.push({ k: 'circle', x: X(observer), y: 250, r: 11, fill: '#2A3445', c: BLUE, name: 'Observer', drag: x => ({ xo: clamp(x - 400 - p.vo * now, -380, 380) }) })
    shapes.push(text(X(observer), 280, 'observer (drag)', BLUE))
    shapes.push(text(400, 30, `heard: ${c.f.toFixed(1)} Hz (before the source passes)`))
    return {
      shapes,
      equations: [
        ['Doppler effect', 'f^′ = f [v − v_o|v − v_s]', `f′ = ${c.f.toFixed(1)} Hz, velocities positive from source to observer`],
        ['Wavelength in front of the source', 'λ^′ = [v − v_s|f]', `${fmt(c.wavelength)} m (still air: ${fmt(p.c / p.f)} m)`],
        ['Echo from a wall the source approaches', 'f^″ = f [v + u|v − u]', `u = ${fmt(Math.abs(p.vs))} m/s gives ${fmt((p.f * (p.c + Math.abs(p.vs))) / (p.c - Math.abs(p.vs)))} Hz`],
        ['Beats with the original', 'f_b = | f^′ − f |', `${fmt(Math.abs(c.f - p.f))} per second`],
      ],
      curves: [{ title: 'Frequency heard, Hz', x: 'source velocity (m/s)', from: -250, to: 250, at: p.vs, f: vs => doppler({ ...p, vs }).f }],
    }
  },
}
