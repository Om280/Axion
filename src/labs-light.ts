// Refraction, prisms and curved surfaces; diffraction, polarisation, wavefronts; atoms and nuclei.

import {
  ACC, arrow, BLUE, circle, clamp, FIELD, fmt, FORCE, INK, line, LINE, MUTE, path, pick, rad, rect, slider, text,
  trail, VEL, type Lab, type P, type Shape,
} from './lab.ts'

const deg = (r: number) => (r * 180) / Math.PI
const H = 6.62607e-34, C = 2.998e8, QE = 1.602e-19

// ---- refraction, glass slab, total internal reflection ----

export function snell(n1: number, n2: number, i: number) {
  const s = (n1 / n2) * Math.sin(rad(i))
  return { tir: s > 1, r: s > 1 ? 90 : deg(Math.asin(s)), critical: n1 > n2 ? deg(Math.asin(n2 / n1)) : NaN }
}

export function slab(p: P) {
  const { r } = snell(p.n1, p.n2, p.i)
  return (p.t * Math.sin(rad(p.i - r))) / Math.cos(rad(r))
}

export const refractionLab: Lab = {
  controls: [
    pick('mode', 'Setup', ['One boundary', 'Slab (same medium both sides)']),
    slider('n1', 'Index of first medium', 1, 1, 2.5, 0.01),
    slider('n2', 'Index of second medium', 1.5, 1, 2.5, 0.01),
    slider('i', 'Angle of incidence', 45, 0, 85, 1, '°'),
    slider('t', 'Slab thickness', 5, 1, 10, 0.5, 'cm'),
  ],
  view(p) {
    const inSlab = p.mode === 1
    const c = snell(p.n1, p.n2, p.i)
    const top = inSlab ? 180 : 250, bottom = top + p.t * 20
    const x0 = 360
    const i = rad(p.i), r = rad(c.r)
    const shapes: Shape[] = [
      rect(60, top, 680, inSlab ? bottom - top : 220, '#1F3A44', FIELD),
      { k: 'line', x1: x0, y1: top - 150, x2: x0, y2: top + 150, c: MUTE, dash: true },
      arrow(x0 - 180 * Math.sin(i), top - 180 * Math.cos(i), x0, top, ACC),
      line(x0, top, x0 + 90 * Math.sin(i), top - 90 * Math.cos(i), c.tir ? ACC : '#6A5B33', { w: c.tir ? 3 : 1 }),
    ]
    if (!c.tir) {
      if (inSlab) {
        const x1 = x0 + (bottom - top) * Math.tan(r)
        shapes.push(line(x0, top, x1, bottom, ACC, { w: 2 }))
        shapes.push(arrow(x1, bottom, x1 + 150 * Math.sin(i), bottom + 150 * Math.cos(i), ACC))
        shapes.push(line(x0, top, x0 + (bottom - top + 100) * Math.tan(i), bottom + 100, MUTE, { dash: true }))
      } else shapes.push(arrow(x0, top, x0 + 180 * Math.sin(r), top + 180 * Math.cos(r), ACC))
    }
    shapes.push(text(110, top - 12, `n = ${p.n1}`, MUTE), text(110, top + 26, `n = ${p.n2}`, FIELD))
    shapes.push(text(400, 30, c.tir ? 'total internal reflection' : `r = ${fmt(c.r)}°`, ACC))
    return {
      shapes,
      equations: [
        ['Snell’s law', 'n_1 sin i = n_2 sin r', c.tir ? 'no refracted ray' : `r = ${fmt(c.r)}°`],
        ['Critical angle', 'sin C = [n_2|n_1]', Number.isNaN(c.critical) ? 'only when going into a rarer medium' : `C = ${fmt(c.critical)}°`],
        inSlab
          ? ['Sideways shift by a slab', 'd = [t sin ( i − r )|cos r]', c.tir ? 'the ray never enters' : `${fmt(slab(p))} cm; the ray leaves parallel`]
          : ['Apparent depth', 'd^′ = d [n_{eye}|n_{object}]', `10 cm down, seen straight from the first medium, looks ${fmt((10 * p.n1) / p.n2)} cm deep`],
        ['Speed of light inside', 'v = [c|n]', `${fmt(C / p.n2)} m/s`],
      ],
      curves: [{ title: 'Angle of refraction, degrees', x: 'angle of incidence (°)', from: 0, to: 85, at: p.i, f: a => snell(p.n1, p.n2, a).r }],
    }
  },
}

// ---- prism ----

