// Point charges, uniform field regions and moving particles in a plane, in SI units. y up, B out of the page positive.
// The scene is WIDTH x HEIGHT scene units and one unit is `len` metres (1 m, unless a setup says otherwise: nuclei use 100 fm).
// The 8 s of playback stand for `span` seconds of real time, so that microsecond and nanosecond motion can be watched.

export type Charge = { id: string; x: number; y: number; q: number } // C
export type Region = { id: string; kind: 'E' | 'B'; x: number; y: number; w: number; h: number; value: number; angle: number } // V/m or T
export type Particle = { id: string; x: number; y: number; vx: number; vy: number; q: number; m: number; name?: string } // C, kg, m/s
export type World = { v: 2; charges: Charge[]; regions: Region[]; particles: Particle[]; interact?: boolean; span: number; len?: number; pair?: number } // pair: multiplier on the particle-particle force (1 unless migrated)

export const WIDTH = 8, HEIGHT = 5, DURATION = 8
export const K = 8.99e9
export const E_C = 1.602176634e-19 // elementary charge, C
export const EV = E_C // J per eV
export const U_KG = 1.66053906660e-27 // atomic mass unit, kg
export const MP = 1.00728 * U_KG // proton mass, kg
export const VMAX = 1e8 // m/s: the model is not relativistic, so keep well below c
export const EPS = 0.02 // softening length of the particle-particle force, scene units
const CORE = 0.08 // scene units: a particle this close to a charge has hit it
const FRAME = 1 / 60

let count = 0
const id = () => `f${Date.now().toString(36)}${count++}`
export const newCharge = (x: number, y: number, q: number): Charge => ({ id: id(), x, y, q })
export const newRegion = (kind: 'E' | 'B', x: number, y: number, w: number, h: number, value: number, angle = -90): Region =>
  ({ id: id(), kind, x, y, w, h, value, angle })
export const newParticle = (x: number, y: number, vx: number, vy: number, q = E_C, m = MP, name?: string): Particle => ({ id: id(), x, y, vx, vy, q, m, ...(name && { name }) })

