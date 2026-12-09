// Gauss's law, capacitors, dipoles, conduction, galvanometers, magnetic fields of currents, induction.

import {
  ACC, arrow, BLUE, circle, clamp, FIELD, fmt, FORCE, INK, line, LINE, MUTE, path, pick, rad, rect, slider, text,
  trail, VEL, type Lab, type P, type Shape,
} from './lab.ts'

export const EPS = 8.854e-12, MU0 = 4e-7 * Math.PI
const QE = 1.602e-19

// ---- Gauss's law ----

export const SHAPES = ['Long line of charge', 'Large sheet of charge', 'Charged spherical shell', 'Uniformly charged solid sphere']
const A_GAUSS = 0.1 // radius of the charged shell or sphere, m

/** field and flux for charge: line λ in nC/m, sheet σ in nC/m², ball Q in nC */
export function gauss(p: P, r: number) {
  const q = p.q * 1e-9
  if (p.shape === 0) return { E: q / (2 * Math.PI * EPS * r), enclosed: q, flux: q / EPS } // per metre of line
  if (p.shape === 1) return { E: q / (2 * EPS), enclosed: q, flux: q / EPS } // per square metre of sheet
  const inside = r < A_GAUSS
  const enclosed = !inside ? q : p.shape === 2 ? 0 : q * (r / A_GAUSS) ** 3
  return { E: r === 0 ? 0 : enclosed / (4 * Math.PI * EPS * r * r), enclosed, flux: enclosed / EPS }
}

export const gaussLab: Lab = {
  controls: [
    pick('shape', 'Charge arrangement', SHAPES, 2),
    slider('q', 'Charge (nC, nC/m or nC/m²)', 5, -20, 20, 1),
    slider('r', 'Distance of the point', 15, 1, 30, 0.5, 'cm'),
  ],
  view(p) {
    const r = p.r / 100
    const c = gauss(p, r)
    const S = 1100 // px per metre
    const cx = p.shape === 1 ? 200 : 400, cy = 250, rr = r * S
    const out = p.q >= 0 ? 1 : -1
    const colour = p.q >= 0 ? FORCE : BLUE
    const shapes: Shape[] = []
    if (p.shape === 0) {
      shapes.push(circle(cx, cy, 8, colour, colour), text(cx, cy - 16, 'line, end on', MUTE), { k: 'circle', x: cx, y: cy, r: rr, c: ACC, dash: true })
    } else if (p.shape === 1) {
      shapes.push(rect(cx - 4, 40, 8, 420, colour, colour), { k: 'rect', x: cx - rr, y: cy - 50, width: 2 * rr, height: 100, c: ACC, dash: true })
    } else {
      shapes.push(circle(cx, cy, A_GAUSS * S, p.shape === 3 ? '#2A2D33' : 'none', colour), { k: 'circle', x: cx, y: cy, r: rr, c: ACC, dash: true })
    }
    const len = Math.abs(c.E) < 1e-9 ? 0 : clamp(Math.abs(c.E) / 100, 10, 70)
    const spokes = p.shape === 1 ? [0, Math.PI] : Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4)
    if (len) for (const a of spokes) {
      const x = cx + rr * Math.cos(a), y = cy - rr * Math.sin(a)
      shapes.push(arrow(x, y, x + out * len * Math.cos(a), y - out * len * Math.sin(a), FIELD))
    }
    shapes.push({ k: 'circle', x: cx + rr, y: cy, r: 7, fill: INK, name: 'Gaussian surface', drag: (x, y) => ({ r: clamp(Math.hypot(x - cx, p.shape === 1 ? 0 : y - cy) / S * 100, 1, 30) }) })
    shapes.push(text(400, 485, len ? 'dashed: Gaussian surface through the point (drag the dot)' : 'no charge inside the dashed surface, so no field on it', MUTE))
    const formula = ['E = [λ|2 π ε_0 r]', 'E = [σ|2 ε_0]', r < A_GAUSS ? 'E = 0' : 'E = [Q|4 π ε_0 r^2]', r < A_GAUSS ? 'E = [Q r|4 π ε_0 R^3]' : 'E = [Q|4 π ε_0 r^2]'][p.shape]
    return {
      shapes,
      equations: [
        ['Gauss’s law', '∮ E · d A = [q_{in}|ε_0]', `flux ${fmt(c.flux)} N m²/C from ${fmt(c.enclosed)} C enclosed`],
        ['Field here', formula, `E = ${fmt(c.E)} N/C ${p.shape >= 2 ? `(R = ${A_GAUSS * 100} cm)` : ''}`],
        ['Near a conductor’s surface', 'E = [σ|ε_0]', 'twice the sheet value: all the flux leaves one side'],
        ['Inside a conductor', 'E = 0', 'free charge moves until it is; the whole body is at one potential'],
      ],
      curves: [{ title: 'Field, N/C', x: 'distance (cm)', from: 1, to: 30, at: p.r, f: d => gauss(p, d / 100).E }],
    }
  },
}

// ---- capacitor with a dielectric ----

export function capacitor(p: P) {
  const A = p.A / 1e4, d = p.d / 1000
  const C0 = (EPS * A) / d
  const C = C0 * (1 + (p.K - 1) * (p.fill / 100)) // slab pushed part way in: two capacitors side by side
  const connected = p.battery === 0
  const Q = connected ? C * p.V : C0 * p.V // isolated: charged at V before the slab went in
  const V = Q / C
  return { C0, C, Q, V, E: V / d, U: 0.5 * C * V * V, U0: 0.5 * C0 * p.V * p.V }
}