export function prism(p: P, i = p.i) {
  const r1 = deg(Math.asin(Math.sin(rad(i)) / p.n))
  const r2 = p.A - r1
  const s = p.n * Math.sin(rad(r2))
  const escapes = Math.abs(s) <= 1
  const e = escapes ? deg(Math.asin(s)) : NaN
  const half = p.n * Math.sin(rad(p.A / 2))
  const min = half <= 1 ? 2 * deg(Math.asin(half)) - p.A : NaN
  return { r1, r2, e, escapes, deviation: i + e - p.A, min }
}

/** smallest incidence that still gets out of the second face */
export function grazing(p: P) {
  const s = p.n * Math.sin(rad(p.A) - Math.asin(1 / p.n))
  return s <= Math.sin(rad(5)) ? 5 : Math.min(85, deg(Math.asin(Math.min(1, s))) + 0.01)
}

export const prismLab: Lab = {
  controls: [
    slider('A', 'Prism angle', 60, 20, 80, 1, '°'),
    slider('n', 'Refractive index', 1.5, 1.3, 2, 0.01),
    slider('i', 'Angle of incidence', 50, 5, 85, 1, '°'),
  ],
  view(p) {
    const c = prism(p)
    const apex: [number, number] = [400, 110], side = 300, half = rad(p.A / 2)
    const left: [number, number] = [apex[0] - side * Math.sin(half), apex[1] + side * Math.cos(half)]
    const right: [number, number] = [apex[0] + side * Math.sin(half), apex[1] + side * Math.cos(half)]
    const hit: [number, number] = [(apex[0] + left[0]) / 2, (apex[1] + left[1]) / 2]
    // directions are angles anticlockwise from the +x axis, screen y downwards
    const inward = -half // inward normal of the left face
    const dir = (a: number, len: number, from: [number, number]): [number, number] => [from[0] + len * Math.cos(a), from[1] - len * Math.sin(a)]
    const start = dir(inward + rad(p.i) + Math.PI, 170, hit)
    const inside = inward + rad(c.r1)
    // meet the right face: solve hit + s·d = apex + u·(right − apex)
    const dx = Math.cos(inside), dy = -Math.sin(inside)
    const fx = right[0] - apex[0], fy = right[1] - apex[1]
    const s = ((apex[0] - hit[0]) * fy - (apex[1] - hit[1]) * fx) / (dx * fy - dy * fx)
    const out: [number, number] = [hit[0] + s * dx, hit[1] + s * dy]
    const outward = half // outward normal of the right face
    const shapes: Shape[] = [
      path([apex, left, right, apex], FIELD, { fill: '#1F3A44' }),
      arrow(start[0], start[1], hit[0], hit[1], ACC),
      line(hit[0], hit[1], out[0], out[1], ACC, { w: 2 }),
      line(hit[0], hit[1], ...dir(inward + rad(p.i), 220, hit), MUTE, { dash: true }),
      text(400, 100, `A = ${p.A}°`, MUTE),
    ]
    if (c.escapes) {
      const end = dir(outward - rad(c.e), 190, out)
      shapes.push(arrow(out[0], out[1], end[0], end[1], ACC), text(400, 470, `deviation ${fmt(c.deviation)}°`, ACC))
    } else {
      shapes.push(text(400, 470, 'total internal reflection at the second face', ACC))
    }
    // Cauchy dispersion about the chosen index
    const violet = prism({ ...p, n: p.n + 0.01 }), red = prism({ ...p, n: p.n - 0.006 })
    return {
      shapes,
      equations: [
        ['Inside the prism', 'r_1 + r_2 = A', `r₁ = ${fmt(c.r1)}°, r₂ = ${fmt(c.r2)}°`],
        ['Deviation', 'δ = i + e − A', c.escapes ? `e = ${fmt(c.e)}°,  δ = ${fmt(c.deviation)}°` : 'no emergent ray'],
        ['Minimum deviation', 'n = [sin ( ( A + D_m ) / 2 )|sin ( A / 2 )]', Number.isNaN(c.min) ? 'this prism lets no symmetric ray through' : `D_m = ${fmt(c.min)}°, when i = e`],
        ['Thin prism', 'δ = ( n − 1 ) A', `${fmt((p.n - 1) * p.A)}°, good only for small A`],
        ['Dispersion', 'θ = δ_v − δ_r', violet.escapes && red.escapes ? `violet ${fmt(violet.deviation)}°, red ${fmt(red.deviation)}° (index ±0.01)` : 'violet is trapped first'],
      ],
      // only angles that give an emergent ray are plotted
      curves: prism(p, 85).escapes
        ? [{ title: 'Deviation, degrees', x: 'angle of incidence (°)', from: grazing(p), to: 85, at: c.escapes ? p.i : undefined, f: i => prism(p, i).deviation }]
        : [],
    }
  },
}

