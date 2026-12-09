// Units and measurement, solids and heat, electromagnetic waves, semiconductors.
import { ACC, arrow, BLUE, circle, clamp, FIELD, fmt, FORCE, G, INK, line, LINE, MUTE, path, pick, rect, slider, text, trail, VEL, type Eq, type Lab, type P, type Shape } from './lab.ts'

// ---- vernier calipers and screw gauge ----

const TOOLS = ['Vernier calipers', 'Screw gauge']
/** least count in mm: 10 vernier divisions on 9 mm, or 100 circle divisions on a 0.5 mm pitch */
export function gauge(p: P) {
  const lc = p.tool ? 0.005 : 0.1
  const main = p.tool ? 0.5 : 1
  const observed = Math.max(0, Math.round((p.length + p.zero * lc) / lc) * lc)
  const msr = Math.floor(observed / main + 1e-9) * main
  const division = Math.round((observed - msr) / lc)
  return { lc, msr, division, observed, corrected: observed - p.zero * lc }
}

export const gaugeLab: Lab = {
  controls: [
    pick('tool', 'Instrument', TOOLS),
    slider('length', 'True size of the object', 7.3, 0, 20, 0.005, 'mm'),
    slider('zero', 'Zero error', 0, -8, 8, 1, 'divisions'),
  ],
  view(p) {
    const c = gauge(p)
    const S = 28, x0 = 80
    const shapes: Shape[] = [rect(x0, 180, 640, 50, '#22242A', LINE)]
    for (let mm = 0; mm <= 22; mm++) {
      shapes.push(line(x0 + mm * S, 230, x0 + mm * S, mm % 5 ? 218 : 208))
      if (mm % 5 === 0) shapes.push(text(x0 + mm * S, 200, String(mm), MUTE))
    }
    if (p.tool === 0) {
      // vernier: 10 divisions spanning 9 mm, its zero at the observed reading
      shapes.push(rect(x0 + c.observed * S - 6, 232, 9 * S + 14, 60, '#2C3a4F', BLUE))
      for (let i = 0; i <= 10; i++) {
        const x = x0 + (c.observed + i * 0.9) * S
        shapes.push(line(x, 232, x, 252, i === c.division % 10 ? ACC : INK, { w: i === c.division % 10 ? 3 : 1 }))
        if (i % 5 === 0) shapes.push(text(x, 274, String(i), MUTE))
      }
      shapes.push(text(400, 340, `vernier line ${c.division % 10} lines up with a main-scale line`, ACC))
    } else {
      // screw gauge: thimble edge at the reading, circular scale opened out around the reference line
      const edge = x0 + c.observed * S
      shapes.push(rect(edge, 150, 130, 220, '#2C3a4F', BLUE), line(x0, 230, edge + 40, 230, ACC, { w: 2 }))
      for (let k = -6; k <= 6; k++) {
        const d = ((c.division + k) % 100 + 100) % 100
        shapes.push(line(edge, 230 - k * 16, edge + (d % 5 ? 16 : 28), 230 - k * 16, k === 0 ? ACC : INK, { w: k === 0 ? 3 : 1 }))
        if (d % 5 === 0) shapes.push(text(edge + 52, 235 - k * 16, String(d), MUTE))
      }
      shapes.push(text(400, 420, `circular division ${c.division} is on the reference line; pitch 0.5 mm, 100 divisions`, ACC))
    }
    return {
      shapes,
      equations: [
        ['Least count', p.tool ? 'LC = [pitch|circular divisions]' : 'LC = 1 MSD − 1 VSD', `LC = ${c.lc} mm`],
        ['Observed reading', 'R = MSR + n × LC', `${fmt(c.msr)} + ${c.division} × ${c.lc} = ${c.observed.toFixed(p.tool ? 3 : 1)} mm`],
        ['Correct for zero error', 'true = R − zero error', `${c.observed.toFixed(p.tool ? 3 : 1)} − (${(p.zero * c.lc).toFixed(3)}) = ${c.corrected.toFixed(p.tool ? 3 : 1)} mm`],
      ],
      curves: [],
    }
  },
}

// ---- errors in g from a pendulum ----

export function pendulumError(p: P) {
  const T = p.t / p.n
  const g = (4 * Math.PI ** 2 * (p.L / 100)) / (T * T)
  const fraction = (p.dL / 10) / p.L + (2 * p.dt) / p.t
  return { T, g, fraction, dg: g * fraction }
}

