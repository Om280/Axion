// Optics bench: paraxial rays (height, slope along the direction of travel) through lenses, mirrors and slabs on one axis;
// prisms are traced for real (bench-prism.ts).
import { cauchy, through, type Hit } from './bench-prism.ts'

export type Kind = 'lens' | 'mirror' | 'slab' | 'prism' | 'aperture' | 'screen'
/**
 * x in cm along the bench. f > 0 converges (convex lens, concave mirror); a mirror with f = 0 is flat.
 * A slab has thickness `thick` and index `n` (x is its middle); a prism has apex angle `apex` (degrees, base down) and index `n`;
 * an aperture lets through rays within `open` cm of the axis; a screen stops the light.
 */
export type Element = { id: string; kind: Kind; x: number; f: number; thick?: number; n?: number; apex?: number; open?: number }
/** point: an object on the axis, with no size; white: white light, which a prism spreads into a spectrum */
export type Bench = { v: 1; far: boolean; point?: boolean; white?: boolean; x: number; h: number; angle: number; elements: Element[] }

export const LENGTH = 200

const DEFAULTS: Partial<Record<Kind, Partial<Element>>> = { slab: { thick: 6, n: 1.5 }, prism: { apex: 60, n: 1.5 }, aperture: { open: 4 } }
let count = 0
export const newElement = (kind: Kind, x: number, f: number, o: Partial<Element> = {}): Element =>
  ({ id: `e${Date.now().toString(36)}${count++}`, kind, x, f, ...DEFAULTS[kind], ...o })

export const nameOf = (e: Element) =>
  e.kind === 'lens' ? (e.f > 0 ? 'Convex lens' : 'Concave lens')
    : e.kind === 'mirror' ? (e.f === 0 ? 'Plane mirror' : e.f > 0 ? 'Concave mirror' : 'Convex mirror')
      : { slab: 'Glass slab', prism: 'Prism', aperture: 'Aperture', screen: 'Screen' }[e.kind]
const power = (e: Element) => ((e.kind === 'lens' || e.kind === 'mirror') && e.f !== 0 ? 1 / e.f : 0)
/** a slab moves the image towards the observer by t (1 − 1/n) */
export const slabShift = (e: Element) => (e.thick ?? 0) * (1 - 1 / (e.n ?? 1))
/** deviation (radians) of a prism at minimum deviation; NaN when the light cannot get out (total internal reflection) */
export const deviation = (e: Element) => {
  const A = ((e.apex ?? 0) * Math.PI) / 180, k = (e.n ?? 1) * Math.sin(A / 2)
  return k < 1 ? 2 * Math.asin(k) - A : NaN
}
/** the lens positions (cm from the object) that focus it on a screen D away, and how far apart they are: f = (D² − d²) / 4D */
export function displacement(D: number, f: number) {
  if (!(f > 0) || D < 4 * f) return null
  const d = Math.sqrt(D * D - 4 * D * f)
  return { u1: (D - d) / 2, u2: (D + d) / 2, d }
}

/** the elements light meets, in order, starting from x going right; mirrors turn it round; a screen ends the path */
export function sequence(b: Bench) {
  const met: { e: Element; distance: number; dir: number }[] = []
  let x = b.far ? -1 : b.x, dir = 1, last: Element | null = null
  // met since the light last turned round, so that elements at the same place are each passed once
  let seen = new Set<Element>()
  while (met.length < 12) {
    const ahead = b.elements.filter(e => !seen.has(e) && (e.x - x) * dir >= (last ? 0 : 1e-9))
      .sort((p, q) => (p.x - q.x) * dir)[0]
    if (!ahead) break
    const distance = (ahead.x - x) * dir
    x = ahead.x
    last = ahead
    seen.add(ahead)
    met.push({ e: ahead, distance, dir })
    if (ahead.kind === 'screen') break
    if (ahead.kind === 'mirror') { dir = -dir; seen = new Set([ahead]) }
  }
  return met
}

export type Matrix = [A: number, B: number, C: number, D: number]
const travel = ([A, B, C, D]: Matrix, s: number): Matrix => [A + s * C, B + s * D, C, D]
const bend = ([A, B, C, D]: Matrix, P: number): Matrix => [A, B, C - P * A, D - P * B]

export type Image = {
  element: Element
  /** distance after that element along the light's path (negative = virtual); Infinity if the rays leave parallel */
  s: number
  x: number
  /** image height in cm (object on the bench), signed */
  height: number
  /** lateral magnification (object on the bench, not a point); negative = inverted */
  m: number
  real: boolean
}