// ---- spherical surface and lensmaker ----

export function surface(p: P) {
  // distances in cm, measured from the pole, positive along the incoming light
  const u = -p.u
  const inv = (p.n2 - p.n1) / p.R + p.n1 / u
  const v = Math.abs(inv) < 1e-12 ? Infinity : p.n2 / inv
  const power = ((p.n2 - p.n1) / p.n1) * (1 / p.R - 1 / p.R2)
  return { v, m: (p.n1 * v) / (p.n2 * u), f: Math.abs(power) < 1e-12 ? Infinity : 1 / power }
}

export const surfaceLab: Lab = {
  controls: [
    slider('n1', 'Index around', 1, 1, 2, 0.01),
    slider('n2', 'Index of the glass', 1.5, 1, 2.5, 0.01),
    slider('R', 'Radius of first surface (+ convex)', 20, -50, 50, 2, 'cm'),
    slider('R2', 'Radius of second surface (lens)', -20, -50, 50, 2, 'cm'),
    slider('u', 'Object distance', 60, 5, 150, 1, 'cm'),
  ],
  view(p) {
    const q = { ...p, R: p.R || 2, R2: p.R2 || -2 } // a zero radius is not a surface
    const c = surface(q)
    const S = 2.4, pole = 300, axis = 250
    const R = Math.abs(q.R) * S, h = Math.min(100, R * 0.9)
    const bulge = Math.sign(q.R)
    const arc = trail(-1, 1, 40, k => [pole + bulge * (R - Math.sqrt(R * R - (k * h) ** 2)), axis - k * h])
    const ox = Math.max(10, pole - p.u * S)
    const rayY = axis - h * 0.6
    const shapes: Shape[] = [
      line(10, axis, 790, axis, LINE, { dash: true }),
      path(arc, FIELD, { w: 2 }),
      text(pole + 90, 90, `n = ${p.n2}`, FIELD), text(pole - 90, 90, `n = ${p.n1}`, MUTE),
      circle(ox, axis, 6, ACC, ACC), text(ox, axis + 24, 'object', ACC),
      line(ox, axis, pole, rayY, ACC),
    ]
    if (Number.isFinite(c.v)) {
      const ix = pole + c.v * S
      const slope = (axis - rayY) / (ix - pole) // line from the hit point through the image
      shapes.push(line(pole, rayY, 790, rayY + slope * (790 - pole), ACC))
      if (c.v < 0) shapes.push(line(pole, rayY, Math.max(10, ix), rayY + slope * (Math.max(10, ix) - pole), ACC, { dash: true }))
      if (ix > 10 && ix < 790) shapes.push(circle(ix, axis, 6, 'none', VEL), text(ix, axis + 44, c.v > 0 ? 'real image' : 'virtual image', VEL))
    } else shapes.push(line(pole, rayY, 790, rayY, ACC))
    shapes.push(text(400, 470, 'paraxial rays: angles drawn much larger than the formula assumes', MUTE))
    return {
      shapes,
      equations: [
        ['Refraction at one surface', '[n_2|v] − [n_1|u] = [n_2 − n_1|R]', `v = ${fmt(c.v)} cm  (u = −${p.u}, R = ${q.R})`],
        ['Magnification at one surface', 'm = [n_1 v|n_2 u]', `m = ${fmt(c.m)}`],
        ['Lensmaker’s formula', '[1|f] = ( [n_2|n_1] − 1 ) ( [1|R_1] − [1|R_2] )', `thin lens with these two surfaces: f = ${fmt(c.f)} cm, P = ${fmt(100 / c.f)} D`],
        ['Silvered lens (mirror combination)', 'P = 2 P_{lens} + P_{mirror}', 'light crosses the lens twice'],
      ],
      curves: [{ title: 'Focal length of the lens, cm', x: 'glass index', from: p.n1 + 0.1, to: 2.5, at: p.n2, f: n2 => surface({ ...q, n2 }).f }],
    }
  },
}

// ---- single slit ----

export function single(p: P, y: number) {
  const a = p.a * 1e-6, wl = p.wl * 1e-9
  const sin = y / Math.hypot(y, p.D)
  const b = (Math.PI * a * sin) / wl
  return { I: Math.abs(b) < 1e-9 ? 1 : (Math.sin(b) / b) ** 2, sin }
}