export const errorLab: Lab = {
  controls: [
    slider('L', 'Length L', 100, 20, 200, 1, 'cm'),
    slider('dL', 'Least count of the scale', 1, 0.1, 10, 0.1, 'mm'),
    slider('n', 'Oscillations timed', 20, 1, 100, 1),
    slider('t', 'Total time', 40.2, 5, 300, 0.1, 's'),
    slider('dt', 'Least count of the stopwatch', 0.1, 0.01, 1, 0.01, 's'),
  ],
  view(p) {
    const c = pendulumError(p)
    const partL = (p.dL / 10 / p.L) * 100, partT = ((2 * p.dt) / p.t) * 100
    const scale = 400 / Math.max(partL, partT, 0.01)
    return {
      shapes: [
        text(400, 80, `g = ${c.g.toFixed(2)} ± ${c.dg.toFixed(2)} m/s²`),
        text(150, 205, 'from length', MUTE), rect(230, 190, partL * scale, 24, FIELD, FIELD), text(250 + partL * scale + 30, 207, `${partL.toFixed(2)} %`),
        text(150, 265, 'from time', MUTE), rect(230, 250, partT * scale, 24, ACC, ACC), text(250 + partT * scale + 30, 267, `${partT.toFixed(2)} %`),
        text(400, 360, 'Time more oscillations to shrink the timing error', MUTE),
      ],
      equations: [
        ['Pendulum', 'g = [4 π^2 L|T^2] , T = [t|n]', `T = ${fmt(c.T)} s`],
        ['Errors of powers add', '[Δ g|g] = [Δ L|L] + 2 [Δ t|t]', `${(c.fraction * 100).toFixed(2)} %`],
        ['General rule', 'Z = [a^p b^q|c^r] ⇒ [Δ Z|Z] = p [Δ a|a] + q [Δ b|b] + r [Δ c|c]'],
        ['Result', 'g ± Δ g', `${c.g.toFixed(2)} ± ${c.dg.toFixed(2)} m/s²`],
        ['Significant figures in products and quotients', '4.2 × 1.37 = 5.8', 'keep as many as the least precise factor has: 5.754 becomes 5.8'],
        ['Significant figures in sums', '12.11 + 1.3 = 13.4', 'keep the fewest decimal places'],
      ],
      curves: [{ title: 'Percentage error in g', x: 'oscillations timed', from: 1, to: 100, at: p.n, f: n => pendulumError({ ...p, n, t: c.T * n }).fraction * 100 }],
    }
  },
}

// ---- dimensions ----

/** exponents of M, L, T, A, K */
export const QUANTITIES: [name: string, dims: number[], from: string][] = [
  ['Velocity', [0, 1, -1, 0, 0], 'length ÷ time'],
  ['Force', [1, 1, -2, 0, 0], 'mass × acceleration'],
  ['Energy or torque', [1, 2, -2, 0, 0], 'force × length'],
  ['Power', [1, 2, -3, 0, 0], 'energy ÷ time'],
  ['Pressure or stress', [1, -1, -2, 0, 0], 'force ÷ area'],
  ['Gravitational constant G', [-1, 3, -2, 0, 0], 'F r² ÷ m²'],
  ['Planck constant h', [1, 2, -1, 0, 0], 'energy ÷ frequency'],
  ['Viscosity η', [1, -1, -1, 0, 0], 'F ÷ (6π r v)'],
  ['Surface tension', [1, 0, -2, 0, 0], 'force ÷ length'],
  ['Charge', [0, 0, 1, 1, 0], 'current × time'],
  ['Potential difference', [1, 2, -3, -1, 0], 'energy ÷ charge'],
  ['Resistance', [1, 2, -3, -2, 0], 'V ÷ I'],
  ['Capacitance', [-1, -2, 4, 2, 0], 'Q ÷ V'],
  ['Inductance', [1, 2, -2, -2, 0], 'V ÷ (dI/dt)'],
  ['Magnetic field B', [1, 0, -2, -1, 0], 'F ÷ (q v)'],
  ['Permittivity ε₀', [-1, -3, 4, 2, 0], 'q² ÷ (4π F r²)'],
  ['Permeability μ₀', [1, 1, -2, -2, 0], 'from B = μ₀ I ÷ 2πr'],
  ['Boltzmann constant', [1, 2, -2, 0, -1], 'energy ÷ temperature'],
]
export const dimensions = (d: number[]) => ['M', 'L', 'T', 'A', 'K'].map((s, i) => (d[i] ? `${s}^{${d[i]}}` : '')).join(' ').trim() || '1'

export const dimensionLab: Lab = {
  controls: [pick('q', 'Quantity', QUANTITIES.map(q => q[0]))],
  view(p) {
    const [name, d, from] = QUANTITIES[p.q]
    const names = ['mass M', 'length L', 'time T', 'current A', 'temperature K']
    const shapes: Shape[] = [text(400, 60, name)]
    d.forEach((e, i) => {
      const x = 140 + i * 130
      shapes.push(rect(x - 25, e > 0 ? 260 - e * 30 : 260, 50, Math.abs(e) * 30, e > 0 ? FIELD : FORCE, 'none'))
      shapes.push(text(x, 430, names[i], MUTE), text(x, 460, String(e)))
    })
    shapes.push(line(80, 260, 720, 260, MUTE))
    return {
      shapes,
      equations: [
        ['Dimensional formula', `dim = ${dimensions(d)}`, `from ${from}`],
        ['Homogeneity', 'dim LHS = dim RHS', 'every term of an equation has the same dimensions'],
        ['Deriving a formula', 'T ∝ L^a g^b m^c ⇒ a = [1|2] , b = − [1|2] , c = 0', 'compare the powers of M, L and T on both sides'],
        ['Limits', 'T = 2 π sqrt{[l|g]}', 'dimensions give sqrt(l/g), never the pure number 2π'],
      ],
      curves: [],
    }
  },
}

// ---- stretching a wire ----

const METALS = [{ name: 'Steel', Y: 200, B: 160, S: 80 }, { name: 'Copper', Y: 120, B: 140, S: 45 }, { name: 'Brass', Y: 100, B: 110, S: 37 }, { name: 'Aluminium', Y: 70, B: 76, S: 26 }]

export function wire(p: P) {
  const metal = METALS[p.metal]
  const F = p.load * G
  const A = (Math.PI * (p.d / 1000) ** 2) / 4
  const stress = F / A
  const strain = stress / (metal.Y * 1e9)
  const dL = strain * p.L
  return { metal, F, A, stress, strain, dL, energy: (F * dL) / 2 }
}