/** the image after each element met, the matrix of the whole system (from the object, or from the first element) and its equivalent focal length */
export function analyse(b: Bench) {
  const met = sequence(b)
  let M: Matrix = [1, 0, 0, 1], S: Matrix = [1, 0, 0, 1]
  // what a prism adds to every ray, however it started: [height, slope]
  let off: [number, number] = [0, 0]
  const h = b.point ? 0 : b.h
  const images: Image[] = met.map(({ e, distance, dir }, i) => {
    const lead = i || !b.far ? distance : 0, sh = e.kind === 'slab' ? slabShift(e) : 0
    const go = (m: Matrix, d: number): Matrix => { m = bend(travel(m, d), power(e)); return sh ? travel(m, -sh) : m }
    M = go(M, lead)
    S = go(S, i ? distance : 0)
    off = [off[0] + (lead - sh) * off[1], off[1]]
    off = [off[0], off[1] - power(e) * off[0] - (e.kind === 'prism' ? Math.tan(deviation(e) || 0) : 0)]
    const out = e.kind === 'mirror' ? -dir : dir
    const [A, B, C, D] = M
    // object on the bench: where rays from one object point meet again. Far object: where a parallel bundle meets.
    const [num, den] = b.far ? [A, C] : [B, D]
    const s = Math.abs(den) < 1e-9 ? Infinity : -num / den
    const angle = (b.angle * Math.PI) / 180
    const height = !Number.isFinite(s) ? Infinity : (b.far ? (B + s * D) * angle : (A + s * C) * h) + off[0] + s * off[1]
    const m = b.far || b.point || !Number.isFinite(s) ? NaN : A + s * C
    // after a prism the paraxial matrix is not enough: take the image from the rays actually traced
    const traced = met.slice(0, i + 1).some(t => t.e.kind === 'prism') ? tracedImage(b, met, i, out) : null
    return traced ? { element: e, ...traced } : { element: e, s, x: e.x + out * s, height, m, real: s > 0 && Number.isFinite(s) }
  })
  return { met, M, F: Math.abs(S[2]) < 1e-9 ? Infinity : -1 / S[2], images }
}

/** where the three drawn rays start: [height, slope] */
export function startsOf(b: Bench): [number, number][] {
  const met = sequence(b)
  // three rays from the object tip, or a parallel bundle from a far object
  const first = met[0]?.e.x ?? LENGTH
  const slope = Math.tan((b.angle * Math.PI) / 180)
  const gap = first - b.x || 1
  // the usual three: parallel to the axis, through the centre, and through the first element's focus (aimed at the near focus for a converging one)
  const e0 = met[0]?.e
  const toFocus = e0 && (e0.kind === 'lens' || e0.kind === 'mirror') && e0.f ? e0.x - e0.f - b.x : 0
  const oy = b.point ? 0 : b.h
  return b.far
    ? [-10, 0, 10].map(y => [y - slope * first, slope])
    : b.point ? [-10, 0, 10].map(t => [0, t / gap])
      : [[oy, 0], [oy, -oy / gap], Math.abs(toFocus) > 1 ? [oy, -oy / toFocus] : [oy, (-oy / 2 - oy) / gap]]
}

export type Line = { p: [number, number]; d: [number, number] }
/**
 * the point nearest to all the lines (least squares); null if they are parallel. One line has no meeting point, so the point of it
 * nearest to `ref` (where the light started) stands in.
 */
export function meetPoint(lines: Line[], ref: [number, number]): [number, number] | null {
  const ls = lines.map(({ p, d }) => ({ p, d: [d[0] / Math.hypot(...d), d[1] / Math.hypot(...d)] }))
  if (ls.length === 1) {
    const { p, d } = ls[0], t = (ref[0] - p[0]) * d[0] + (ref[1] - p[1]) * d[1]
    return [p[0] + t * d[0], p[1] + t * d[1]]
  }
  let a = 0, b = 0, c = 0, r0 = 0, r1 = 0
  for (const { p, d } of ls) { // each line adds the squared distance to it: (I − d dᵀ)
    const m00 = 1 - d[0] * d[0], m01 = -d[0] * d[1], m11 = 1 - d[1] * d[1]
    a += m00; b += m01; c += m11
    r0 += m00 * p[0] + m01 * p[1]; r1 += m01 * p[0] + m11 * p[1]
  }
  const det = a * c - b * b
  return ls.length < 2 || det < 1e-10 * ls.length ** 2 ? null : [(c * r0 - b * r1) / det, (a * r1 - b * r0) / det]
}