export const singleSlitLab: Lab = {
  controls: [
    slider('wl', 'Wavelength', 600, 400, 700, 10, 'nm'),
    slider('a', 'Slit width', 50, 5, 200, 5, 'µm'),
    slider('D', 'Distance to screen', 1, 0.5, 3, 0.1, 'm'),
  ],
  view(p) {
    const span = 0.06 // metres of screen each side
    const shapes: Shape[] = [rect(80, 40, 12, 200, '#2A2D33', INK), rect(80, 260, 12, 200, '#2A2D33', INK), rect(640, 40, 40, 420, '#101114', MUTE)]
    for (let k = 0; k < 140; k++) {
      const y = span * (1 - (2 * k) / 139)
      const I = single(p, y).I
      // square root so the weak side bands can be seen
      shapes.push({ k: 'line', x1: 642, y1: 40 + (k / 139) * 420, x2: 678, y2: 40 + (k / 139) * 420, c: `rgba(232,196,104,${Math.sqrt(I).toFixed(3)})`, w: 4 })
    }
    shapes.push(path(trail(-1, 1, 300, k => [630 - 220 * single(p, k * span).I, 250 - k * 210]), VEL))
    for (let x = 20; x <= 60; x += 20) shapes.push(line(x, 60, x, 440, FIELD))
    shapes.push(text(400, 485, 'screen ±6 cm; slit gap not to scale', MUTE))
    const first = p.wl * 1e-9 / (p.a * 1e-6)
    const width = 2 * p.D * Math.tan(Math.asin(first))
    return {
      shapes,
      equations: [
        ['Dark fringes', 'a sin θ = n λ', `first at ${fmt(deg(Math.asin(first)))}°`],
        ['Width of the central maximum', 'w = [2 λ D|a]', `${fmt(width * 100)} cm, twice the side bands`],
        ['Intensity', 'I = I_0 {( [sin β|β] )}^2', 'β = π a sin θ / λ'],
        ['Resolving power of a telescope', 'Δ θ = [1.22 λ|D_{lens}]', `a 10 cm objective separates ${fmt((1.22 * p.wl * 1e-9) / 0.1)} rad`],
      ],
      curves: [{ title: 'Intensity ÷ centre', x: 'height on screen (cm)', from: -6, to: 6, at: 0, f: cm => single(p, cm / 100).I }],
    }
  },
}

// ---- polarisation ----

export function polarised(p: P) {
  const after1 = p.I / 2
  const through = p.three === 1 ? after1 * Math.cos(rad(p.mid)) ** 2 : after1
  const after2 = through * Math.cos(rad(p.theta - (p.three === 1 ? p.mid : 0))) ** 2
  return { after1, mid: through, after2, brewster: deg(Math.atan(p.n)) }
}

export const polarisationLab: Lab = {
  controls: [
    pick('three', 'Polaroids', ['Two', 'Three (one in between)']),
    slider('I', 'Unpolarised intensity', 100, 10, 200, 10, 'W/m²'),
    slider('theta', 'Angle of last polaroid to first', 45, 0, 180, 5, '°'),
    slider('mid', 'Angle of the middle one', 45, 0, 180, 5, '°'),
    slider('n', 'Glass index (Brewster)', 1.5, 1.3, 2.4, 0.01),
  ],
  view(p) {
    const c = polarised(p)
    const three = p.three === 1
    const shapes: Shape[] = [line(40, 200, 760, 200, LINE, { dash: true })]
    const plate = (x: number, angle: number, name: string) => {
      const a = rad(angle)
      shapes.push(circle(x, 200, 60, 'none', MUTE), line(x - 55 * Math.sin(a), 200 + 55 * Math.cos(a), x + 55 * Math.sin(a), 200 - 55 * Math.cos(a), ACC, { w: 3 }), text(x, 285, name, MUTE))
    }
    plate(220, 0, 'first')
    if (three) plate(400, p.mid, 'middle')
    plate(580, p.theta, 'last')
    const beam = (x1: number, x2: number, I: number) => shapes.push({ k: 'line', x1, y1: 200, x2, y2: 200, c: FIELD, w: 1 + (8 * I) / p.I })
    beam(40, 160, p.I); beam(280, three ? 340 : 520, c.after1)
    if (three) beam(460, 520, c.mid)
    beam(640, 760, c.after2)
    shapes.push(text(700, 180, `${fmt(c.after2)} W/m²`, FIELD))
    // Brewster: reflected and refracted rays at right angles
    const b = rad(c.brewster), r = Math.PI / 2 - b
    shapes.push(rect(280, 400, 240, 70, '#1F3A44', FIELD), arrow(400 - 90 * Math.sin(b), 400 - 90 * Math.cos(b), 400, 400, ACC), arrow(400, 400, 400 + 90 * Math.sin(b), 400 - 90 * Math.cos(b), ACC), arrow(400, 400, 400 + 70 * Math.sin(r), 400 + 70 * Math.cos(r), ACC))
    shapes.push(text(600, 370, 'reflected: fully polarised', MUTE), text(190, 370, `at ${fmt(c.brewster)}°`, ACC))
    return {
      shapes,
      equations: [
        ['After the first polaroid', 'I_1 = [I_0|2]', `${fmt(c.after1)} W/m²`],
        ['Malus’s law', 'I = I_1 cos^2 θ', `leaves with ${fmt(c.after2)} W/m²`],
        ['Brewster’s law', 'tan i_p = n', `i_p = ${fmt(c.brewster)}°; reflected ⟂ refracted`],
        ['Why light can be polarised', 'E ⟂ k', 'it is a transverse wave; sound cannot be'],
      ],
      curves: [{ title: 'Transmitted, W/m²', x: three ? 'middle angle (°)' : 'angle (°)', from: 0, to: 180, at: three ? p.mid : p.theta, f: a => polarised(three ? { ...p, mid: a } : { ...p, theta: a }).after2 }],
    }
  },
}