export const wireLab: Lab = {
  controls: [
    pick('metal', 'Metal', METALS.map(m => m.name)),
    slider('L', 'Length', 2, 0.5, 5, 0.1, 'm'),
    slider('d', 'Diameter', 0.5, 0.2, 2, 0.05, 'mm'),
    slider('load', 'Hanging mass', 5, 0, 20, 0.5, 'kg'),
  ],
  view(p) {
    const c = wire(p)
    const stretch = clamp(c.dL * 1000 * 8, 0, 160) // drawn far larger than life
    const bottom = 200 + stretch
    return {
      shapes: [
        line(250, 40, 550, 40, MUTE, { w: 6 }),
        line(400, 40, 400, bottom, INK, { w: Math.max(1, p.d * 3) }),
        line(360, 200, 440, 200, MUTE, { dash: true }),
        rect(360, bottom, 80, 50, '#2A2D33'), text(400, bottom + 31, `${fmt(p.load)} kg`),
        arrow(400, bottom + 50, 400, bottom + 50 + Math.min(80, p.load * 5), FORCE, 'Mg'),
        text(560, bottom, `ΔL = ${fmt(c.dL * 1000)} mm`, ACC),
        text(400, 480, 'stretch drawn much larger than life; valid below the elastic limit', MUTE),
      ],
      equations: [
        ['Stress', 'σ = [F|A]', `σ = ${fmt(c.stress / 1e6)} MPa`],
        ['Hooke’s law', 'Y = [stress|strain] = [F L|A Δ L]', `Y = ${c.metal.Y} GPa,  strain = ${fmt(c.strain)}`],
        ['Extension', 'Δ L = [M g L|π r^2 Y]', `ΔL = ${fmt(c.dL * 1000)} mm`],
        ['Energy stored', 'U = [1|2] F Δ L', `U = ${fmt(c.energy)} J`],
        ['Bulk and shear moduli', 'B = − [Δ P|Δ V / V] , η = [shear stress|shear angle]', `${c.metal.name}: B = ${c.metal.B} GPa, η = ${c.metal.S} GPa`],
      ],
      curves: [
        { title: 'Extension, mm', x: 'mass (kg)', from: 0, to: 20, at: p.load, f: load => wire({ ...p, load }).dL * 1000 },
        { title: 'Stress, MPa', x: 'strain × 1000', from: 0, to: 3, f: u => c.metal.Y * u },
      ],
    }
  },
}

// ---- calorimetry ----

const SAMPLES = [{ name: 'Copper', c: 385 }, { name: 'Aluminium', c: 900 }, { name: 'Iron', c: 450 }, { name: 'Lead', c: 128 }, { name: 'Ice at 0 °C', c: 0 }]
export const CW = 4186, LF = 334000

/** a sample (hot metal, or ice at 0 °C) dropped into water; no losses */
export function mix(p: P) {
  const mw = p.mw / 1000, ms = p.ms / 1000
  if (p.sample === 4) {
    const available = mw * CW * p.Tw // heat the water can give cooling to 0
    const melted = Math.min(ms, available / LF)
    const T = melted < ms ? 0 : (available - ms * LF) / ((mw + ms) * CW)
    return { T, melted, Q: melted * LF + (melted === ms ? ms * CW * T : 0) }
  }
  const c = SAMPLES[p.sample].c
  const T = (ms * c * p.Ts + mw * CW * p.Tw) / (ms * c + mw * CW)
  return { T, melted: 0, Q: ms * c * (p.Ts - T) }
}

export const calorimetryLab: Lab = {
  controls: [
    pick('sample', 'Sample', SAMPLES.map(s => s.name)),
    slider('ms', 'Sample mass', 200, 10, 1000, 10, 'g'),
    slider('Ts', 'Sample temperature (metals)', 100, 0, 300, 5, '°C'),
    slider('mw', 'Water mass', 300, 50, 1000, 10, 'g'),
    slider('Tw', 'Water temperature', 25, 0, 90, 1, '°C'),
  ],
  view(p) {
    const c = mix(p)
    const ice = p.sample === 4
    const level = 100 + p.mw / 8
    const column = (x: number, T: number, label: string): Shape[] => [
      rect(x, 100, 18, 250, 'none', LINE), rect(x, 350 - clamp(T, 0, 300) * 0.8, 18, clamp(T, 0, 300) * 0.8, FORCE, 'none'),
      text(x + 9, 380, `${fmt(T)} °C`), text(x + 9, 400, label, MUTE),
    ]
    return {
      shapes: [
        rect(300, 400 - level, 200, level, 'rgba(95,211,227,0.15)', FIELD),
        path([[300, 150], [300, 400], [500, 400], [500, 150]]),
        ...(ice ? [rect(370, 400 - level - 20, 20 + (p.ms - c.melted * 1000) / 16, p.ms - c.melted * 1000 > 0 ? 30 : 0, '#BFD9E8', INK)] : [rect(370, 360, 40 + p.ms / 25, 40, '#8A6A55')]),
        ...column(150, ice ? 0 : p.Ts, 'sample'),
        ...column(230, p.Tw, 'water'),
        ...column(580, c.T, 'final'),
      ],
      equations: ice
        ? [
          ['Heat lost = heat gained', 'm_w c_w ( T_w − T ) = m L_f + m c_w T'],
          ['Latent heat of fusion', 'Q = m L_f', `L_f = 334 kJ/kg,  melted ${fmt(c.melted * 1000)} g of ${p.ms} g`],
          ['Final temperature', 'T ≥ 0', `${fmt(c.T)} °C${c.melted < p.ms / 1000 ? ', ice remains' : ''}`],
        ]
        : [
          ['Method of mixtures', 'm_s c_s ( T_s − T ) = m_w c_w ( T − T_w )', `c_s = ${SAMPLES[p.sample].c}, c_w = ${CW} J/(kg K)`],
          ['Final temperature', 'T = [m_s c_s T_s + m_w c_w T_w|m_s c_s + m_w c_w]', `T = ${fmt(c.T)} °C`],
          ['Heat exchanged', 'Q = m c Δ T', `${fmt(c.Q)} J`],
        ],
      curves: [{ title: 'Final temperature, °C', x: 'sample mass (g)', from: 10, to: 1000, at: p.ms, f: ms => mix({ ...p, ms }).T }],
    }
  },
}