/**
 * the image after element i when a prism came before it: where the emergent rays meet, or appear to come from when they diverge.
 * Rays that miss a prism, or never get out, are left out. null when no ray gets through (the paraxial image is then all there is).
 */
function tracedImage(b: Bench, met: { e: Element }[], i: number, out: number): Omit<Image, 'element'> | null {
  const cut = met[i].e.kind === 'screen' || met[i].e.kind === 'aperture' ? i : i + 1 // those two stop the rays: look at the light just before
  const sub = { ...b, elements: [...new Set(met.slice(0, cut).map(t => t.e))] }
  const hits = met.slice(0, cut).filter(t => t.e.kind === 'prism').length
  const starts = startsOf(b)
  const rays = starts.map(([y, u]) => trace(sub, y, u)).filter(r => !r.ended && r.prisms.length === hits)
  const dir = rays.some(r => r.dir === out) ? out : rays[0]?.dir // a ray turned back by the prism is another bundle
  const lines = rays.filter(r => r.dir === dir).map(r => ({ end: r.points.at(-1)!, d: [r.dir, r.slope] as [number, number] }))
  if (!lines.length) return null
  const at = meetPoint(lines.map(l => ({ p: l.end, d: l.d })), [b.far ? 0 : b.x, starts[1][0]])
  if (!at) return { s: Infinity, x: out * Infinity, height: Infinity, m: NaN, real: false }
  const [X, Y] = at
  return { s: out * (X - met[i].e.x), x: X, height: Y, m: b.far || b.point || !b.h ? NaN : Y / b.h, real: lines.every(l => (X - l.end[0]) * dir > 0) }
}

/**
 * one ray as bench points [x, y]; also the direction it finally leaves in, and whether something stopped it.
 * `um` is the wavelength in µm, for prisms whose index depends on colour; prisms lists what happened to the ray in each.
 */
export function trace(b: Bench, y: number, slope: number, um?: number) {
  let x = b.far ? 0 : b.x
  const points: [number, number][] = [[x, y]]
  const prisms: (Hit & { id: string })[] = [], bounces: [number, number][] = []
  let dir = 1, ended = false
  for (const { e } of sequence(b)) {
    if (e.kind === 'prism') {
      const at = (v: number) => (dir > 0 ? v : 2 * e.x - v) // light going left meets the prism mirrored
      const t = through(e.apex ?? 0, um ? cauchy(e.n ?? 1, um) : e.n ?? 1, [at(x), y], slope, e.x)
      if (!t) { y += slope * Math.abs(e.x - x); x = e.x; points.push([x, y]); continue }
      for (const [a, c] of t.points) points.push([at(a), c])
      for (const [a, c] of t.bounces) bounces.push([at(a), c])
      prisms.push({ id: e.id, ...t.hit })
      ;[x, y] = [at(t.points.at(-1)![0]), t.points.at(-1)![1]]
      slope = t.slope
      if (t.stuck) { ended = true; break }
      if (t.back) { dir = -dir; break }
      continue
    }
    if (e.kind === 'slab') {
      // in at one face, along the glass at slope / n, out at the other still at the old slope
      const half = (e.thick ?? 0) / 2, enter = e.x - dir * half
      y += slope * Math.abs(enter - x)
      points.push([enter, y])
      y += (slope / (e.n ?? 1)) * 2 * half
      x = e.x + dir * half
      points.push([x, y])
      continue
    }
    y += slope * Math.abs(e.x - x)
    x = e.x
    points.push([x, y])
    if (e.kind === 'screen' || (e.kind === 'aperture' && Math.abs(y) > (e.open ?? 0))) { ended = true; break }
    slope -= power(e) * y
    if (e.kind === 'mirror') dir = -dir
  }
  return { points, dir, slope, ended, prisms, bounces }
}

const f3 = (v: number) => (Number.isFinite(v) ? String(+v.toPrecision(3)) : '∞')

/** the image in words: where, real or virtual, upright or inverted, and how big */
export function describe(b: Bench, im: Image) {
  if (!Number.isFinite(im.s)) return 'rays leave parallel: image at infinity'
  const kind = im.real ? 'real' : 'virtual'
  const where = `at ${f3(im.x)} cm on the bench (|v| = ${f3(Math.abs(im.s))} cm)`
  const orient = b.far || b.point ? '' : `${im.m < 0 ? 'inverted' : 'upright'}, ${Math.abs(Math.abs(im.m) - 1) < 0.005 ? 'same size' : Math.abs(im.m) > 1 ? 'magnified' : 'diminished'}, `
  const size = b.far ? `, height ${f3(im.height)} cm`
    : b.point ? '' : `, m = ${f3(im.m)}, height ${f3(im.height)} cm`
  if (im.element.kind === 'screen')
    return Math.abs(im.s) < 0.5 ? `the image falls on the screen: ${kind}, ${orient}${size.slice(2)}` : `the image forms ${f3(Math.abs(im.s))} cm ${im.s > 0 ? 'beyond' : 'in front of'} the screen, so the spot there is blurred`
  return `${kind}, ${orient}${where}${size}`
}