export const capacitorLab: Lab = {
  controls: [
    pick('battery', 'Battery', ['Stays connected', 'Removed after charging']),
    slider('V', 'Charging voltage', 100, 10, 500, 10, 'V'),
    slider('A', 'Plate area', 200, 50, 500, 10, 'cm²'),
    slider('d', 'Plate gap', 2, 0.5, 10, 0.5, 'mm'),
    slider('K', 'Dielectric constant', 4, 1, 10, 0.5),
    slider('fill', 'Slab pushed in', 100, 0, 100, 5, '%'),
  ],
  view(p) {
    const c = capacitor(p)
    const gap = 40 + p.d * 16, top = 250 - gap / 2, bottom = 250 + gap / 2
    const slab = 4 * p.fill
    const shapes: Shape[] = [
      rect(200, top - 12, 400, 12, '#4A2E28', FORCE), rect(200, bottom, 400, 12, '#1F2F4A', BLUE),
      ...(slab ? [rect(200, top + 3, slab, gap - 6, '#4A3F22', ACC)] : []),
    ]
    const density = clamp((c.Q / c.C0 / p.V) * 6, 1, 40)
    for (let i = 0; i < 8; i++) {
      const x = 225 + i * 50
      shapes.push(arrow(x, top + 4, x, bottom - 4, FIELD))
      const extra = x < 200 + slab ? density : 6
      for (let k = 0; k < Math.min(6, Math.round(extra / 3)); k++) shapes.push(text(x - 14 + k * 6, top - 18, '+', FORCE), text(x - 14 + k * 6, bottom + 26, '−', BLUE))
    }
    shapes.push(text(400, 60, p.battery === 0 ? `battery holds ${p.V} V` : `isolated: charge held, V = ${fmt(c.V)} V`, ACC))
    return {
      shapes,
      equations: [
        ['Capacitance', 'C = [ε_0 A|d] ( 1 + ( K − 1 ) x )', `x = ${p.fill / 100} filled: C = ${fmt(c.C * 1e12)} pF`],
        ['Charge and voltage', 'Q = C V', `Q = ${fmt(c.Q * 1e9)} nC,  V = ${fmt(c.V)} V,  E = ${fmt(c.E)} V/m`],
        ['Stored energy', 'U = [1|2] C V^2 = [Q^2|2 C]', `${fmt(c.U * 1e6)} µJ (empty: ${fmt(c.U0 * 1e6)} µJ)`],
        ['Series and parallel', '[1|C_s] = Σ [1|C_i] , C_p = Σ C_i', 'build networks of them in the circuit builder'],
        ['Slab of thickness t across the gap', 'C = [ε_0 A|d − t + t / K]', `with t = d/2: ${fmt(((EPS * p.A) / 1e4 / (p.d / 1000)) * (1 / (0.5 + 0.5 / p.K)) * 1e12)} pF`],
      ],
      curves: [
        { title: 'Stored energy, µJ', x: 'slab pushed in (%)', from: 0, to: 100, at: p.fill, f: fill => capacitor({ ...p, fill }).U * 1e6 },
        { title: 'Voltage, V', x: 'slab pushed in (%)', from: 0, to: 100, at: p.fill, f: fill => capacitor({ ...p, fill }).V },
      ],
    }
  },
}

// ---- dipole in a uniform field ----

/** swing of a dipole released from rest at angle θ0 (degrees) */
export function dipole(p: P, t: number) {
  const pE = p.p * 1e-9 * p.E * 1e3
  const I = p.I * 1e-6
  let theta = rad(p.theta), w = 0
  const n = Math.max(1, Math.ceil(t / 0.002))
  const h = t / n
  for (let i = 0; i < n; i++) { w -= (pE / I) * Math.sin(theta) * h; theta += w * h }
  return { theta, w, pE, torque: -pE * Math.sin(theta), U: -pE * Math.cos(theta), T: 2 * Math.PI * Math.sqrt(I / pE) }
}

export const dipoleLab: Lab = {
  duration: 8,
  controls: [
    slider('p', 'Dipole moment', 5, 1, 20, 1, 'nC m'),
    slider('E', 'Field', 2, 0.5, 10, 0.5, 'kV/m'),
    slider('theta', 'Released at angle', 60, 0, 175, 5, '°'),
    slider('I', 'Moment of inertia', 10, 2, 50, 1, '×10⁻⁶ kg m²'),
  ],
  view(p, t) {
    const c = dipole(p, t)
    const dx = 90 * Math.cos(c.theta), dy = -90 * Math.sin(c.theta)
    const shapes: Shape[] = []
    for (let y = 90; y <= 410; y += 80) shapes.push(arrow(60, y, 740, y, '#2F6A73'))
    shapes.push(
      text(720, 70, 'E', FIELD),
      line(400 - dx, 250 - dy, 400 + dx, 250 + dy, INK, { w: 3 }),
      circle(400 + dx, 250 + dy, 16, '#4A2E28', FORCE), text(400 + dx, 255 + dy, '+', FORCE),
      circle(400 - dx, 250 - dy, 16, '#1F2F4A', BLUE), text(400 - dx, 255 - dy, '−', BLUE),
      arrow(400 + dx, 250 + dy, 400 + dx + 50, 250 + dy, FORCE, 'qE'),
      arrow(400 - dx, 250 - dy, 400 - dx - 50, 250 - dy, FORCE, 'qE'),
      text(400, 470, `θ = ${fmt((c.theta * 180) / Math.PI)}°`, ACC),
    )
    return {
      shapes,
      equations: [
        ['Torque', 'τ = p E sin θ', `${fmt(c.torque)} N m, net force zero`],
        ['Potential energy', 'U = − p E cos θ', `${fmt(c.U)} J: stable at 0°, unstable at 180°`],
        ['Small swings are SHM', 'T = 2 π sqrt{[I|p E]}', `${fmt(c.T)} s; larger swings take longer`],
        ['Field of the dipole itself', 'E_{axis} = [2 p|4 π ε_0 r^3] , E_{eq} = [p|4 π ε_0 r^3]', 'for r much larger than the dipole; see the sandbox'],
      ],
      curves: [
        { title: 'Angle, degrees', x: 'time (s)', from: 0, to: 8, at: t, f: u => (dipole(p, u).theta * 180) / Math.PI },
        { title: 'Potential energy, J', x: 'angle (°)', from: -180, to: 180, at: (c.theta * 180) / Math.PI, f: a => -c.pE * Math.cos(rad(a)) },
      ],
    }
  },
}