// ---- conduction, radiation, cooling, expansion ----

const SOLIDS = [{ name: 'Copper', k: 400, a: 17 }, { name: 'Aluminium', k: 237, a: 23 }, { name: 'Steel', k: 50, a: 12 }, { name: 'Glass', k: 1, a: 9 }, { name: 'Wood', k: 0.15, a: 5 }]
export function conduction(p: P) {
  const R1 = p.L1 / 100 / (SOLIDS[p.m1].k * 0.01), R2 = p.L2 / 100 / (SOLIDS[p.m2].k * 0.01) // area 100 cm²
  const H = (p.Th - p.Tc) / (R1 + R2)
  return { R1, R2, H, mid: p.Th - H * R1 }
}

export const conductionLab: Lab = {
  controls: [
    pick('m1', 'Left slab', SOLIDS.map(s => s.name), 0),
    pick('m2', 'Right slab', SOLIDS.map(s => s.name), 2),
    slider('L1', 'Left thickness', 20, 1, 50, 1, 'cm'),
    slider('L2', 'Right thickness', 20, 1, 50, 1, 'cm'),
    slider('Th', 'Hot face', 100, 20, 500, 5, '°C'),
    slider('Tc', 'Cold face', 0, -50, 20, 5, '°C'),
  ],
  view(p) {
    const c = conduction(p)
    const total = p.L1 + p.L2
    const w1 = (p.L1 / total) * 600
    const T = (x: number) => (x <= p.L1 ? p.Th + ((c.mid - p.Th) * x) / p.L1 : c.mid + ((p.Tc - c.mid) * (x - p.L1)) / p.L2)
    const py = (v: number) => 190 - ((v - p.Tc) / (p.Th - p.Tc || 1)) * 140
    return {
      shapes: [
        rect(100, 260, w1, 120, '#3a2f2a'), rect(100 + w1, 260, 600 - w1, 120, '#2a3340'),
        text(100 + w1 / 2, 325, SOLIDS[p.m1].name), text(100 + w1 + (600 - w1) / 2, 325, SOLIDS[p.m2].name),
        path([[100, py(p.Th)], [100 + w1, py(c.mid)], [700, py(p.Tc)]], ACC, { w: 2 }),
        text(60, py(p.Th), `${fmt(p.Th)}°`), text(740, py(p.Tc), `${fmt(p.Tc)}°`), text(100 + w1, py(c.mid) - 12, `${fmt(c.mid)}°`, ACC),
        arrow(120, 420, 680, 420, FORCE, 'H'),
      ],
      equations: [
        ['Fourier’s law', 'H = [k A Δ T|L]', 'area 100 cm²'],
        ['Slabs in series add resistance', 'R = [L|k A] , H = [T_h − T_c|R_1 + R_2]', `H = ${fmt(c.H)} W`],
        ['Junction temperature', 'T_j = T_h − H R_1', `${fmt(c.mid)} °C`],
        ['Thermal expansion of the left slab', 'Δ L = L α Δ T', `α = ${SOLIDS[p.m1].a}×10⁻⁶ /K: ${fmt(p.L1 * 10 * SOLIDS[p.m1].a * 1e-6 * (p.Th - p.Tc))} mm over this temperature range`],
      ],
      curves: [{ title: 'Temperature through the wall, °C', x: 'depth (cm)', from: 0, to: total, f: T }],
    }
  },
}

export const SIGMA = 5.67e-8
export const planck = (nm: number, T: number) => {
  const l = nm * 1e-9
  return (2 * 6.626e-34 * 2.998e8 ** 2) / l ** 5 / (Math.exp((6.626e-34 * 2.998e8) / (l * 1.381e-23 * T)) - 1)
}

export const radiationLab: Lab = {
  duration: 8,
  controls: [
    slider('T', 'Body temperature', 800, 300, 6000, 50, 'K'),
    slider('Ts', 'Surroundings', 300, 200, 300, 5, 'K'),
    slider('e', 'Emissivity', 0.9, 0.05, 1, 0.05),
    slider('k', 'Cooling constant (Newton)', 0.3, 0.05, 1, 0.05, '/min'),
  ],
  view(p, t) {
    const peak = 2.898e6 / p.T // nm
    const power = p.e * SIGMA * (p.T ** 4 - p.Ts ** 4)
    const to = peak * 5
    const top = planck(peak, p.T)
    const minutes = (t / 8) * 10
    const cooled = p.Ts + (p.T - p.Ts) * Math.exp(-p.k * minutes)
    const glow = p.T > 4000 ? '#F3F1FF' : p.T > 2000 ? '#FFC98A' : p.T > 900 ? '#C9603F' : '#4A3A38'
    return {
      shapes: [
        circle(180, 200, 60, glow), text(180, 290, `${fmt(p.T)} K`, MUTE),
        arrow(380, 420, 760, 420, MUTE, 'λ'),
        arrow(380, 420, 380, 60, MUTE, ''),
        path(trail(to / 200, to, 200, nm => [380 + (nm / to) * 360, 420 - (planck(nm, p.T) / top) * 330]), ACC, { w: 2 }),
        line(380 + 0.2 * 360, 420, 380 + 0.2 * 360, 90, MUTE, { dash: true }),
        text(450, 80, `peak ${fmt(peak)} nm`, MUTE),
        text(180, 370, `after ${minutes.toFixed(1)} min: ${fmt(cooled)} K`, FIELD),
      ],
      equations: [
        ['Stefan–Boltzmann law', 'P = e σ A ( T^4 − T_s^4 )', `net ${fmt(power)} W per m²`],
        ['Wien’s law', 'λ_{max} T = b', `b = 2.9×10⁻³ m K, λ_max = ${fmt(peak)} nm`],
        ['Newton’s law of cooling', 'T = T_s + ( T_0 − T_s ) e^{− k t}', `valid for small differences; ${fmt(cooled)} K now`],
      ],
      curves: [
        { title: 'Temperature while cooling, K', x: 'time (min)', from: 0, to: 10, at: minutes, f: m => p.Ts + (p.T - p.Ts) * Math.exp(-p.k * m) },
        { title: 'Net power radiated, W/m²', x: 'T (K)', from: 300, to: 6000, at: p.T, f: T => p.e * SIGMA * (T ** 4 - p.Ts ** 4) },
      ],
    }
  },
}

