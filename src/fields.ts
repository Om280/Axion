// Point charges, uniform field regions and moving particles in a plane. Metres, y up, B out of the page positive.

export type Charge = { id: string; x: number; y: number; q: number } // nC
export type Region = { id: string; kind: 'E' | 'B'; x: number; y: number; w: number; h: number; value: number; angle: number } // V/m or T
export type Particle = { id: string; x: number; y: number; vx: number; vy: number; q: number; m: number } // µC, mg
export type World = { v: 1; charges: Charge[]; regions: Region[]; particles: Particle[] }

export const WIDTH = 8, HEIGHT = 5, DURATION = 8
export const K = 8.99e9
const CORE = 0.08 // metres: a particle this close to a charge has hit it
const FRAME = 1 / 60

let count = 0
const id = () => `f${Date.now().toString(36)}${count++}`
export const newCharge = (x: number, y: number, q: number): Charge => ({ id: id(), x, y, q })
export const newRegion = (kind: 'E' | 'B', x: number, y: number, w: number, h: number, value: number, angle = -90): Region =>
  ({ id: id(), kind, x, y, w, h, value, angle })
export const newParticle = (x: number, y: number, vx: number, vy: number, q = 1, m = 1): Particle => ({ id: id(), x, y, vx, vy, q, m })

const inside = (r: Region, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h

export function fieldAt(w: World, x: number, y: number) {
  let Ex = 0, Ey = 0, V = 0, B = 0, nearest = Infinity
  for (const c of w.charges) {
    const dx = x - c.x, dy = y - c.y
    const r = Math.hypot(dx, dy)
    nearest = Math.min(nearest, r)
    if (r < CORE / 2) continue
    const k = (K * c.q * 1e-9) / r
    V += k
    Ex += (k * dx) / (r * r)
    Ey += (k * dy) / (r * r)
  }
  for (const g of w.regions) {
    if (!inside(g, x, y)) continue
    if (g.kind === 'B') B += g.value
    else {
      Ex += g.value * Math.cos((g.angle * Math.PI) / 180)
      Ey += g.value * Math.sin((g.angle * Math.PI) / 180)
    }
  }
  return { Ex, Ey, V, B, nearest }
}

export type State = { x: number; y: number; vx: number; vy: number }

/** Boris integrator (keeps speed exactly in a magnetic field), with shorter steps near charges; one state per frame */
export function run(w: World, p: Particle): State[] {
  const qm = (p.q * 1e-6) / (p.m * 1e-6)
  let { x, y, vx, vy } = p
  const out: State[] = [{ x, y, vx, vy }]
  let budget = 400000
  for (let frame = 1; frame <= DURATION / FRAME + 0.5; frame++) {
    let left = FRAME
    while (left > 1e-12 && budget-- > 0) {
      const here = fieldAt(w, x, y)
      if (here.nearest < CORE) return out
      const speed = Math.hypot(vx, vy)
      const accel = Math.abs(qm) * (Math.hypot(here.Ex, here.Ey) + speed * Math.abs(here.B))
      const dt = Math.min(left, 1 / 600, 0.01 * here.nearest / (speed + 1e-9), 0.02 * (speed + 0.1) / (accel + 1e-9))
      // half step in position, kick and turn with the field there, then the other half
      x += (vx * dt) / 2
      y += (vy * dt) / 2
      const f = fieldAt(w, x, y)
      const ax = (qm * f.Ex * dt) / 2, ay = (qm * f.Ey * dt) / 2
      const ux = vx + ax, uy = vy + ay
      const t = (qm * f.B * dt) / 2, s = (2 * t) / (1 + t * t)
      const px = ux + uy * t, py = uy - ux * t
      vx = ux + py * s + ax
      vy = uy - px * s + ay
      x += (vx * dt) / 2
      y += (vy * dt) / 2
      left -= dt
    }
    if (budget <= 0 || x < -4 || x > WIDTH + 4 || y < -4 || y > HEIGHT + 4) break
    out.push({ x, y, vx, vy })
  }
  return out
}

const num = (v: unknown, lo: number, hi: number, what: string) => {
  if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw new Error(`bad ${what}`)
  return v
}

export function parseWorld(text: string): World {
  const raw = JSON.parse(text) as World
  if (raw?.v !== 1) throw new Error('not an Axion fields setup')
  const ids = new Set<string>()
  const list = <T extends { id: string }>(items: unknown, max: number, read: (o: T) => T): T[] => {
    if (!Array.isArray(items) || items.length > max) throw new Error(`more than ${max} of one thing, or a missing list`)
    return (items as T[]).map(o => {
      if (typeof o?.id !== 'string' || ids.has(o.id)) throw new Error('bad id')
      ids.add(o.id)
      return read(o)
    })
  }
  const pos = (v: unknown) => num(v, -2, 10, 'position')
  return {
    v: 1,
    charges: list<Charge>(raw.charges, 12, c => ({ id: c.id, x: pos(c.x), y: pos(c.y), q: num(c.q, -100, 100, 'charge') })),
    regions: list<Region>(raw.regions, 6, g => {
      if (g.kind !== 'E' && g.kind !== 'B') throw new Error('unknown region')
      return { id: g.id, kind: g.kind, x: pos(g.x), y: pos(g.y), w: num(g.w, 0.2, 10, 'width'), h: num(g.h, 0.2, 8, 'height'), value: num(g.value, -1000, 1000, 'field'), angle: num(g.angle, -180, 180, 'angle') }
    }),
    particles: list<Particle>(raw.particles, 8, p => ({ id: p.id, x: pos(p.x), y: pos(p.y), vx: num(p.vx, -50, 50, 'velocity'), vy: num(p.vy, -50, 50, 'velocity'), q: num(p.q, -10, 10, 'particle charge'), m: num(p.m, 0.1, 100, 'mass') })),
  }
}

const world = (o: Partial<World>): World => ({ v: 1, charges: [], regions: [], particles: [], ...o })
/** speed that keeps a 1 µC, 1 mg particle circling a −Q nC charge at radius r */
export const orbitSpeed = (Q: number, r: number) => Math.sqrt((K * Q * 1e-9) / r)

export const EXAMPLES: Record<string, () => World> = {
  'Dipole field': () => world({ charges: [newCharge(3, 2.5, 5), newCharge(5, 2.5, -5)] }),
  'Circle in a magnetic field': () => world({ regions: [newRegion('B', 0, 0, 8, 5, 2)], particles: [newParticle(4, 3.5, 2, 0)] }),
  'Deflection between plates': () => world({ regions: [newRegion('E', 2, 1, 4, 3, 2)], particles: [newParticle(0.5, 3.5, 3, 0)] }),
  'Velocity selector': () => world({
    regions: [newRegion('E', 1.5, 1, 5, 3, 4, 90), newRegion('B', 1.5, 1, 5, 3, 2)],
    particles: [newParticle(0.5, 2.5, 2, 0), newParticle(0.5, 2, 3, 0)],
  }),
  'Mass spectrometer': () => world({
    regions: [newRegion('B', 2, 0, 6, 5, 2)],
    particles: [newParticle(1, 4.5, 2, 0, 1, 1), newParticle(1, 4.5, 2, 0, 1, 2)],
  }),
  'Orbit round a charge': () => world({ charges: [newCharge(4, 2.5, -20)], particles: [newParticle(4, 1, orbitSpeed(20, 1.5), 0)] }),
  'Rutherford scattering': () => world({
    charges: [newCharge(5, 2.5, 20)],
    particles: [0.1, 0.4, 0.9, -0.4, -1.4].map(b => newParticle(0.3, 2.5 + b, 10, 0)),
  }),
}