// ---- Huygens ----

export const huygensLab: Lab = {
  duration: 8,
  controls: [
    slider('n1', 'Index above', 1, 1, 2, 0.05),
    slider('n2', 'Index below', 1.5, 1, 2, 0.05),
    slider('i', 'Angle of incidence', 40, 5, 75, 1, '°'),
  ],
  view(p, t) {
    const c = snell(p.n1, p.n2, p.i)
    const i = rad(p.i), r = rad(c.r)
    const Y = 250, A = 200, width = 360
    // the front sweeps along the boundary from A; reach is how far it has got
    const reach = Math.min(1, t / 6) * width
    const shapes: Shape[] = [rect(60, Y, 680, 220, '#1F3A44', FIELD)]
    for (let k = 0; k <= 6; k++) {
      const x = A + (k * width) / 6
      const done = reach - (k * width) / 6 // boundary length passed since the front touched this point
      shapes.push(circle(x, Y, 3, INK))
      if (done <= 0) continue
      const travelled = done * Math.sin(i) // distance light covers above in that time
      shapes.push(path(trail(0, Math.PI, 30, a => [x + travelled * Math.cos(a), Y - travelled * Math.sin(a)]), '#6A5B33'))
      if (!c.tir) {
        const below = (travelled * p.n1) / p.n2
        shapes.push(path(trail(0, Math.PI, 30, a => [x + below * Math.cos(a), Y + below * Math.sin(a)]), '#2F6A73'))
      }
    }
    const front = A + reach
    const front2 = (angle: number, up: number): Shape => line(front, Y, front - reach * Math.cos(angle) * Math.cos(angle), Y + up * reach * Math.cos(angle) * Math.sin(angle), up < 0 ? ACC : FIELD, { w: 3 })
    // incoming wavefront: the part that has not yet reached the boundary
    const left = width - reach
    if (left > 0) shapes.push(line(front, Y, front + left * Math.cos(i) * Math.cos(i), Y - left * Math.cos(i) * Math.sin(i), INK, { w: 3 }))
    if (reach > 0) {
      shapes.push(front2(i, -1))
      if (!c.tir) shapes.push(front2(r, 1))
    }
    shapes.push(arrow(A - 150 * Math.sin(i), Y - 150 * Math.cos(i), A, Y, MUTE), text(400, 30, 'every point of a wavefront sends out wavelets; their envelope is the new front', MUTE))
    return {
      shapes,
      equations: [
        ['Reflected front', 'i = r^′', 'wavelets above travel at the same speed'],
        ['Refracted front', '[sin i|sin r] = [v_1|v_2] = [n_2|n_1]', c.tir ? 'no envelope below: total internal reflection' : `r = ${fmt(c.r)}°`],
        ['What changes', 'λ_2 = λ_1 [n_1|n_2]', `speed and wavelength by ${fmt(p.n1 / p.n2)}; frequency not at all`],
      ],
      curves: [],
    }
  },
}

// ---- Bohr atom ----

export const energy = (Z: number, n: number) => (-13.6 * Z * Z) / (n * n) // eV
export const SERIES = ['Lyman', 'Balmer', 'Paschen', 'Brackett', 'Pfund']

export function transition(p: P) {
  const lo = Math.min(p.n1, p.n2), hi = Math.max(p.n1, p.n2)
  const dE = energy(p.Z, hi) - energy(p.Z, lo)
  const wl = dE === 0 ? Infinity : (H * C) / (dE * QE) * 1e9
  return { lo, hi, dE, wl, radius: (0.0529 * p.n2 * p.n2) / p.Z, speed: (2.188e6 * p.Z) / p.n2, series: SERIES[lo - 1] ?? 'infrared', lines: ((hi - lo) * (hi - lo + 1)) / 2 }
}