// ---- displacement current in a charging capacitor ----

const EPS0 = 8.854e-12, MU0 = 4e-7 * Math.PI

export function charging(p: P, time: number) {
  const radius = p.radius / 100, gap = p.gap / 1000
  const C = (EPS0 * Math.PI * radius ** 2) / gap
  const tau = p.R * 1000 * C
  const I = (p.V / (p.R * 1000)) * Math.exp(-time / tau)
  const q = C * p.V * (1 - Math.exp(-time / tau))
  const E = q / (EPS0 * Math.PI * radius ** 2)
  return { C, tau, I, q, E, radius, B: (r: number) => (MU0 * I * Math.min(r, radius * radius / Math.max(r, 1e-9))) / (2 * Math.PI * radius * radius) }
}

export const displacementLab: Lab = {
  duration: 6,
  controls: [
    slider('V', 'Battery', 100, 10, 500, 10, 'V'),
    slider('R', 'Resistance', 10, 1, 100, 1, 'kΩ'),
    slider('radius', 'Plate radius', 10, 2, 30, 1, 'cm'),
    slider('gap', 'Plate gap', 2, 0.5, 10, 0.5, 'mm'),
  ],
  view(p, t) {
    const tau = charging(p, 0).tau
    const time = (t / 6) * 5 * tau
    const c = charging(p, time)
    const fill = c.q / (c.C * p.V)
    const live = c.I / (p.V / (p.R * 1000))
    const shapes: Shape[] = [
      line(330, 90, 330, 410, INK, { w: 8 }), line(470, 90, 470, 410, INK, { w: 8 }),
      arrow(100, 250, 322, 250, VEL, 'I'), arrow(478, 250, 700, 250, VEL, 'I'),
    ]
    for (let y = 120; y <= 380; y += 52) {
      if (fill > 0.02) shapes.push(arrow(338, y, 338 + 124 * fill, y, FIELD, ''))
      shapes.push(text(318, y, '+', FORCE), text(484, y, '−', BLUE))
    }
    for (const r of [60, 120]) shapes.push({ k: 'circle', x: 400, y: 250, r, c: ACC, w: Math.max(0.3, 2.5 * live), dash: true })
    shapes.push(text(400, 450, 'E grows between the plates, so a magnetic field circles it as it does the wire', MUTE))
    return {
      shapes,
      equations: [
        ['Displacement current', 'I_d = ε_0 [d Φ_E|d t]', `I_d = ${fmt(c.I * 1000)} mA, the same as in the wire`],
        ['Ampère–Maxwell law', '∮ B d l = μ_0 ( I_c + I_d )'],
        ['Between the plates (r < R)', 'B = [μ_0 I r|2 π R^2]', `at the rim B = ${fmt(c.B(c.radius) * 1e9)} nT`],
        ['Capacitor', 'C = [ε_0 A|d] , τ = R C', `C = ${fmt(c.C * 1e12)} pF, τ = ${fmt(tau * 1e9)} ns, E = ${fmt(c.E / 1000)} kV/m`],
      ],
      curves: [
        { title: 'Current, mA', x: 't ÷ τ', from: 0, to: 5, at: time / tau, f: u => charging(p, u * tau).I * 1000 },
        { title: 'B at radius r (nT)', x: 'r ÷ plate radius', from: 0, to: 3, f: u => c.B(u * c.radius) * 1e9 },
      ],
    }
  },
}

// ---- electromagnetic spectrum ----

export const BANDS: [name: string, above: number, source: string, use: string][] = [
  ['Radio waves', 0, 'oscillating currents in aerials', 'broadcasting, communication'],
  ['Microwaves', 3e9, 'klystrons and magnetrons', 'radar, cooking'],
  ['Infrared', 3e11, 'warm bodies, molecular vibration', 'remote controls, thermal imaging'],
  ['Visible light', 4e14, 'electrons changing levels in atoms', 'vision, optics'],
  ['Ultraviolet', 7.9e14, 'very hot bodies, the Sun', 'sterilisation, eye surgery'],
  ['X-rays', 3e16, 'fast electrons stopped by a metal target', 'medical imaging, crystallography'],
  ['Gamma rays', 3e19, 'nuclear decay', 'cancer treatment'],
]
export const band = (f: number) => [...BANDS].reverse().find(b => f >= b[1])!