// ---- drift velocity ----

export const METALS = [
  { name: 'Copper', rho: 1.68e-8, alpha: 0.0039, n: 8.5e28 },
  { name: 'Aluminium', rho: 2.65e-8, alpha: 0.0039, n: 18.1e28 },
  { name: 'Tungsten', rho: 5.6e-8, alpha: 0.0045, n: 12.6e28 },
  { name: 'Nichrome', rho: 110e-8, alpha: 0.0004, n: 9e28 },
]

export function drift(p: P) {
  const m = METALS[p.metal]
  const rho = m.rho * (1 + m.alpha * (p.T - 20))
  const A = Math.PI * (p.d / 2000) ** 2
  const R = (rho * p.L) / A
  const I = p.V / R
  const vd = I / (m.n * QE * A)
  const E = p.V / p.L
  return { m, rho, R, I, vd, E, J: I / A, mobility: vd / E, tau: 9.11e-31 / (m.n * QE * QE * rho) }
}

export const driftLab: Lab = {
  duration: 8,
  controls: [
    pick('metal', 'Wire', METALS.map(m => m.name)),
    slider('L', 'Length', 10, 1, 50, 1, 'm'),
    slider('d', 'Diameter', 1, 0.2, 3, 0.1, 'mm'),
    slider('V', 'Voltage', 2, 0.5, 12, 0.5, 'V'),
    slider('T', 'Temperature', 20, -50, 500, 10, '°C'),
  ],
  view(p, t) {
    const c = drift(p)
    const speed = clamp(c.vd * 4e4, 5, 160) // px per second, only to show direction and relative speed
    const shapes: Shape[] = [rect(80, 180, 640, 140, '#22242A', MUTE), arrow(260, 140, 540, 140, FIELD, 'E'), arrow(260, 360, 540, 360, FORCE, 'I')]
    for (let i = 0; i < 36; i++) {
      const x = 90 + ((((i * 97) % 620) - speed * t) % 620 + 620) % 620
      shapes.push(circle(x, 195 + ((i * 53) % 112), 5, BLUE, BLUE))
    }
    shapes.push(arrow(420, 250, 360, 250, VEL, 'v_d'), text(400, 430, 'electrons drift against the field (random motion not drawn)', MUTE))
    return {
      shapes,
      equations: [
        ['Drift velocity', 'I = n e A v_d', `v_d = ${fmt(c.vd * 1000)} mm/s, I = ${fmt(c.I)} A`],
        ['Resistance', 'R = [ρ L|A]', `R = ${fmt(c.R)} Ω,  ρ = ${fmt(c.rho)} Ω m`],
        ['Temperature', 'ρ = ρ_0 ( 1 + α Δ T )', `α = ${c.m.alpha} per °C`],
        ['Mobility', 'μ = [v_d|E] = [e τ|m]', `μ = ${fmt(c.mobility)} m²/(V s),  τ = ${fmt(c.tau)} s`],
        ['Ohm’s law, microscopic', 'J = σ E', `J = ${fmt(c.J)} A/m²`],
      ],
      curves: [
        { title: 'Current, A (the V–I line)', x: 'voltage (V)', from: 0, to: 12, at: p.V, f: V => V / c.R },
        { title: 'Resistance, Ω', x: 'temperature (°C)', from: -50, to: 500, at: p.T, f: T => drift({ ...p, T }).R },
      ],
    }
  },
}

// ---- galvanometer ----

export function meter(p: P) {
  const Ig = p.Ig / 1000
  const shunt = (Ig * p.G) / (p.I - Ig)
  const series = p.V / Ig - p.G
  return { shunt, series }
}