const inside = (r: Region, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h

export function fieldAt(w: World, x: number, y: number) {
  const L = w.len ?? 1
  let Ex = 0, Ey = 0, V = 0, B = 0, nearest = Infinity
  for (const c of w.charges) {
    const dx = x - c.x, dy = y - c.y
    const r = Math.hypot(dx, dy)
    nearest = Math.min(nearest, r)
    if (r < CORE / 2) continue
    const k = (K * c.q) / (r * L)
    V += k
    Ex += (k * dx) / (r * r * L)
    Ey += (k * dy) / (r * r * L)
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

/** position in scene units, velocity in m/s */
export type State = { x: number; y: number; vx: number; vy: number }

/**
 * Boris integrator (keeps speed exactly in a magnetic field), with shorter steps near charges; one state per frame.
 * It runs in playback time with positions in scene units, so every number is of order one whatever the physical scale:
 * u = v sigma / len, a_E = sigma^2 (q/m) E / len, and the turning rate in B is sigma (q/m) B, with sigma = span / DURATION.
 * With `together`, particles also push on each other (softened Coulomb force) and share one step size.
 */
function simulate(w: World, ps: Particle[], together: boolean): State[][] {
  const n = ps.length
  const L = w.len ?? 1, sig = w.span / DURATION
  const G = w.pair ?? 1
  const A = ps.map(p => (sig * sig * p.q) / (p.m * L)) // scene units per playback s^2, per V/m
  const C = ps.map(p => (sig * p.q) / p.m) // rad per playback s, per T
  const S = ps.map(({ x, y, vx, vy }) => ({ x, y, vx: (vx * sig) / L, vy: (vy * sig) / L }))
  const phys = (s: State): State => ({ x: s.x, y: s.y, vx: (s.vx * L) / sig, vy: (s.vy * L) / sig })
  const out = S.map(s => [phys(s)])
  const alive = ps.map(() => true)
  const at = (i: number, x: number, y: number) => {
    const f = { ...fieldAt(w, x, y), pair: Infinity }
    if (together)
      for (let j = 0; j < n; j++) {
        if (j === i || !alive[j]) continue
        const dx = x - S[j].x, dy = y - S[j].y, r2 = dx * dx + dy * dy + EPS * EPS
        const k = (G * K * ps[j].q) / (L * L * r2 * Math.sqrt(r2))
        f.Ex += k * dx
        f.Ey += k * dy
        f.pair = Math.min(f.pair, Math.sqrt(r2))
      }
    return f
  }
  let budget = 150000 // particle-steps
  for (let frame = 1; frame <= DURATION / FRAME + 0.5; frame++) {
    let left = FRAME
    while (left > 1e-12 && budget > 0 && alive.some(Boolean)) {
      const here = S.map((s, i) => (alive[i] ? at(i, s.x, s.y) : null))
      here.forEach((h, i) => { if (h && h.nearest < CORE) alive[i] = false })
      const vmax = Math.max(...S.map((s, i) => (alive[i] ? Math.hypot(s.vx, s.vy) : 0)))
      let dt = Math.min(left, 1 / 600)
      here.forEach((h, i) => {
        if (!h || !alive[i]) return
        const speed = Math.hypot(S[i].vx, S[i].vy)
        const accel = Math.abs(A[i]) * Math.hypot(h.Ex, h.Ey) + Math.abs(C[i]) * speed * Math.abs(h.B)
        dt = Math.min(dt, (0.01 * h.nearest) / (speed + 1e-9), (0.01 * h.pair) / (speed + vmax + 1e-9), (0.02 * (speed + 0.1)) / (accel + 1e-9))
      })
      budget -= alive.filter(Boolean).length
      // half step in position, kick and turn with the field there, then the other half
      S.forEach((s, i) => { if (alive[i]) { s.x += (s.vx * dt) / 2; s.y += (s.vy * dt) / 2 } })
      const f = S.map((s, i) => (alive[i] ? at(i, s.x, s.y) : null))
      S.forEach((s, i) => {
        const g = f[i]
        if (!g || !alive[i]) return
        const ax = (A[i] * g.Ex * dt) / 2, ay = (A[i] * g.Ey * dt) / 2
        const ux = s.vx + ax, uy = s.vy + ay
        const t = (C[i] * g.B * dt) / 2, k = (2 * t) / (1 + t * t)
        const px = ux + uy * t, py = uy - ux * t
        s.vx = ux + py * k + ax
        s.vy = uy - px * k + ay
        s.x += (s.vx * dt) / 2
        s.y += (s.vy * dt) / 2
      })
      left -= dt
    }
    S.forEach((s, i) => {
      if (!alive[i]) return
      if (budget <= 0 || s.x < -4 || s.x > WIDTH + 4 || s.y < -4 || s.y > HEIGHT + 4) alive[i] = false
      else out[i].push(phys(s))
    })
    if (!alive.some(Boolean)) break
  }
  return out
}

export const run = (w: World, p: Particle): State[] => simulate(w, [p], false)[0]
/** every particle's path; independent unless the setup says they act on each other */
export const runAll = (w: World): State[][] =>
  w.interact && w.particles.length > 1 ? simulate(w, w.particles, true) : w.particles.map(p => run(w, p))

/** a 1-2-5 number near x */
const nice = (x: number) => {
  const n = 10 ** Math.floor(Math.log10(x)), m = x / n
  return n * (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10)
}
/** a playback time (s) in which the fastest particle crosses about 1.5 scene widths */
export function autoSpan(w: World): number {
  const L = w.len ?? 1
  let v = 0
  for (const p of w.particles) {
    const f = fieldAt(w, p.x, p.y)
    v = Math.max(v, Math.hypot(p.vx, p.vy), Math.sqrt(2 * (Math.abs(p.q) / p.m) * Math.hypot(f.Ex, f.Ey) * 3 * L))
  }
  return v > 0 ? nice((12 * L) / v) : w.span
}

const num = (v: unknown, lo: number, hi: number, what: string) => {
  if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw new Error(`bad ${what}`)
  return v
}

// Files from before real units used µC, mg and seconds-long runs (a proton was 1 µC, 1 mg). They are converted to the same
// motion at 1e5 times the speed: B x s/kappa, E and charges x s²/kappa, velocities x s, the 8 s of playback becoming 80 µs.
const OLD = 1e5, KAPPA = E_C / MP
// Grains pulled on each other with the SI force on µC and mg: a_i = K q_i q_j / (m_i r²) with q_i q_j / m_i in µC²/mg, i.e. a factor 1e-6
// on the numbers. After conversion (q x E_C, m x MP, time / OLD) the same expression is smaller by E_C KAPPA / (1e-6 OLD²), so the
// migrated world carries that factor in `pair`: the coupling between grains stays in the old ratio to the applied fields.
export const PAIR_V1 = (1e-6 * OLD * OLD) / (E_C * KAPPA)
function fromV1(raw: Record<string, unknown>): Record<string, unknown> {
  const f = (n: unknown, k: number) => (typeof n === 'number' ? n * k : n)
  const list = (a: unknown, g: (o: Record<string, unknown>) => object) =>
    Array.isArray(a) ? a.map(o => (o && typeof o === 'object' ? { ...o, ...g(o as Record<string, unknown>) } : o)) : a
  return {
    ...raw, v: 2, span: DURATION / OLD, ...(raw.interact === true && { pair: PAIR_V1 }),
    charges: list(raw.charges, c => ({ q: f(c.q, (1e-9 * OLD * OLD) / KAPPA) })),
    regions: list(raw.regions, g => ({ value: f(g.value, (g.kind === 'B' ? OLD : OLD * OLD) / KAPPA) })),
    particles: list(raw.particles, p => ({ q: f(p.q, E_C), m: f(p.m, MP), vx: f(p.vx, OLD), vy: f(p.vy, OLD) })),
  }
}

export function parseWorld(text: string): World {
  let raw = JSON.parse(text) as World
  if ((raw as { v?: number })?.v === 1) raw = fromV1(raw as unknown as Record<string, unknown>) as unknown as World
  if (raw?.v !== 2) throw new Error('not an Axion fields setup')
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
    v: 2,
    span: num(raw.span, 1e-24, 1e6, 'time span'),
    ...(raw.len !== undefined && { len: num(raw.len, 1e-16, 1e3, 'scale') }),
    charges: list<Charge>(raw.charges, MAX.charges, c => ({ id: c.id, x: pos(c.x), y: pos(c.y), q: num(c.q, -1e-2, 1e-2, 'charge') })),
    regions: list<Region>(raw.regions, MAX.regions, g => {
      if (g.kind !== 'E' && g.kind !== 'B') throw new Error('unknown region')
      return { id: g.id, kind: g.kind, x: pos(g.x), y: pos(g.y), w: num(g.w, 0.2, 10, 'width'), h: num(g.h, 0.2, 8, 'height'), value: num(g.value, -1e9, 1e9, 'field'), angle: num(g.angle, -180, 180, 'angle') }
    }),
    particles: list<Particle>(raw.particles, MAX.particles, p => ({
      id: p.id, x: pos(p.x), y: pos(p.y), vx: num(p.vx, -VMAX, VMAX, 'velocity'), vy: num(p.vy, -VMAX, VMAX, 'velocity'),
      q: num(p.q, -1e-2, 1e-2, 'particle charge'), m: num(p.m, 1e-32, 1e3, 'mass'),
      ...(typeof p.name === 'string' && p.name && { name: p.name.slice(0, 24) }),
    })),
    ...(raw.interact === true && { interact: true }),
    ...(raw.pair !== undefined && { pair: num(raw.pair, 0, 1e30, 'pair coupling') }),
  }
}

export const MAX = { charges: 40, regions: 6, particles: 24 }

// charge in e and mass in u (nuclear masses for the ions)
export const SPECIES: Record<string, { name: string; e: number; u: number }> = {
  electron: { name: 'Electron', e: -1, u: 0.00054858 },
  proton: { name: 'Proton', e: 1, u: 1.00728 },
  positron: { name: 'Positron', e: 1, u: 0.00054858 },
  alpha: { name: 'Alpha particle', e: 2, u: 4.0015 },
  deuteron: { name: 'Deuteron', e: 1, u: 2.01355 },
  ion: { name: 'Na⁺ ion', e: 1, u: 22.9892 },
}
export const species = (key: string, x: number, y: number, vx: number, vy: number): Particle =>
  newParticle(x, y, vx, vy, SPECIES[key].e * E_C, SPECIES[key].u * U_KG, SPECIES[key].name)
/** charge in e and mass in u, for display */
export const friendly = (p: { q: number; m: number }) => ({ e: p.q / E_C, u: p.m / U_KG })

export type Spread = 'position' | 'speed' | 'angle'
/** n particles of one kind side by side (position, in scene units), with a range of speeds (m/s) or of directions (degrees) */
export function beam(make: (x: number, y: number, vx: number, vy: number) => Particle, n: number, at: { x: number; y: number }, v: { vx: number; vy: number }, spread: Spread, amount: number): Particle[] {
  const speed = Math.hypot(v.vx, v.vy), ang = Math.atan2(v.vy, v.vx)
  const lim = (u: number) => Math.max(-VMAX, Math.min(VMAX, u))
  return Array.from({ length: n }, (_, i) => {
    const f = n > 1 ? i / (n - 1) - 0.5 : 0
    const s = spread === 'speed' ? speed + amount * f : speed
    const a = spread === 'angle' ? ang + (amount * f * Math.PI) / 180 : ang
    const o = spread === 'position' ? amount * f : 0
    return make(Math.max(0, Math.min(WIDTH, at.x - Math.sin(ang) * o)), Math.max(0, Math.min(HEIGHT, at.y + Math.cos(ang) * o)), lim(s * Math.cos(a)), lim(s * Math.sin(a)))
  })
}

export type Arrangement = 'dipole' | 'quadrupole' | 'line' | 'polygon' | 'plates'
/** fixed charges (each s·q, in C) arranged about c; `size` is a length in scene units, `n` the number of charges (per plate for plates) */
export function arrange(kind: Arrangement, n: number, c: { x: number; y: number }, size: number, q: number): Charge[] {
  const at = (dx: number, dy: number, s: number) =>
    newCharge(Math.max(0, Math.min(WIDTH, Math.round((c.x + dx) * 100) / 100)), Math.max(0, Math.min(HEIGHT, Math.round((c.y + dy) * 100) / 100)), s * q)
  const h = size / 2
  if (kind === 'dipole') return [at(-h, 0, 1), at(h, 0, -1)]
  if (kind === 'quadrupole') return [at(-h, -h, 1), at(h, -h, -1), at(h, h, 1), at(-h, h, -1)]
  const idx = Array.from({ length: n }, (_, i) => i)
  if (kind === 'line') return idx.map(i => at(n > 1 ? -h + (size * i) / (n - 1) : 0, 0, 1))
  if (kind === 'polygon') return idx.map(i => at(h * Math.cos(Math.PI / 2 + (2 * Math.PI * i) / n), h * Math.sin(Math.PI / 2 + (2 * Math.PI * i) / n), 1))
  const x = (i: number) => (n > 1 ? -h + (size * i) / (n - 1) : 0)
  return [...idx.map(i => at(x(i), h / 2, 1)), ...idx.map(i => at(x(i), -h / 2, -1))]
}

const world = (o: Partial<World>): World => ({ v: 2, charges: [], regions: [], particles: [], span: 8, ...o })
const nC = 1e-9
/** speed of a particle with charge-to-mass ratio qm (C/kg) circling a charge Q (C, opposite sign) at radius r (m) */
export const orbitSpeed = (Q: number, r: number, qm: number) => Math.sqrt((K * Math.abs(Q) * Math.abs(qm)) / r)
/** speed for two opposite charges ±q (C) of mass m (kg), d metres apart, to circle their common centre */
export const pairSpeed = (q: number, m: number, d: number) => Math.sqrt((K * q * q) / (2 * m * d))
const NEON = (u: number, y: number) => newParticle(1, y, 2e5, 0, E_C, u * U_KG, `Ne⁺ (${Math.round(u)} u)`)
export const NE20 = 19.9924, NE22 = 21.9914 // u
export const ALPHA_E = 5e6 * E_C // J: a 5 MeV alpha particle
export const ALPHA_V = Math.sqrt((2 * ALPHA_E) / (SPECIES.alpha.u * U_KG)) // m/s
export const GOLD = 79 * E_C, NUCLEAR = 1e-13 // C; metres per scene unit for nuclei
export const CRT_E = 100 // V/m

export const EXAMPLES: Record<string, () => World> = {
  'Dipole field': () => world({ charges: [newCharge(3, 2.5, 5 * nC), newCharge(5, 2.5, -5 * nC)] }),
  'Dipole with a probe charge': () => world({ charges: [newCharge(3, 2.5, 5 * nC), newCharge(5, 2.5, -5 * nC)], particles: [newParticle(4, 4, 0, 0, 1 * nC, 2e-7, 'Probe: 1 nC, 0.2 mg')] }),
  'Circle in a magnetic field': () => world({ span: 1e-5, regions: [newRegion('B', 0, 0, 8, 5, 0.01)], particles: [newParticle(4, 3.5, 1e6, 0)] }),
  'Electron and positron in B': () => world({ span: 4e-6, regions: [newRegion('B', 0, 0, 8, 5, 20e-6)], particles: [species('positron', 4, 2.5, 3e6, 0), species('electron', 4, 2.5, 3e6, 0)] }),
  'Deflection between plates': () => world({ span: 8e-6, regions: [newRegion('E', 2, 1, 4, 3, 1000)], particles: [newParticle(0.5, 3.5, 1e6, 0)] }),
  'Electron in a CRT': () => world({ span: 1e-6, regions: [newRegion('E', 2, 0.5, 3, 4, CRT_E, 90)], particles: [species('electron', 0.5, 2.5, 1e7, 0)] }),
  'Velocity selector': () => world({
    span: 8e-6,
    regions: [newRegion('E', 1.5, 1, 5, 3, 1e4, 90), newRegion('B', 1.5, 1, 5, 3, 0.01)],
    particles: [newParticle(0.5, 2.5, 1e6, 0), newParticle(0.5, 2, 1.5e6, 0)],
  }),
  'Beam with a spread of speeds': () => world({
    span: 8e-6,
    regions: [newRegion('E', 1.5, 1, 5, 3, 1e4, 90), newRegion('B', 1.5, 1, 5, 3, 0.01)],
    particles: beam((x, y, vx, vy) => species('proton', x, y, vx, vy), 5, { x: 0.5, y: 2.5 }, { vx: 1e6, vy: 0 }, 'speed', 5e5),
  }),
  'Mass spectrometer': () => world({
    span: 8e-6,
    regions: [newRegion('B', 2, 0, 6, 5, 0.01)],
    particles: [species('proton', 1, 4.5, 1e6, 0), species('deuteron', 1, 4.5, 1e6, 0)],
  }),
  'Mass spectrometer: neon-20 and neon-22': () => world({ span: 3e-5, regions: [newRegion('B', 2, 0, 6, 5, 0.04)], particles: [NEON(NE20, 4.5), NEON(NE22, 4.5)] }),
  'Orbit round a charge': () => world({
    span: 1e-4,
    charges: [newCharge(4, 2.5, -20 * nC)],
    particles: [newParticle(4, 1, orbitSpeed(20 * nC, 1.5, E_C / MP), 0)],
  }),
  'Alpha scattering (Rutherford)': () => world({
    span: 6e-20, len: NUCLEAR,
    charges: [newCharge(5, 2.5, GOLD)],
    particles: [0, 0.15, 0.4, -0.4, 1].map(b => species('alpha', 0.3, 2.5 + b, ALPHA_V, 0)),
  }),
  'Orbiting pair (particles interact)': () => world({
    interact: true, span: 24,
    particles: [
      newParticle(3.5, 2.5, 0, -pairSpeed(2 * nC, 1e-6, 1), 2 * nC, 1e-6, 'Positive grain'),
      newParticle(4.5, 2.5, 0, pairSpeed(2 * nC, 1e-6, 1), -2 * nC, 1e-6, 'Negative grain'),
    ],
  }),
  'Parallel plates of charges': () => world({ span: 8e-6, charges: arrange('plates', 8, { x: 4, y: 2.5 }, 4, 3 * nC), particles: [species('proton', 2.5, 2.5, 1e6, 0)] }),
}