export const spectrumLab: Lab = {
  duration: 6,
  controls: [
    slider('logf', 'Frequency (power of ten)', 14.7, 4, 22, 0.1, 'log₁₀ Hz'),
    slider('E0', 'Electric field amplitude', 100, 1, 1000, 1, 'V/m'),
  ],
  view(p, t) {
    const f = 10 ** p.logf
    const [name, , source, use] = band(f)
    const phase = (x: number) => Math.sin(x / 40 - t * 3)
    const xs = Array.from({ length: 141 }, (_, i) => i * 5)
    const shapes: Shape[] = [arrow(50, 220, 725, 220, MUTE, 'travel')]
    for (let x = 0; x <= 700; x += 25) {
      shapes.push(line(50 + x, 220, 50 + x, 220 - 100 * phase(x), FIELD, { w: 1 }))
      shapes.push(line(50 + x, 220, 50 + x - 45 * phase(x), 220 + 45 * phase(x), FORCE, { w: 1 }))
    }
    shapes.push(path(xs.map(x => [50 + x, 220 - 100 * phase(x)]), FIELD, { w: 2 }))
    shapes.push(path(xs.map(x => [50 + x - 45 * phase(x), 220 + 45 * phase(x)]), FORCE, { w: 2 }))
    shapes.push(text(80, 80, 'E', FIELD), text(110, 80, 'B', FORCE))
    BANDS.forEach(([label, lo], i) => {
      const a = Math.max(4, Math.log10(lo || 1)), b = i + 1 < BANDS.length ? Math.log10(BANDS[i + 1][1]) : 22
      const px = (v: number) => 50 + ((v - 4) / 18) * 700
      shapes.push(rect(px(a), 400, px(b) - px(a), 26, label === name ? '#3A4A68' : '#22242A', LINE))
      shapes.push(text((px(a) + px(b)) / 2, i % 2 ? 446 : 390, label, label === name ? INK : MUTE))
    })
    shapes.push(line(50 + ((p.logf - 4) / 18) * 700, 396, 50 + ((p.logf - 4) / 18) * 700, 430, ACC, { w: 3 }))
    return {
      shapes,
      equations: [
        ['Wavelength', 'λ = [c|f]', `f = ${f.toExponential(2)} Hz, λ = ${(2.998e8 / f).toExponential(2)} m`],
        ['Transverse: E, B and travel are perpendicular', '[E_0|B_0] = c = [1|sqrt{μ_0 ε_0}]', `B₀ = ${(p.E0 / 2.998e8).toExponential(2)} T`],
        ['Intensity', 'I = [1|2] ε_0 E_0^2 c', `${fmt(0.5 * EPS0 * p.E0 ** 2 * 2.998e8)} W/m²`],
        ['Photon energy', 'E = h f', `${(4.1357e-15 * f).toExponential(2)} eV`],
        ['Band', 'c = f λ', `${name}: from ${source}; used for ${use}`],
      ],
      curves: [],
    }
  },
}

// ---- diode and Zener ----

const VT = 0.02585
const DIODES = [{ name: 'Silicon diode', Is: 1e-12, n: 1, Vz: Infinity }, { name: 'Germanium diode', Is: 1e-6, n: 1, Vz: Infinity }, { name: 'LED (red)', Is: 1e-18, n: 1.7, Vz: Infinity }, { name: 'Zener 5.1 V', Is: 1e-12, n: 1, Vz: 5.1 }]
export const diodeCurrent = (kind: number, v: number) => {
  const d = DIODES[kind]
  const forward = d.Is * (Math.exp(Math.min(v / (d.n * VT), 80)) - 1)
  // breakdown: a second exponential that takes over at the Zener voltage
  return v < 0 ? forward - 1e-6 * Math.exp(Math.min((-v - d.Vz) / 0.04, 40)) : forward
}
/** battery V through resistance R: find the diode voltage where both agree */
export function operating(p: P) {
  let lo = -Math.abs(p.V), hi = Math.abs(p.V)
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2
    if (diodeCurrent(p.kind, mid) * p.R > p.V - mid) hi = mid
    else lo = mid
  }
  return { v: lo, i: (p.V - lo) / p.R }
}

