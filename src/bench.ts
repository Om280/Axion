// Optics bench: paraxial rays (height, slope along the direction of travel) through lenses and mirrors on one axis.

export type Kind = 'lens' | 'mirror'
/** x in cm along the bench. f > 0 converges (convex lens, concave mirror); a mirror with f = 0 is flat. */
export type Element = { id: string; kind: Kind; x: number; f: number }
export type Bench = { v: 1; far: boolean; x: number; h: number; angle: number; elements: Element[] }

export const LENGTH = 200

let count = 0
export const newElement = (kind: Kind, x: number, f: number): Element => ({ id: `e${Date.now().toString(36)}${count++}`, kind, x, f })

export const nameOf = (e: Element) =>
  e.kind === 'lens' ? (e.f > 0 ? 'Convex lens' : 'Concave lens') : e.f === 0 ? 'Plane mirror' : e.f > 0 ? 'Concave mirror' : 'Convex mirror'
const power = (e: Element) => (e.f === 0 ? 0 : 1 / e.f)

/** the elements light meets, in order, starting from x going right; mirrors turn it round */
export function sequence(b: Bench) {
  const met: { e: Element; distance: number; dir: number }[] = []
  let x = b.far ? -1 : b.x, dir = 1, last: Element | null = null
  while (met.length < 12) {
    const ahead = b.elements.filter(e => e !== last && (e.x - x) * dir >= (last ? 0 : 1e-9))
      .sort((p, q) => (p.x - q.x) * dir)[0]
    if (!ahead) break
    const distance = (ahead.x - x) * dir
    x = ahead.x
    last = ahead
    met.push({ e: ahead, distance, dir })
    if (ahead.kind === 'mirror') dir = -dir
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
  real: boolean
}

/** the image after each element met, plus the matrix of the whole system (from the object, or from the first element) */
export function analyse(b: Bench) {
  const met = sequence(b)
  let M: Matrix = [1, 0, 0, 1]
  const images: Image[] = met.map(({ e, distance, dir }, i) => {
    if (i || !b.far) M = travel(M, distance)
    M = bend(M, power(e))
    const out = e.kind === 'mirror' ? -dir : dir
    const [A, B, C, D] = M
    // object on the bench: where rays from one object point meet again. Far object: where a parallel bundle meets.
    const [num, den] = b.far ? [A, C] : [B, D]
    const s = Math.abs(den) < 1e-9 ? Infinity : -num / den
    const angle = (b.angle * Math.PI) / 180
    const height = !Number.isFinite(s) ? Infinity : b.far ? (B + s * D) * angle : (A + s * C) * b.h
    return { element: e, s, x: e.x + out * s, height, real: s > 0 && Number.isFinite(s) }
  })
  return { met, M, images }
}

/** one ray as bench points [x, y]; also the direction it finally leaves in */
export function trace(b: Bench, y: number, slope: number) {
  let x = b.far ? 0 : b.x
  const points: [number, number][] = [[x, y]]
  let dir = 1
  for (const { e } of sequence(b)) {
    y += slope * Math.abs(e.x - x)
    x = e.x
    points.push([x, y])
    slope -= power(e) * y
    if (e.kind === 'mirror') dir = -dir
  }
  return { points, dir, slope }
}

const num = (v: unknown, lo: number, hi: number, what: string) => {
  if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw new Error(`bad ${what}`)
  return v
}

export function parseBench(text: string): Bench {
  const raw = JSON.parse(text) as Bench
  if (raw?.v !== 1 || !Array.isArray(raw.elements) || raw.elements.length > 8) throw new Error('not an Axion optics bench (or more than 8 elements)')
  const ids = new Set<string>()
  const elements = raw.elements.map(e => {
    if (e?.kind !== 'lens' && e?.kind !== 'mirror') throw new Error('unknown element')
    if (typeof e.id !== 'string' || ids.has(e.id)) throw new Error('bad id')
    ids.add(e.id)
    const f = num(e.f, -500, 500, 'focal length')
    if (Math.abs(f) < 1 && !(e.kind === 'mirror' && f === 0)) throw new Error('focal length must be at least 1 cm')
    return { id: e.id, kind: e.kind, x: num(e.x, 0, LENGTH, 'position'), f }
  })
  return { v: 1, far: raw.far === true, x: num(raw.x, 0, LENGTH, 'object position'), h: num(raw.h, -30, 30, 'object height'), angle: num(raw.angle, -10, 10, 'angle'), elements }
}

const bench = (o: Partial<Bench>, ...elements: Element[]): Bench => ({ v: 1, far: false, x: 40, h: 10, angle: 3, elements, ...o })

export const EXAMPLES: Record<string, () => Bench> = {
  'Single lens': () => bench({}, newElement('lens', 100, 25)),
  'Two lenses': () => bench({ x: 30, h: 8 }, newElement('lens', 80, 30), newElement('lens', 100, 40)),
  'Compound microscope': () => bench({ x: 47.5, h: 1 }, newElement('lens', 50, 2), newElement('lens', 65, 5)),
  'Astronomical telescope': () => bench({ far: true }, newElement('lens', 50, 80), newElement('lens', 150, 20)),
  'Galilean telescope': () => bench({ far: true }, newElement('lens', 60, 80), newElement('lens', 120, -20)),
  'Reflecting telescope': () => bench({ far: true }, newElement('lens', 160, -40), newElement('mirror', 180, 60)),
  'Lens and mirror': () => bench({ x: 20 }, newElement('lens', 60, 20), newElement('mirror', 140, 30)),
}