export const bohrLab: Lab = {
  duration: 6,
  controls: [
    slider('Z', 'Nuclear charge Z (one electron)', 1, 1, 4, 1),
    slider('n2', 'Starts in level', 3, 1, 6, 1),
    slider('n1', 'Ends in level', 2, 1, 6, 1),
  ],
  view(p, t) {
    const c = transition(p)
    const level = t < 3 ? p.n2 : p.n1
    const radius = (n: number) => 14 + n * n * 4.8
    const angle = (t * 6) / level ** 1.5
    const shapes: Shape[] = [circle(210, 250, 8, FORCE, FORCE)]
    for (let n = 1; n <= 6; n++) shapes.push(circle(210, 250, radius(n), 'none', n === level ? BLUE : LINE))
    shapes.push(circle(210 + radius(level) * Math.cos(angle), 250 - radius(level) * Math.sin(angle), 7, INK))
    // energy ladder, spacing by energy
    const ey = (n: number) => 70 - (energy(1, n) / 13.6) * 380
    for (let n = 1; n <= 6; n++) {
      shapes.push(line(480, ey(n), 660, ey(n), n === c.lo || n === c.hi ? INK : LINE))
      if (n <= 3 || n === 6) shapes.push(text(690, ey(n) + 4 - (n === 6 ? 8 : 0), `n=${n}`, MUTE))
    }
    if (p.n1 !== p.n2) shapes.push(arrow(570, ey(p.n2), 570, ey(p.n1), ACC))
    const emits = p.n2 > p.n1
    shapes.push(text(400, 485, p.n1 === p.n2 ? 'same level: no photon' : emits ? `emits ${fmt(c.wl)} nm` : `absorbs ${fmt(c.wl)} nm`, ACC))
    return {
      shapes,
      equations: [
        ['Energy levels', 'E_n = − [13.6 Z^2|n^2] eV', `E(${p.n2}) = ${fmt(energy(p.Z, p.n2))} eV,  E(${p.n1}) = ${fmt(energy(p.Z, p.n1))} eV`],
        ['Photon', '[1|λ] = R Z^2 ( [1|n_1^2] − [1|n_2^2] )', c.dE === 0 ? 'no transition' : `${fmt(Math.abs(c.dE))} eV, ${fmt(c.wl)} nm (${c.series} series)`],
        ['Orbit', 'r_n = 0.529 [n^2|Z] Å', `${fmt(c.radius * 10)} Å, speed ${fmt(c.speed)} m/s in level ${p.n2}`],
        ['Bohr’s condition', 'm v r = [n h|2 π]', `${p.n2} whole de Broglie wavelengths fit round orbit ${p.n2}`],
        ['Lines from a gas excited to the higher level', '[Δ n ( Δ n + 1 )|2]', `${c.lines} lines between levels ${c.lo} and ${c.hi}`],
      ],
      curves: [{ title: 'Level energy, eV', x: 'n', from: 1, to: 6, at: p.n2, f: n => energy(p.Z, n) }],
    }
  },
}

// ---- de Broglie ----

export const PARTICLE_TYPES = [
  { name: 'Electron', m: 9.109e-31, q: 1 },
  { name: 'Proton', m: 1.6726e-27, q: 1 },
  { name: 'Alpha particle', m: 6.644e-27, q: 2 },
]

export function broglie(p: P) {
  const s = PARTICLE_TYPES[p.kind]
  const K = s.q * QE * p.V
  const momentum = Math.sqrt(2 * s.m * K)
  return { s, K, momentum, wl: H / momentum, v: momentum / s.m }
}

