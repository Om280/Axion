// A true ray trace through a prism: Snell's law at each face, total internal reflection, and n that depends on colour.
// Prism of apex angle A, apex up, base down, centred on x0; y is up, in cm.

export const RAD = Math.PI / 180
type V = [number, number]
const dot = (u: V, v: V) => u[0] * v[0] + u[1] * v[1]

/** colours of the spectrum drawn for white light: wavelength in µm */
export const COLOURS = [
  { name: 'red', um: 0.7, css: '#D96B6B' },
  { name: 'green', um: 0.546, css: '#5FAF7A' },
  { name: 'violet', um: 0.4, css: '#8C6BD9' },
]
/** Cauchy-type law: the element's n is the index at 0.589 µm; glass that bends more (larger n − 1) also disperses more */
export const cauchy = (n: number, um: number) => n + 0.0084 * (n - 1) * (1 / (um * um) - 1 / 0.589 ** 2)

/** half-width and full height (cm) of the drawn prism: the sides really are A apart */
export function size(apexDeg: number) {
  const t = Math.tan((apexDeg * RAD) / 2), w = Math.min(25, 75 * t)
  return { w, h: w / t }
}

/** the textbook path of one ray: incidence i (degrees, from the first face's normal) → r1, r2, e, δ = i + e − A; NaN where it cannot emerge */
export function angles(apexDeg: number, n: number, iDeg: number) {
  const A = apexDeg * RAD, r1 = Math.asin(Math.sin(iDeg * RAD) / n), r2 = A - r1, s = n * Math.sin(r2)
  const e = s > 1 ? NaN : Math.asin(s)
  return { r1: r1 / RAD, r2: r2 / RAD, tir: s > 1, e: e / RAD, delta: (iDeg * RAD + e - A) / RAD }
}
/** minimum deviation (degrees) and the symmetric incidence that gives it; null when n sin(A/2) ≥ 1 */
export function minimum(apexDeg: number, n: number) {
  const k = n * Math.sin((apexDeg * RAD) / 2)
  return k < 1 ? { i: Math.asin(k) / RAD, delta: (2 * Math.asin(k)) / RAD - apexDeg } : null
}

export type Hit = { i: number; r2: number; e: number; delta: number; tir: boolean; minimum: boolean }

/** refract d across a surface whose normal `nrm` faces the incoming light; r = n1 / n2; null for total internal reflection */
const bend = (d: V, nrm: V, r: number): V | null => {
  const c = -dot(d, nrm), k = 1 - r * r * (1 - c * c)
  if (k < 0) return null
  const m = r * c - Math.sqrt(k)
  return [r * d[0] + m * nrm[0], r * d[1] + m * nrm[1]]
}

/**
 * One ray, starting at p travelling right with dy/dx = slope, met with a prism of index n. null if it misses.
 * points: where it enters, bounces and leaves; bounces: where it was totally reflected; slope: dy per unit of travel after leaving;
 * back: it leaves heading left; stuck: it never found a way out. Angles are in degrees; delta is positive when turned towards the base.
 */
export function through(apexDeg: number, n: number, p: V, slope: number, x0: number) {
  const a = (apexDeg * RAD) / 2, ya = size(apexDeg).h / 2
  const faces: { nrm: V; at: V }[] = [
    { nrm: [-Math.cos(a), Math.sin(a)], at: [x0, ya] },
    { nrm: [Math.cos(a), Math.sin(a)], at: [x0, ya] },
    { nrm: [0, -1], at: [x0, -ya] },
  ]
  const away = (f: { nrm: V; at: V }, q: V) => dot(f.nrm, [q[0] - f.at[0], q[1] - f.at[1]])
  const len = Math.hypot(1, slope)
  let d: V = [1 / len, slope / len], q = p
  const theta = Math.atan2(d[1], d[0])
  let tIn = -Infinity, tOut = Infinity, door = -1
  faces.forEach((f, k) => {
    const den = dot(f.nrm, d), t = -away(f, q) / den
    if (Math.abs(den) < 1e-12) { if (away(f, q) > 0) tOut = -Infinity } else if (den < 0) { if (t > tIn) { tIn = t; door = k } } else tOut = Math.min(tOut, t)
  })
  if (!(tIn >= -1e-9 && tIn < tOut - 1e-9)) return null
  q = [q[0] + tIn * d[0], q[1] + tIn * d[1]]
  const points: V[] = [q], bounces: V[] = []
  const i = Math.acos(-dot(faces[door].nrm, d)) / RAD
  d = bend(d, faces[door].nrm, 1 / n)!
  let tir = false, r2 = NaN, e = NaN, stuck = true
  for (let step = 0; step < 6; step++) {
    let t = Infinity, k = -1
    faces.forEach((f, j) => {
      const den = dot(f.nrm, d), s = -away(f, q) / den
      if (den > 1e-12 && s > 1e-9 && s < t) { t = s; k = j }
    })
    if (k < 0) break
    q = [q[0] + t * d[0], q[1] + t * d[1]]
    points.push(q)
    const out = faces[k]
    if (step === 0) r2 = Math.acos(dot(d, out.nrm)) / RAD
    const next = bend(d, [-out.nrm[0], -out.nrm[1]], n)
    if (!next) {
      tir = true
      bounces.push(q)
      const c = dot(d, out.nrm)
      d = [d[0] - 2 * c * out.nrm[0], d[1] - 2 * c * out.nrm[1]]
      continue
    }
    e = Math.acos(dot(next, out.nrm)) / RAD
    d = next
    stuck = false
    break
  }
  let delta = theta - Math.atan2(d[1], d[0])
  delta = (((delta + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
  const hit: Hit = { i, r2, e, delta: delta / RAD, tir, minimum: !tir && Math.abs(i - e) < 0.25 }
  return { points, bounces, slope: d[1] / Math.abs(d[0]), back: d[0] < 0, stuck, hit }
}