export const galvanometerLab: Lab = {
  controls: [
    pick('as', 'Use it as', ['Ammeter (add a shunt)', 'Voltmeter (add a series resistor)', 'Find G by half deflection']),
    slider('G', 'Galvanometer resistance', 100, 20, 500, 10, 'Ω'),
    slider('Ig', 'Full-scale current', 1, 0.1, 10, 0.1, 'mA'),
    slider('I', 'Wanted ammeter range', 1, 0.05, 10, 0.05, 'A'),
    slider('V', 'Wanted voltmeter range', 10, 1, 100, 1, 'V'),
    slider('S', 'Shunt box setting (half deflection)', 200, 10, 1000, 10, 'Ω'),
    slider('now', 'Reading, fraction of full scale', 0.6, 0, 1, 0.05),
  ],
  view(p) {
    const c = meter(p)
    // half deflection: a large series resistance keeps the total current nearly fixed
    const half = p.G / (p.G + p.S)
    const deflection = p.as === 2 ? half : p.now
    const a = rad(150 - 120 * deflection)
    const shapes: Shape[] = [
      circle(400, 220, 90, '#22242A', INK), arrow(400, 250, 400 + 75 * Math.cos(a), 250 - 75 * Math.sin(a), ACC),
      path(trail(30, 150, 40, d => [400 + 78 * Math.cos(rad(d)), 250 - 78 * Math.sin(rad(d))]), MUTE),
      text(400, 290, 'G'),
      line(200, 220, 310, 220), line(490, 220, 600, 220),
    ]
    if (p.as === 1) shapes.push(rect(530, 205, 55, 30, '#2A2D33', INK), text(557, 195, 'R', INK), text(400, 420, `voltmeter 0 to ${p.V} V`, MUTE))
    else shapes.push(path([[250, 220], [250, 370], [550, 370], [550, 220]], INK), rect(372, 355, 56, 30, '#2A2D33', INK), text(400, 405, p.as === 0 ? 'shunt s' : `shunt S = ${p.S} Ω`, INK), text(400, 450, p.as === 0 ? `ammeter 0 to ${p.I} A` : `deflection ${fmt(half * 100)}% of the unshunted value`, MUTE))
    const equations: [string, string, string][] = p.as === 0
      ? [['Shunt needed', 's = [I_g G|I − I_g]', `s = ${fmt(c.shunt)} Ω`], ['Resistance of the ammeter', 'R_A = [G s|G + s]', `${fmt((p.G * c.shunt) / (p.G + c.shunt))} Ω: small, as it must be`]]
      : p.as === 1
        ? [['Series resistor needed', 'R = [V|I_g] − G', `R = ${fmt(c.series)} Ω`], ['Resistance of the voltmeter', 'R_V = G + R', `${fmt(p.G + c.series)} Ω: large, as it must be`]]
        : [['Half deflection', 'G = [R S|R − S]', 'with R the series resistance'], ['When R ≫ S', 'G ≈ S', Math.abs(half - 0.5) < 0.01 ? `half deflection reached: G = ${p.S} Ω` : 'turn S until the deflection reads 50%']]
    return {
      shapes,
      equations: [...equations, ['Moving coil', 'I = [k|N A B] φ', 'a radial field makes deflection proportional to current']],
      curves: [p.as === 1
        ? { title: 'Series resistor, Ω', x: 'range (V)', from: 1, to: 100, at: p.V, f: V => meter({ ...p, V }).series }
        : p.as === 0
          ? { title: 'Shunt, Ω', x: 'range (A)', from: 0.05, to: 10, at: p.I, f: I => meter({ ...p, I }).shunt }
          : { title: 'Deflection, fraction', x: 'shunt S (Ω)', from: 10, to: 1000, at: p.S, f: S => p.G / (p.G + S) }],
    }
  },
}

// ---- magnetic fields of currents ----

export const SOURCES = ['Long straight wire', 'Circular loop (on its axis)', 'Solenoid (on its axis)']
const LOOP_R = 0.1, SOL_L = 0.5, SOL_R = 0.03

export function field(p: P, x: number) {
  if (p.kind === 0) return (MU0 * p.I) / (2 * Math.PI * x)
  if (p.kind === 1) return (MU0 * p.N * p.I * LOOP_R ** 2) / (2 * (LOOP_R ** 2 + x * x) ** 1.5)
  // finite solenoid, x measured from its centre
  const n = (p.N * 100) / SOL_L
  const end = (u: number) => u / Math.hypot(u, SOL_R)
  return ((MU0 * n * p.I) / 2) * (end(SOL_L / 2 - x) + end(SOL_L / 2 + x))
}

export const currentFieldLab: Lab = {
  controls: [
    pick('kind', 'Source', SOURCES),
    slider('I', 'Current', 5, 0.5, 20, 0.5, 'A'),
    slider('N', 'Turns (loop) or hundreds of turns (solenoid)', 5, 1, 20, 1),
    slider('x', 'Distance of the point', 10, 1, 50, 1, 'cm'),
  ],
  view(p) {
    const x = p.x / 100
    const B = field(p, x)
    const shapes: Shape[] = []
    if (p.kind === 0) {
      const S = 500
      shapes.push(circle(400, 250, 12, '#2A2D33', FORCE), circle(400, 250, 3, FORCE, FORCE), text(400, 282, 'current out of the page', MUTE))
      for (const r of [40, 80, 130, 190]) shapes.push(circle(400, 250, r, 'none', '#2F6A73'), arrow(400 + 6, 250 - r, 400 - 6, 250 - r, FIELD))
      const px = 400 + Math.min(370, x * S * 1.4)
      shapes.push(circle(px, 250, 6, INK), arrow(px, 250, px, 250 - clamp(B * 2e6, 14, 120), FIELD, 'B'))
    } else if (p.kind === 1) {
      const S = 800
      shapes.push({ k: 'line', x1: 60, y1: 250, x2: 740, y2: 250, c: LINE, dash: true })
      shapes.push(circle(200, 250 - LOOP_R * S, 10, '#2A2D33', FORCE), circle(200, 250 - LOOP_R * S, 3, FORCE, FORCE))
      shapes.push(circle(200, 250 + LOOP_R * S, 10, '#2A2D33', FORCE), text(200, 255 + LOOP_R * S, '×', FORCE))
      shapes.push(line(200, 250 - LOOP_R * S, 200, 250 + LOOP_R * S, LINE))
      const px = 200 + x * S * 1.1
      shapes.push(circle(px, 250, 6, INK), arrow(px, 250, px + clamp(B * 2e6, 14, 120), 250, FIELD, 'B'), text(200, 380, 'loop seen edge on, radius 10 cm', MUTE))
    } else {
      const S = 800
      for (let i = 0; i <= 20; i++) {
        const sx = 200 + i * 20
        shapes.push(circle(sx, 225, 6, 'none', FORCE), circle(sx, 275, 6, 'none', FORCE))
      }
      for (const dy of [-10, 0, 10]) shapes.push(arrow(210, 250 + dy, 590, 250 + dy, '#2F6A73'))
      const px = 400 + Math.min(370, x * S)
      shapes.push(circle(px, 250, 6, INK), arrow(px, 250, px + clamp(B * 4e3, 14, 120), 250, FIELD, 'B'), text(400, 320, 'solenoid 50 cm long; distance is from its centre', MUTE))
    }
    const formula = p.kind === 0 ? 'B = [μ_0 I|2 π r]' : p.kind === 1 ? 'B = [μ_0 N I R^2|2 {( R^2 + x^2 )}^{3/2}]' : 'B = [μ_0 n I|2] ( cos α_1 − cos α_2 )'
    return {
      shapes,
      equations: [
        ['Biot–Savart law', 'd B = [μ_0|4 π] [I d l × r|r^3]', 'every result here is this, added up'],
        ['Field at the point', formula, `B = ${fmt(B * 1e6)} µT`],
        ['Ampere’s law', '∮ B · d l = μ_0 I_{in}', p.kind === 2 ? `long solenoid: B = μ₀nI = ${fmt(MU0 * ((p.N * 100) / SOL_L) * p.I * 1e6)} µT` : p.kind === 0 ? 'a circle round the wire gives the formula above' : `at the centre: ${fmt(((MU0 * p.N * p.I) / (2 * LOOP_R)) * 1e6)} µT`],
        ['Direction', 'right hand rule', 'thumb along the current, fingers curl with B'],
      ],
      curves: [{ title: 'Field, µT', x: 'distance (cm)', from: p.kind === 0 ? 1 : 0, to: 50, at: p.x, f: d => field(p, d / 100) * 1e6 }],
    }
  },
}