export const broglieLab: Lab = {
  duration: 6,
  controls: [pick('kind', 'Particle', PARTICLE_TYPES.map(s => s.name)), slider('V', 'Accelerating voltage', 100, 10, 5000, 10, 'V')],
  view(p, t) {
    const c = broglie(p)
    const pm = c.wl * 1e12
    const drawn = clamp(pm * 1.2, 6, 300) // picometres to pixels
    const shapes: Shape[] = [
      path(trail(60, 740, 800, x => [x, 250 - 60 * Math.exp(-(((x - 120 - t * 100) / 110) ** 2)) * Math.sin((2 * Math.PI * (x - t * 40)) / drawn)]), FIELD),
      circle(120 + t * 100, 250, 7, INK),
      text(400, 80, `λ = ${fmt(pm)} pm`, ACC),
      text(400, 430, 'wave packet sketched; wavelength drawn in proportion where it fits the screen', MUTE),
    ]
    return {
      shapes,
      equations: [
        ['de Broglie wavelength', 'λ = [h|p] = [h|sqrt{2 m q V}]', `λ = ${fmt(pm)} pm`],
        ['Energy gained', 'K = q V', `${fmt(p.V * c.s.q)} eV = ${fmt(c.K)} J`],
        ['Speed', 'v = sqrt{[2 q V|m]}', `${fmt(c.v)} m/s (non-relativistic)`],
        p.kind === 0 ? ['Handy form for electrons', 'λ ≈ [12.27|sqrt{V}] Å', `${fmt(12.27 / Math.sqrt(p.V))} Å`] : ['Compared with an electron', '[λ|λ_e] = sqrt{[m_e|m q / e]}', `${fmt(c.wl / broglie({ ...p, kind: 0 }).wl)} of the electron's`],
        ['Evidence', '2 d sin θ = n λ', 'electrons diffract from crystals (Davisson–Germer)'],
      ],
      curves: [{ title: 'Wavelength, pm', x: 'voltage (V)', from: 10, to: 5000, at: p.V, f: V => broglie({ ...p, V }).wl * 1e12 }],
    }
  },
}

// ---- binding energy ----

/** measured binding energy per nucleon, MeV */
export const NUCLEI: [string, number, number][] = [
  ['H-2', 2, 1.112], ['He-4', 4, 7.074], ['Li-6', 6, 5.332], ['C-12', 12, 7.68], ['O-16', 16, 7.976], ['Fe-56', 56, 8.79],
  ['Kr-92', 92, 8.513], ['Ag-107', 107, 8.554], ['Ba-141', 141, 8.326], ['Pb-208', 208, 7.867], ['U-235', 235, 7.591],
]

export const REACTIONS = [
  { name: 'Fusion: H-2 + H-2 → He-4', Q: 4 * 7.074 - 4 * 1.112 },
  { name: 'Fission: U-235 + n → Ba-141 + Kr-92 + 3n', Q: 141 * 8.326 + 92 * 8.513 - 235 * 7.591 },
]

export const bindingLab: Lab = {
  controls: [pick('nucleus', 'Nucleus', NUCLEI.map(n => n[0]), 5), pick('reaction', 'Reaction', REACTIONS.map(r => r.name))],
  view(p) {
    const [name, A, per] = NUCLEI[p.nucleus]
    const at = (a: number, b: number): [number, number] => [80 + (a / 240) * 660, 430 - (b / 10) * 380]
    const shapes: Shape[] = [arrow(80, 430, 770, 430, MUTE, 'A'), arrow(80, 430, 80, 30, MUTE), text(110, 30, 'MeV per nucleon', MUTE), path(NUCLEI.map(n => at(n[1], n[2])), '#2F6A73')]
    for (const [other, a, b] of NUCLEI) {
      const [x, y] = at(a, b)
      shapes.push(circle(x, y, other === name ? 8 : 4, other === name ? ACC : FIELD, other === name ? ACC : FIELD))
    }
    const [x, y] = at(A, per)
    shapes.push(text(clamp(x, 140, 700), y + 28, `${name}: ${per} MeV`, ACC), text(400, 475, 'dots are measured values; the lines only join them', MUTE))
    const reaction = REACTIONS[p.reaction]
    return {
      shapes,
      equations: [
        ['Binding energy', 'E_b = Δ m c^2', `${fmt(per * A)} MeV for ${name}`],
        ['Mass defect', 'Δ m = Z m_p + ( A − Z ) m_n − M', `${fmt((per * A) / 931.5)} u`],
        ['Energy from the reaction', 'Q = Σ E_b (after) − Σ E_b (before)', `${fmt(reaction.Q)} MeV, released as both move toward iron`],
        ['Per kilogram of fuel', 'E = [Q|A_{fuel}] N_A × 1000', `${fmt((reaction.Q / (p.reaction === 0 ? 4 : 235)) * 6.022e26 * 1.602e-13)} J`],
        ['Size of a nucleus', 'R = R_0 A^{1/3}', `${fmt(1.2 * Math.cbrt(A))} fm: all nuclei have about the same density`],
      ],
      curves: [],
    }
  },
}

// ---- radioactive decay ----

export function decay(p: P, t: number) {
  const lambda = Math.LN2 / p.half
  const N = p.N0 * Math.exp(-lambda * t)
  return { lambda, N, activity: lambda * N, mean: 1 / lambda }
}