export const diodeLab: Lab = {
  controls: [
    pick('kind', 'Device', DIODES.map(d => d.name)),
    slider('V', 'Supply (negative = reverse bias)', 5, -12, 12, 0.1, 'V'),
    slider('R', 'Series resistance', 330, 50, 2000, 10, 'Ω'),
  ],
  view(p) {
    const c = operating(p)
    const imax = Math.max(0.005, 12 / p.R)
    const px = (v: number) => 560 + v * (v < 0 ? 30 : 90)
    const py = (i: number) => 250 - clamp(i / imax, -1, 1) * 200
    const curve = trail(-7, 2.4, 600, v => [px(v), py(diodeCurrent(p.kind, v))])
    const on = Math.abs(c.i) > 1e-4
    return {
      shapes: [
        arrow(330, 250, 790, 250, MUTE, ''), arrow(560, 470, 560, 30, MUTE, 'I'), text(780, 270, 'V', MUTE),
        path(curve, BLUE, { w: 2 }),
        path(trail(-7, 2.4, 2, v => [px(v), py((p.V - v) / p.R)]).filter(q => q[0] >= 330), ACC, { dash: true }),
        circle(px(c.v), py(c.i), 6, INK),
        path([[60, 330], [60, 150], [110, 150]]), rect(110, 138, 70, 24, '#2A2D33'), text(145, 130, 'R', MUTE),
        path([[180, 150], [250, 150], [250, 220]]),
        path([[232, 220], [268, 220], [250, 255], [232, 220]], INK, { fill: on ? '#5A4A30' : 'none' }),
        line(232, 255, 268, 255, INK, { w: p.kind === 3 ? 3 : 2 }),
        path([[250, 255], [250, 330], [60, 330]]),
        rect(40, 215, 40, 50, '#17181B', 'none'), line(45, 232, 75, 232), line(52, 248, 68, 248, INK, { w: 4 }),
        text(145, 380, `${DIODES[p.kind].name}`, MUTE),
      ],
      equations: [
        ['Diode equation', 'I = I_s ( e^{e V / n k T} − 1 )', `I_s = ${DIODES[p.kind].Is.toExponential(0)} A at 300 K`],
        ['The series resistor’s load line', 'I = [V_s − V|R]'],
        ['Operating point', 'V , I', `V = ${fmt(c.v)} V, I = ${fmt(c.i * 1000)} mA`],
        ['Dynamic resistance', 'r_d = [Δ V|Δ I]', on ? `${fmt(c.v > 0 ? (DIODES[p.kind].n * VT) / Math.abs(c.i) : 0.04 / Math.abs(c.i))} Ω` : 'very large'],
        p.kind === 3 ? ['Zener as a regulator', 'V ≈ V_z in breakdown', 'voltage barely changes while current changes'] : ['Bias', 'I (V > 0) ≫ I (V < 0)', 'forward conducts, reverse blocks'],
      ],
      curves: [{ title: 'Voltage across the device, V', x: 'supply (V)', from: -12, to: 12, at: p.V, f: V => operating({ ...p, V }).v }],
    }
  },
}

// ---- rectifier ----

const RECTIFIERS = ['Half wave', 'Full wave (bridge)']
/** output across the load with 0.7 V per diode, and a smoothing capacitor that discharges between peaks */
export function rectify(p: P, cycles = 4) {
  const n = 800, dt = cycles / p.f / n
  const drop = p.kind ? 1.4 : 0.7
  const out: number[] = []
  let v = 0
  for (let i = 0; i <= n; i++) {
    const s = p.V * Math.sin(2 * Math.PI * p.f * i * dt)
    const source = Math.max(0, (p.kind ? Math.abs(s) : s) - drop)
    const held = p.C > 0 ? v * Math.exp(-dt / (p.R * p.C * 1e-6)) : 0
    v = Math.max(source, held)
    out.push(v)
  }
  return out
}

export const rectifierLab: Lab = {
  duration: 4,
  controls: [
    pick('kind', 'Rectifier', RECTIFIERS, 1),
    slider('V', 'Peak input', 12, 2, 24, 1, 'V'),
    slider('f', 'Frequency', 50, 10, 100, 5, 'Hz'),
    slider('R', 'Load', 1000, 100, 5000, 100, 'Ω'),
    slider('C', 'Smoothing capacitor', 0, 0, 500, 10, 'µF'),
  ],
  view(p, t) {
    const out = rectify(p)
    const px = (i: number) => 60 + (i / 800) * 690
    const input = trail(0, 800, 400, i => [px(i), 130 - Math.sin((2 * Math.PI * 4 * i) / 800) * 80])
    const at = Math.round((t / 4) * 800)
    const late = out.slice(400)
    return {
      shapes: [
        line(60, 130, 750, 130, LINE), path(input, MUTE), text(100, 40, 'input', MUTE),
        line(60, 420, 750, 420, LINE), path(out.map((v, i) => [px(i), 420 - (v / p.V) * 160]), VEL, { w: 2 }), text(100, 250, 'output', VEL),
        circle(px(at), 420 - (out[at] / p.V) * 160, 6, INK),
        line(px(at), 40, px(at), 430, BLUE, { dash: true }),
      ],
      equations: [
        ['Diodes pass one direction only', p.kind ? 'V_{out} = | V_{in} | − 1.4' : 'V_{out} = V_{in} − 0.7 , V_{in} > 0'],
        ['Average without a capacitor (ideal)', p.kind ? 'V_{dc} = [2 V_0|π]' : 'V_{dc} = [V_0|π]', `${fmt(((p.kind ? 2 : 1) * p.V) / Math.PI)} V`],
        ['Ripple frequency', p.kind ? 'f_r = 2 f' : 'f_r = f', `${(p.kind ? 2 : 1) * p.f} Hz`],
        ['Smoothing', 'ripple ≈ [V_{peak}|f_r R C]', p.C ? `output swings ${fmt(Math.min(...late))} – ${fmt(Math.max(...late))} V` : 'no capacitor'],
      ],
      curves: [],
    }
  },
}

// ---- logic gates ----

export const GATES: [name: string, f: (a: number, b: number) => number, symbol: string][] = [
  ['AND', (a, b) => a & b, 'Y = A · B'],
  ['OR', (a, b) => a | b, 'Y = A + B'],
  ['NOT', a => 1 - a, 'Y = 1 − A'],
  ['NAND', (a, b) => 1 - (a & b), 'Y = 1 − A · B'],
  ['NOR', (a, b) => 1 - (a | b), 'Y = 1 − ( A + B )'],
  ['XOR', (a, b) => a ^ b, 'Y = A ⊕ B'],
]