// ---- parallel wires ----

export const wiresForce = (p: P) => (MU0 * p.I1 * p.I2) / (2 * Math.PI * (p.d / 100)) // per metre, positive = attract

export const wiresLab: Lab = {
  controls: [
    slider('I1', 'Current in wire 1 (up +)', 10, -50, 50, 1, 'A'),
    slider('I2', 'Current in wire 2 (up +)', 10, -50, 50, 1, 'A'),
    slider('d', 'Separation', 5, 1, 30, 0.5, 'cm'),
  ],
  view(p) {
    const f = wiresForce(p)
    const gap = 80 + p.d * 16
    const x1 = 400 - gap / 2, x2 = 400 + gap / 2
    const len = f === 0 ? 0 : clamp(Math.abs(f) * 1e4, 15, gap / 2 - 10)
    const wire = (x: number, I: number, name: string): Shape[] => [
      line(x, 60, x, 440, INK, { w: 4 }),
      ...(I ? [arrow(x - 18, I > 0 ? 300 : 200, x - 18, I > 0 ? 200 : 300, FORCE, name)] : []),
    ]
    return {
      shapes: [
        ...wire(x1, p.I1, 'I_1'), ...wire(x2, p.I2, 'I_2'),
        ...(len ? [arrow(x1, 130, x1 + Math.sign(f) * len, 130, ACC, 'F'), arrow(x2, 130, x2 - Math.sign(f) * len, 130, ACC, 'F')] : []),
        text(400, 40, f > 0 ? 'currents the same way: attract' : f < 0 ? 'opposite currents: repel' : 'no force', ACC),
      ],
      equations: [
        ['Field of wire 1 at wire 2', 'B_1 = [μ_0 I_1|2 π d]', `${fmt((MU0 * Math.abs(p.I1)) / (2 * Math.PI * (p.d / 100)) * 1e6)} µT`],
        ['Force on a current', 'F = I L × B', 'perpendicular to both wire and field'],
        ['Force per metre', '[F|L] = [μ_0 I_1 I_2|2 π d]', `${fmt(Math.abs(f))} N/m`],
        ['Definition of the ampere (historic)', '1 A , 1 m ⇒ 2 × 10^{−7} N/m', 'two such wires one metre apart'],
      ],
      curves: [{ title: 'Force per metre, N/m', x: 'separation (cm)', from: 1, to: 30, at: p.d, f: d => wiresForce({ ...p, d }) }],
    }
  },
}

// ---- bar magnet ----

export function magnet(p: P) {
  const r = p.r / 100
  const axial = (MU0 * 2 * p.m) / (4 * Math.PI * r ** 3)
  const B = p.BH * 1e-6
  return { axial, equatorial: axial / 2, T: 2 * Math.PI * Math.sqrt(p.I * 1e-6 / (p.m * B)), torque: p.m * B * Math.sin(rad(p.theta)), U: -p.m * B * Math.cos(rad(p.theta)) }
}

export const magnetLab: Lab = {
  controls: [
    slider('m', 'Magnetic moment', 1, 0.2, 5, 0.1, 'A m²'),
    slider('r', 'Distance of the points', 20, 8, 50, 1, 'cm'),
    slider('BH', 'Outside field (Earth)', 36, 10, 100, 1, 'µT'),
    slider('theta', 'Angle to that field', 30, 0, 180, 5, '°'),
    slider('I', 'Moment of inertia', 50, 10, 200, 5, '×10⁻⁶ kg m²'),
  ],
  view(p) {
    const c = magnet(p)
    const cx = 330, cy = 270, S = 600
    const shapes: Shape[] = []
    // dipole field lines r = k sin² θ
    for (const k of [90, 150, 240]) for (const side of [-1, 1])
      shapes.push(path(trail(0.12, Math.PI - 0.12, 60, a => [cx + k * Math.sin(a) ** 2 * Math.cos(a), cy - side * k * Math.sin(a) ** 3]), '#2F6A73'))
    shapes.push(rect(cx - 40, cy - 12, 40, 24, '#1F2F4A', BLUE), rect(cx, cy - 12, 40, 24, '#4A2E28', FORCE), text(cx - 20, cy + 5, 'S', BLUE), text(cx + 20, cy + 5, 'N', FORCE))
    const d = Math.min(400, p.r / 100 * S)
    shapes.push(circle(cx + d, cy, 6, INK), arrow(cx + d, cy, cx + d + 50, cy, FIELD, 'B_ax'))
    const ey = cy - Math.min(230, p.r / 100 * S)
    shapes.push(circle(cx, ey, 6, INK), arrow(cx, ey, cx - 25, ey, FIELD, 'B_eq'))
    return {
      shapes,
      equations: [
        ['On the axis', 'B = [μ_0 2 m|4 π r^3]', `${fmt(c.axial * 1e6)} µT`],
        ['On the equator', 'B = [μ_0 m|4 π r^3]', `${fmt(c.equatorial * 1e6)} µT, pointing opposite to m`],
        ['Torque in an outside field', 'τ = m B sin θ , U = − m B cos θ', `τ = ${fmt(c.torque)} N m,  U = ${fmt(c.U)} J`],
        ['Small oscillations', 'T = 2 π sqrt{[I|m B]}', `${fmt(c.T)} s`],
        ['Gauss’s law for magnetism', '∮ B · d A = 0', 'there are no isolated poles; a solenoid behaves like this magnet'],
      ],
      curves: [{ title: 'Axial field, µT', x: 'distance (cm)', from: 8, to: 50, at: p.r, f: r => magnet({ ...p, r }).axial * 1e6 }],
    }
  },
}