export const decayLab: Lab = {
  duration: 10,
  controls: [slider('N0', 'Nuclei at start', 400, 100, 600, 50), slider('half', 'Half-life', 2, 0.5, 10, 0.5, 's')],
  view(p, t) {
    const c = decay(p, t)
    const shapes: Shape[] = []
    const columns = 30
    for (let k = 0; k < p.N0; k++) {
      // each nucleus has a fixed lifetime drawn from the exponential law
      const u = ((k * 0.6180339887) % 1) * 0.998 + 0.001
      const alive = t < -Math.log(u) / c.lambda
      shapes.push(circle(110 + (k % columns) * 20, 60 + Math.floor(k / columns) * 19, 6, alive ? FIELD : 'none', alive ? FIELD : LINE))
    }
    shapes.push(text(400, 485, `t = ${fmt(t)} s: about ${Math.round(c.N)} left`, ACC))
    return {
      shapes,
      equations: [
        ['Decay law', 'N = N_0 e^{− λ t}', `N = ${fmt(c.N)}`],
        ['Half-life', 'T_{1/2} = [ln 2|λ]', `λ = ${fmt(c.lambda)} per second`],
        ['Mean life', 'τ = [1|λ]', `${fmt(c.mean)} s`],
        ['Activity', 'A = λ N', `${fmt(c.activity)} decays per second`],
        ['Radiations', 'α : Z − 2 , A − 4 ; β^− : Z + 1 ; γ : none', 'the change to the parent nucleus'],
      ],
      curves: [
        { title: 'Nuclei left', x: 'time (s)', from: 0, to: 10, at: t, f: u => decay(p, u).N },
        { title: 'Activity per second', x: 'time (s)', from: 0, to: 10, at: t, f: u => decay(p, u).activity },
      ],
    }
  },
}

// ---- X-rays ----

const RYDBERG = 1.097e7

export function xray(p: P) {
  const min = (H * C) / (QE * p.V * 1000) * 1e12 // pm
  const ka = (1 / (RYDBERG * (p.Z - 1) ** 2 * 0.75)) * 1e12
  const kb = (1 / (RYDBERG * (p.Z - 1) ** 2 * (8 / 9))) * 1e12
  const excited = p.V * 1000 > 13.6 * (p.Z - 1) ** 2 // enough to remove a K electron (Moseley estimate)
  return { min, ka, kb, excited }
}

/** Kramers' law for the continuous spectrum, arbitrary units */
export const kramers = (wl: number, min: number) => (wl <= min ? 0 : (wl / min - 1) / (wl / min) ** 2)

export const xrayLab: Lab = {
  controls: [slider('V', 'Tube voltage', 40, 10, 100, 1, 'kV'), slider('Z', 'Target atomic number', 42, 20, 80, 1)],
  view(p) {
    const c = xray(p)
    const X = (pm: number) => 80 + (pm / 300) * 660
    const shapes: Shape[] = [arrow(80, 420, 770, 420, MUTE, 'λ'), arrow(80, 420, 80, 40, MUTE, 'I')]
    shapes.push(path(trail(0.5, 300, 400, w => [X(w), 420 - kramers(w, c.min) * 1000]), FIELD, { w: 2 }))
    shapes.push({ k: 'line', x1: X(c.min), y1: 420, x2: X(c.min), y2: 60, c: MUTE, dash: true }, text(X(c.min) + 30, 440, 'λ min', MUTE))
    if (c.excited) for (const [wl, name, h] of [[c.ka, 'Kα', 330], [c.kb, 'Kβ', 220]] as const)
      if (wl < 300) shapes.push(line(X(wl), 420, X(wl), 420 - h, ACC, { w: 2 }), text(X(wl), 410 - h, name, ACC))
    shapes.push(text(400, 480, 'wavelength 0 to 300 pm; line heights are only markers', MUTE))
    return {
      shapes,
      equations: [
        ['Shortest wavelength', 'λ_{min} = [h c|e V]', `${fmt(c.min)} pm, set by the voltage alone`],
        ['Moseley’s law', 'sqrt{f} = a ( Z − b )', 'for Kα, b ≈ 1'],
        ['Kα line', '[1|λ] = R ( Z − 1 )^2 ( 1 − [1|4] )', `${fmt(c.ka)} pm, set by the target alone`],
        ['Characteristic lines appear when', 'e V > E_K', c.excited ? 'yes: K electrons are knocked out' : 'not yet: raise the voltage'],
      ],
      curves: [{ title: 'Kα wavelength, pm', x: 'atomic number', from: 20, to: 80, at: p.Z, f: Z => xray({ ...p, Z }).ka }],
    }
  },
}