export const logicLab: Lab = {
  controls: [pick('gate', 'Gate', GATES.map(g => g[0])), pick('a', 'Input A', ['0', '1']), pick('b', 'Input B', ['0', '1'])],
  view(p) {
    const [name, f, symbol] = GATES[p.gate]
    const single = name === 'NOT'
    const y = f(p.a, p.b)
    const lamp = (v: number) => (v ? VEL : LINE)
    const bubble = ['NOT', 'NAND', 'NOR'].includes(name)
    const shape: Shape = single ? path([[300, 130], [300, 250], [420, 190], [300, 130]])
      : name.includes('AND') ? path([[300, 120], [350, 120], ...trail(-90, 90, 20, d => [350 + 70 * Math.cos((d * Math.PI) / 180), 190 + 70 * Math.sin((d * Math.PI) / 180)]), [300, 260], [300, 120]])
        : path([...trail(0, 1, 20, u => [290 + 130 * u, 120 + 70 * u * u]), ...trail(1, 0, 20, u => [290 + 130 * u, 260 - 70 * u * u]), ...trail(1, -1, 20, u => [290 + 30 * (1 - u * u), 190 + 70 * u])])
    const out = 420
    const shapes: Shape[] = [
      shape,
      ...(bubble ? [circle(out + 9, 190, 9)] : []),
      line(out + (bubble ? 18 : 0), 190, 560, 190, lamp(y), { w: 3 }), circle(580, 190, 20, lamp(y)), text(580, 196, String(y)),
      line(160, single ? 190 : 150, single ? 300 : 310, single ? 190 : 150, lamp(p.a), { w: 3 }), text(140, single ? 195 : 155, `A = ${p.a}`),
      ...(single ? [] : [line(160, 230, 310, 230, lamp(p.b), { w: 3 }), text(140, 235, `B = ${p.b}`)]),
      ...(name === 'XOR' ? [path(trail(1, -1, 20, u => [270 + 30 * (1 - u * u), 190 + 70 * u]))] : []),
    ]
    const rows = single ? [[0, 0], [1, 0]] : [[0, 0], [0, 1], [1, 0], [1, 1]]
    shapes.push(text(400, 320, single ? 'A    Y' : 'A    B    Y', MUTE))
    rows.forEach(([a, b], i) => {
      const live = a === p.a && (single || b === p.b)
      shapes.push(text(400, 350 + i * 28, single ? `${a}     ${f(a, b)}` : `${a}     ${b}     ${f(a, b)}`, live ? ACC : INK))
    })
    const eqs: Eq[] = [
      ['Boolean expression', symbol, `Y = ${y}`],
      ['NAND and NOR are universal', '! ( A · A ) = ! A', 'any gate can be built from either one'],
      ['De Morgan', '! ( A · B ) = ! A + ! B', '! means NOT'],
    ]
    return { shapes, equations: eqs, curves: [] }
  },
}

// ---- LED, photodiode, solar cell ----

export const solarCurrent = (v: number, light: number) => light / 1000 - 1e-12 * (Math.exp(Math.min(v / VT, 80)) - 1)

export const optoLab: Lab = {
  controls: [
    slider('Eg', 'Band gap', 1.9, 0.7, 3.4, 0.05, 'eV'),
    slider('light', 'Light-generated current', 30, 0, 100, 1, 'mA'),
    slider('lambda', 'Incoming wavelength', 600, 300, 1700, 10, 'nm'),
  ],
  view(p) {
    const emit = 1239.84 / p.Eg
    const absorbs = 1239.84 / p.lambda >= p.Eg
    const light = absorbs ? p.light : 0
    const voc = light ? VT * Math.log(light / 1000 / 1e-12 + 1) : 0
    const best = trail(0, Math.max(voc, 0.01), 200, v => [v, v * solarCurrent(v, light)]).reduce((m, q) => (q[1] > m[1] ? q : m))
    const px = (v: number) => 420 + (v / 0.8) * 320
    const py = (i: number) => 400 - (i / 0.11) * 320
    return {
      shapes: [
        rect(60, 100, 240, 40, '#2a3340'), text(180, 125, 'conduction band'), rect(60, 320, 240, 40, '#3a2f2a'), text(180, 345, 'valence band'),
        arrow(140, 145, 140, 315, ACC, ''), text(180, 235, `${fmt(p.Eg)} eV`, ACC),
        arrow(240, 315, 240, 145, absorbs ? VEL : LINE, absorbs ? '' : '×'),
        text(180, 410, `LED emits ${fmt(emit)} nm`, MUTE),
        arrow(420, 400, 770, 400, MUTE, 'V'), arrow(420, 400, 420, 60, MUTE, 'I'),
        path(trail(0, Math.max(voc, 0.01), 200, v => [px(v), py(Math.max(0, solarCurrent(v, light)))]), FIELD, { w: 2 }),
        ...(light ? [rect(420, py(solarCurrent(best[0], light)), px(best[0]) - 420, 400 - py(solarCurrent(best[0], light)), 'rgba(127,209,174,0.12)', 'none')] : []),
        text(580, 440, 'solar cell: shaded area is the best power', MUTE),
      ],
      equations: [
        ['LED: photon from a recombination', 'λ = [h c|E_g]', `${fmt(emit)} nm`],
        ['Photodiode and solar cell absorb only if', '[h c|λ] ≥ E_g', absorbs ? 'this light is absorbed' : 'this light passes through'],
        ['Solar cell', 'I = I_L − I_s ( e^{e V / k T} − 1 )', `short-circuit ${fmt(light)} mA, open-circuit ${fmt(voc)} V`],
        ['Maximum power', 'P = V I', `${fmt(best[1] * 1000)} mW, fill factor ${light ? fmt(best[1] / (voc * light / 1000)) : '0'}`],
      ],
      curves: [{ title: 'Power from the cell, mW', x: 'V', from: 0, to: Math.max(voc, 0.01), f: v => Math.max(0, v * solarCurrent(v, light)) * 1000 }],
    }
  },
}