// ---- torque on a coil ----

export function coil(p: P) {
  const m = p.N * (p.I / 1000) * (p.A / 1e4)
  const deflection = (m * p.B) / (p.k * 1e-6) // radial field, spring constant in µN m per rad
  return { m, deflection, torque: m * p.B * Math.sin(rad(p.theta)), sensitivity: (p.N * (p.A / 1e4) * p.B) / (p.k * 1e-6) }
}

export const coilLab: Lab = {
  controls: [
    pick('kind', 'Field', ['Uniform field', 'Radial field (moving-coil galvanometer)']),
    slider('N', 'Turns', 100, 10, 500, 10),
    slider('I', 'Current', 2, 0, 20, 0.5, 'mA'),
    slider('A', 'Coil area', 4, 1, 20, 1, 'cm²'),
    slider('B', 'Field', 0.2, 0.05, 1, 0.05, 'T'),
    slider('theta', 'Angle between normal and field (uniform)', 60, 0, 180, 5, '°'),
    slider('k', 'Spring constant (galvanometer)', 20, 5, 100, 5, 'µN m/rad'),
  ],
  view(p) {
    const c = coil(p)
    const radial = p.kind === 1
    const phi = Math.min(c.deflection, rad(80))
    const normal = radial ? Math.PI / 2 - phi : rad(p.theta)
    const dx = 120 * Math.cos(normal + Math.PI / 2), dy = -120 * Math.sin(normal + Math.PI / 2)
    const shapes: Shape[] = [rect(60, 120, 60, 260, '#4A2E28', FORCE), text(90, 255, 'N', FORCE), rect(680, 120, 60, 260, '#1F2F4A', BLUE), text(710, 255, 'S', BLUE)]
    if (!radial) for (let y = 150; y <= 350; y += 50) shapes.push(arrow(130, y, 670, y, '#2F6A73'))
    else for (let a = -30; a <= 30; a += 30) for (const side of [0, 180])
      shapes.push(line(400 + 60 * Math.cos(rad(a + side)), 250 - 60 * Math.sin(rad(a + side)), 400 + 260 * Math.cos(rad(a + side)), 250 - 260 * Math.sin(rad(a + side)), '#2F6A73'))
    shapes.push(
      line(400 - dx, 250 - dy, 400 + dx, 250 + dy, INK, { w: 4 }),
      circle(400 + dx, 250 + dy, 11, '#2A2D33', FORCE), circle(400 + dx, 250 + dy, 3, FORCE, FORCE),
      circle(400 - dx, 250 - dy, 11, '#2A2D33', FORCE), text(400 - dx, 255 - dy, '×', FORCE),
    )
    if (!radial) shapes.push(arrow(400, 250, 400 + 70 * Math.cos(normal), 250 - 70 * Math.sin(normal), ACC, 'm'))
    shapes.push(text(400, 460, radial ? (c.deflection > rad(80) ? 'beyond full scale' : `rests at ${fmt((c.deflection * 180) / Math.PI)}°`) : 'coil seen edge on', MUTE))
    return {
      shapes,
      equations: [
        ['Magnetic moment', 'm = N I A', `${fmt(c.m)} A m²`],
        radial
          ? ['Balance of the coil', 'N I A B = k φ', `φ = ${fmt((c.deflection * 180) / Math.PI)}°`]
          : ['Torque', 'τ = m B sin θ', `${fmt(c.torque)} N m, net force zero`],
        radial
          ? ['Current sensitivity', '[φ|I] = [N A B|k]', `${fmt(c.sensitivity / 1000)} rad/mA`]
          : ['Potential energy', 'U = − m B cos θ', `${fmt(-c.m * p.B * Math.cos(rad(p.theta)))} J`],
      ],
      curves: [radial
        ? { title: 'Deflection, degrees', x: 'current (mA)', from: 0, to: 20, at: p.I, f: I => (coil({ ...p, I }).deflection * 180) / Math.PI }
        : { title: 'Torque, N m', x: 'angle (°)', from: 0, to: 180, at: p.theta, f: theta => coil({ ...p, theta }).torque }],
    }
  },
}

// ---- magnetic materials ----

export const MATERIALS = [
  { name: 'Diamagnetic (bismuth)', chi: -1.66e-4 },
  { name: 'Paramagnetic (aluminium)', chi: 2.2e-5 },
  { name: 'Ferromagnetic (soft iron)', chi: 5000 },
]