const num = (v: unknown, lo: number, hi: number, what: string) => {
  if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw new Error(`bad ${what}`)
  return v
}

export function parseBench(text: string): Bench {
  const raw = JSON.parse(text) as Bench
  if (raw?.v !== 1 || !Array.isArray(raw.elements) || raw.elements.length > 8) throw new Error('not an Axion optics bench (or more than 8 elements)')
  const ids = new Set<string>()
  const elements = raw.elements.map((e): Element => {
    if (!['lens', 'mirror', 'slab', 'prism', 'aperture', 'screen'].includes(e?.kind)) throw new Error('unknown element')
    if (typeof e.id !== 'string' || ids.has(e.id)) throw new Error('bad id')
    ids.add(e.id)
    const base = { id: e.id, kind: e.kind, x: num(e.x, 0, LENGTH, 'position') }
    if (e.kind === 'lens' || e.kind === 'mirror') {
      const f = num(e.f, -500, 500, 'focal length')
      if (Math.abs(f) < 1 && !(e.kind === 'mirror' && f === 0)) throw new Error('focal length must be at least 1 cm')
      return { ...base, f }
    }
    if (e.kind === 'slab') return { ...base, f: 0, thick: num(e.thick, 0.1, 100, 'thickness'), n: num(e.n, 1, 3, 'refractive index') }
    if (e.kind === 'prism') return { ...base, f: 0, apex: num(e.apex, 1, 90, 'apex angle'), n: num(e.n, 1, 3, 'refractive index') }
    if (e.kind === 'aperture') return { ...base, f: 0, open: num(e.open, 0.1, 100, 'opening') }
    return { ...base, f: 0 }
  })
  return { v: 1, far: raw.far === true, point: raw.point === true, x: num(raw.x, 0, LENGTH, 'object position'), h: num(raw.h, -30, 30, 'object height'), angle: num(raw.angle, -60, 60, 'angle'), elements, ...(raw.white === true ? { white: true } : {}) }
}

const bench = (o: Partial<Bench>, ...elements: Element[]): Bench => ({ v: 1, far: false, point: false, x: 40, h: 10, angle: 3, elements, ...o })

export const EXAMPLES: Record<string, () => Bench> = {
  'Single lens': () => bench({}, newElement('lens', 100, 25)),
  'Plane mirror': () => bench({ x: 60 }, newElement('mirror', 100, 0)),
  'Two lenses': () => bench({ x: 30, h: 8 }, newElement('lens', 80, 30), newElement('lens', 100, 40)),
  'Two lenses in contact': () => bench({ x: 40 }, newElement('lens', 100, 20), newElement('lens', 100, 30)),
  'Compound microscope': () => bench({ x: 47.5, h: 1 }, newElement('lens', 50, 2), newElement('lens', 65, 5)),
  'Astronomical telescope': () => bench({ far: true }, newElement('lens', 50, 80), newElement('lens', 150, 20)),
  'Galilean telescope': () => bench({ far: true }, newElement('lens', 60, 80), newElement('lens', 120, -20)),
  'Reflecting telescope': () => bench({ far: true }, newElement('lens', 160, -40), newElement('mirror', 180, 60)),
  'Lens and mirror': () => bench({ x: 20 }, newElement('lens', 60, 20), newElement('mirror', 140, 30)),
  'Lens and plane mirror': () => bench({ x: 30 }, newElement('lens', 60, 20), newElement('mirror', 110, 0)),
  'Silvered lens (acts as a mirror)': () => bench({ x: 60 }, newElement('lens', 100, 20), newElement('mirror', 100, 0)),
  'Displacement method': () => bench({ x: 10 }, newElement('lens', 50, 24), newElement('screen', 110, 0)),
  'Lens, aperture and screen': () => bench({ x: 20 }, newElement('lens', 60, 20), newElement('aperture', 75, 0, { open: 5 }), newElement('screen', 100, 0)),
  'Glass slab': () => bench({ x: 20, h: 5 }, newElement('slab', 80, 0, { thick: 9, n: 1.5 })),
  'Prism': () => bench({ far: true, angle: 18.6 }, newElement('prism', 60, 0, { apex: 60, n: 1.5 })),
}