export const materialsLab: Lab = {
  controls: [pick('kind', 'Material', MATERIALS.map(m => m.name), 1), slider('H', 'Magnetising field H', 1000, 0, 5000, 100, 'A/m')],
  view(p) {
    const m = MATERIALS[p.kind]
    const M = m.chi * p.H
    const B = MU0 * (p.H + M)
    // schematic of how much the specimen draws field lines in or pushes them out
    const bend = [-24, 24, 60][p.kind]
    const shapes: Shape[] = [rect(280, 160, 240, 180, '#2A2D33', MUTE)]
    for (let i = -3; i <= 3; i++) {
      const y = 250 + i * 40
      const inner = Math.abs(i) <= 2 ? 250 + i * 40 - Math.sign(i) * bend * (Math.abs(i) / 2) : y
      shapes.push(path(trail(0, 1, 60, u => [40 + u * 720, y + (inner - y) * Math.exp(-(((u - 0.5) / 0.22) ** 4))]), '#2F6A73'))
    }
    shapes.push(text(400, 60, p.kind === 0 ? 'field lines pushed out slightly' : p.kind === 1 ? 'field lines drawn in slightly' : 'field lines crowd strongly into it', ACC), text(400, 440, 'sketch of the pattern, bending exaggerated', MUTE))
    return {
      shapes,
      equations: [
        ['Definitions', 'M = χ H , B = μ_0 ( H + M )', `M = ${fmt(M)} A/m,  B = ${fmt(B)} T`],
        ['Relative permeability', 'μ_r = 1 + χ', `χ = ${m.chi}, μ_r = ${fmt(1 + m.chi)}`],
        p.kind === 0 ? ['Diamagnetism', 'χ < 0', 'weak, in all matter, independent of temperature']
          : p.kind === 1 ? ['Curie’s law', 'χ = [C|T]', 'atomic moments line up against thermal disorder']
            : ['Curie–Weiss law above T_C', 'χ = [C|T − T_C]', 'below T_C domains align; B then depends on history (hysteresis), not modelled here'],
      ],
      curves: p.kind === 2 ? [] : [{ title: 'Magnetisation, A/m', x: 'H (A/m)', from: 0, to: 5000, at: p.H, f: H => m.chi * H }],
    }
  },
}

// ---- rod on rails ----

export function rod(p: P, t: number) {
  const k = (p.B * p.L) ** 2 / p.R // braking force per m/s
  const pushed = p.mode === 0
  const v = pushed ? p.v : p.v * Math.exp((-k * t) / p.m)
  const x = pushed ? p.v * t : ((p.v * p.m) / (k || 1)) * (1 - Math.exp((-k * t) / p.m))
  const emf = p.B * p.L * v
  return { v, x: k === 0 && !pushed ? p.v * t : x, emf, I: emf / p.R, F: k * v, P: (emf * emf) / p.R }
}

export const rodLab: Lab = {
  duration: 5,
  controls: [
    pick('mode', 'Rod', ['Pulled at steady speed', 'Given a push and let go']),
    slider('B', 'Field into the page', 1, 0, 2, 0.1, 'T'),
    slider('L', 'Rail separation', 0.5, 0.2, 1, 0.1, 'm'),
    slider('R', 'Resistance', 2, 0.5, 10, 0.5, 'Ω'),
    slider('v', 'Speed', 2, 0.5, 5, 0.5, 'm/s'),
    slider('m', 'Rod mass', 0.2, 0.1, 2, 0.1, 'kg'),
  ],
  view(p, t) {
    const c = rod(p, t)
    const S = 22, h = p.L * 220
    const x = 220 + ((c.x * S) % 500)
    const top = 250 - h / 2, bottom = 250 + h / 2
    const shapes: Shape[] = []
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) if (p.B > 0) shapes.push(text(130 + i * 82, 90 + j * 110, '×', '#2F6A73'))
    shapes.push(line(150, top, 760, top, INK, { w: 2 }), line(150, bottom, 760, bottom, INK, { w: 2 }), line(150, top, 150, bottom, INK), rect(136, 225, 28, 50, '#2A2D33', INK), text(112, 255, 'R'), line(x, top - 10, x, bottom + 10, BLUE, { w: 6 }))
    shapes.push(arrow(x, 250, x + c.v * 20, 250, VEL, 'v'))
    if (c.F > 1e-6) {
      shapes.push(arrow(x, 290, x - clamp(c.F * 80, 15, 150), 290, FORCE, 'BIL'))
      if (p.mode === 0) shapes.push(arrow(x, 320, x + clamp(c.F * 80, 15, 150), 320, ACC, 'pull'))
      shapes.push(arrow(x - 12, bottom - 10, x - 12, top + 10, ACC, 'I'))
    }
    return {
      shapes,
      equations: [
        ['Faraday’s law', 'ε = − [d Φ|d t]', `flux changes as the loop grows: ε = ${fmt(c.emf)} V`],
        ['Motional emf', 'ε = B L v', `I = ${fmt(c.I)} A`],
        ['Lenz’s law', 'F = [B^2 L^2 v|R]', `${fmt(c.F)} N against the motion; eddy currents brake the same way`],
        ['Energy', 'F v = I^2 R', `${fmt(c.P)} W turned into heat`],
        ...(p.mode === 1 ? [['Slowing down', 'v = v_0 e^{− B^2 L^2 t / m R}', p.B > 0 ? `stops after ${fmt((p.v * p.m * p.R) / (p.B * p.L) ** 2)} m` : 'no field, no braking'] as [string, string, string]] : []),
      ],
      curves: [
        { title: 'Speed, m/s', x: 'time (s)', from: 0, to: 5, at: t, f: u => rod(p, u).v },
        { title: 'Current, A', x: 'time (s)', from: 0, to: 5, at: t, f: u => rod(p, u).I },
      ],
    }
  },
}

// ---- generator ----

export function generator(p: P, t: number) {
  const w = 2 * Math.PI * p.f
  const peak = p.N * p.B * (p.A / 1e4) * w
  return { w, peak, flux: p.B * (p.A / 1e4) * Math.cos(w * t), emf: peak * Math.sin(w * t), rms: peak / Math.SQRT2 }
}

export const generatorLab: Lab = {
  duration: 8,
  controls: [
    slider('N', 'Turns', 100, 10, 500, 10),
    slider('B', 'Field', 0.2, 0.05, 1, 0.05, 'T'),
    slider('A', 'Coil area', 200, 50, 500, 10, 'cm²'),
    slider('f', 'Rotation rate', 50, 5, 100, 5, 'Hz'),
  ],
  view(p, t) {
    const slow = t / (4 * p.f) // one turn every four seconds of playback
    const c = generator(p, slow)
    const a = c.w * slow
    const shapes: Shape[] = [rect(40, 130, 50, 240, '#4A2E28', FORCE), text(65, 255, 'N', FORCE), rect(430, 130, 50, 240, '#1F2F4A', BLUE), text(455, 255, 'S', BLUE)]
    for (let y = 160; y <= 340; y += 60) shapes.push(arrow(100, y, 420, y, '#2F6A73'))
    const dx = 110 * Math.sin(a), dy = 110 * Math.cos(a)
    shapes.push(line(260 - dx, 250 - dy, 260 + dx, 250 + dy, INK, { w: 4 }), circle(260 + dx, 250 + dy, 9, '#2A2D33', ACC), circle(260 - dx, 250 - dy, 9, '#2A2D33', ACC))
    // the output trace over the last two turns
    const period = 1 / p.f
    shapes.push(line(520, 250, 780, 250, LINE), path(trail(0, 1, 120, u => [520 + u * 260, 250 - (generator(p, slow - (1 - u) * 2 * period).emf / c.peak) * 90]), VEL, { w: 2 }), circle(780, 250 - (c.emf / c.peak) * 90, 5, VEL, VEL))
    shapes.push(text(650, 380, 'emf over the last two turns', MUTE), text(260, 430, 'coil seen end on, slowed', MUTE))
    return {
      shapes,
      equations: [
        ['Flux through the coil', 'Φ = B A cos ω t', `${fmt(c.flux)} Wb per turn`],
        ['Generated emf', 'ε = N B A ω sin ω t', `now ${fmt(c.emf)} V`],
        ['Peak and rms', 'ε_0 = N B A ω , ε_{rms} = [ε_0|sqrt{2}]', `${fmt(c.peak)} V and ${fmt(c.rms)} V at ${p.f} Hz`],
        ['Rotating rod instead', 'ε = [1|2] B ω l^2', 'about one end, in a field along the axis'],
      ],
      curves: [{ title: 'emf, V', x: 'time (ms)', from: 0, to: 2000 / p.f, at: ((slow * 1000) % (2000 / p.f)), f: ms => generator(p, ms / 1000).emf }],
    }
  },
}

// ---- transformer and transmission ----

export function transformer(p: P) {
  const Vs = (p.Vp * p.Ns) / p.Np
  const out = p.P * 1000
  const Is = out / Vs
  const input = out / (p.eff / 100)
  return { Vs, Is, Ip: input / p.Vp, input, loss: Is * Is * p.r }
}

export const transformerLab: Lab = {
  controls: [
    slider('Vp', 'Primary voltage', 230, 50, 500, 10, 'V'),
    slider('Np', 'Primary turns', 200, 50, 1000, 50),
    slider('Ns', 'Secondary turns', 2000, 50, 5000, 50),
    slider('P', 'Power delivered', 5, 0.5, 50, 0.5, 'kW'),
    slider('eff', 'Efficiency', 95, 70, 100, 1, '%'),
    slider('r', 'Resistance of the line', 2, 0.5, 20, 0.5, 'Ω'),
  ],
  view(p) {
    const c = transformer(p)
    const shapes: Shape[] = [rect(250, 130, 300, 240, '#2A2D33', MUTE), rect(310, 180, 180, 140, '#17181C', MUTE)]
    const turns = (x: number, n: number, colour: string) => {
      const k = clamp(Math.round(n / 150), 2, 18)
      for (let i = 0; i < k; i++) shapes.push(line(x - 12, 185 + (i * 130) / k, x + 72, 185 + (i * 130) / k + 5, colour, { w: 2 }))
    }
    turns(250, p.Np, FORCE); turns(490, p.Ns, BLUE)
    shapes.push(text(170, 240, `${p.Vp} V`, FORCE), text(170, 265, `${fmt(c.Ip)} A`, FORCE), text(640, 240, `${fmt(c.Vs)} V`, BLUE), text(640, 265, `${fmt(c.Is)} A`, BLUE))
    shapes.push(text(400, 90, c.Vs > p.Vp ? 'step-up' : c.Vs < p.Vp ? 'step-down' : 'isolating', ACC), text(400, 420, 'works on changing current only', MUTE))
    return {
      shapes,
      equations: [
        ['Turns ratio', '[V_s|V_p] = [N_s|N_p]', `V_s = ${fmt(c.Vs)} V`],
        ['Efficiency', 'η = [V_s I_s|V_p I_p]', `input ${fmt(c.input / 1000)} kW`],
        ['Loss sent down a line', 'P_{loss} = I_s^2 r', `${fmt(c.loss)} W: higher voltage, much less loss`],
        ['Mutual inductance', 'ε_2 = − M [d I_1|d t] , M = [μ_0 N_1 N_2 A|l]', 'the primary induces the secondary through shared flux'],
        ['Self inductance', 'ε = − L [d I|d t] , L = [μ_0 N^2 A|l]', 'energy stored U = ½LI²'],
      ],
      curves: [{ title: 'Line loss, W', x: 'secondary turns', from: 50, to: 5000, at: p.Ns, f: Ns => transformer({ ...p, Ns }).loss }],
    }
  },
}
