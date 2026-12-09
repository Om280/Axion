import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ALPHA_V, arrange, autoSpan, beam, CRT_E, DURATION, E_C, EPS, EXAMPLES, fieldAt, friendly, GOLD, K, MAX, MP, NE20, NE22, newParticle, NUCLEAR, parseWorld, run, runAll, SPECIES, species, U_KG, type State, type World } from './fields.ts'

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`)
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)
const at = (s: State[], playback: number) => s[Math.round(playback * 60)]

test('cyclotron: proton, r = m v / (q B) and T = 2π m / (q B), speed unchanged', () => {
  const w = EXAMPLES['Circle in a magnetic field']() // proton, 1e6 m/s, 10 mT, 10 µs in 8 s of playback
  const s = run(w, w.particles[0])
  const r = (MP * 1e6) / (E_C * 0.01) // 1.044 m
  near(r, 1.044, 1e-3)
  // B out of the page turns a positive charge moving right downwards: centre one radius below
  for (const q of s) near(Math.hypot(q.x - 4, q.y - (3.5 - r)), r, 0.003)
  for (const q of s) near(Math.hypot(q.vx, q.vy), 1e6, 1)
  const omega = (E_C * 0.01) / MP // rad/s, so T = 6.56 µs
  near((2 * Math.PI) / omega, 6.56e-6, 5e-9)
  const k = 100, theta = (omega * k * w.span) / DURATION / 60
  near(s[k].x, 4 + r * Math.sin(theta), 0.005)
  near(s[k].y, 3.5 - r + r * Math.cos(theta), 0.005)
})

test('between plates: parabola y = ½ (qE/m) t², a = 9.58e10 m/s² for 1 kV/m', () => {
  const w = EXAMPLES['Deflection between plates']() // proton at 1e6 m/s, plates x = 2..6, 1 scene unit per µs
  const s = run(w, w.particles[0])
  const a = (E_C * 1000) / MP
  near(a, 9.579e10, 2e7)
  const t = 1.5e-6 // 3 s into the playback: it entered 1.5 µs ago
  near(at(s, 3).y, 3.5 - 0.5 * a * t * t, 0.003)
  near(at(s, 3).vy, -a * t, 1e3)
  near(at(s, 3).vx, 1e6, 1e-3)
})

test('velocity selector: only v = E/B = 1e4 / 0.01 = 1e6 m/s goes straight', () => {
  const w = EXAMPLES['Velocity selector']()
  const straight = run(w, w.particles[0])
  for (const q of straight) near(q.y, 2.5, 1e-6)
  assert.ok(run(w, w.particles[1]).some(q => Math.abs(q.y - 2) > 0.2))
})

test('mass spectrometer: proton and deuteron, drop 2 m v / (q B) in proportion to mass', () => {
  const w = EXAMPLES['Mass spectrometer']()
  const [light, heavy] = w.particles.map(p => run(w, p))
  const drop = (s: typeof light) => 4.5 - Math.min(...s.filter(q => q.x >= 2).map(q => q.y))
  const d = (u: number) => (2 * u * U_KG * 1e6) / (E_C * 0.01)
  near(d(SPECIES.proton.u), 2.088, 1e-3)
  near(drop(light), d(SPECIES.proton.u), 0.02)
  near(drop(heavy), d(SPECIES.deuteron.u), 0.02)
  near(drop(heavy) / drop(light), SPECIES.deuteron.u / SPECIES.proton.u, 0.01)
})

test('mass spectrometer, neon-20 and neon-22: r = m v / (q B) = 1.04 and 1.14 m, twice r across the exit slit', () => {
  const w = EXAMPLES['Mass spectrometer: neon-20 and neon-22']() // 2e5 m/s, 40 mT
  const drops = w.particles.map(p => 4.5 - Math.min(...run(w, p).filter(q => q.x >= 2).map(q => q.y)))
  const r = (u: number) => (u * U_KG * 2e5) / (E_C * 0.04)
  near(r(NE20), 1.0357, 1e-3)
  near(r(NE22), 1.1393, 1e-3)
  near(drops[0], 2 * r(NE20), 0.03)
  near(drops[1], 2 * r(NE22), 0.03)
  near(drops[1] / drops[0], NE22 / NE20, 0.02)
})

test('electron and positron in B: opposite circles of radius m v / (q B)', () => {
  const w = EXAMPLES['Electron and positron in B']() // 3e6 m/s, 20 µT: r = 0.853 m
  const r = (SPECIES.electron.u * U_KG * 3e6) / (E_C * 20e-6)
  near(r, 0.853, 1e-3)
  const [pos, neg] = runAll(w)
  for (const q of pos) near(dist(q, { x: 4, y: 2.5 - r }), r, 0.003)
  for (const q of neg) near(dist(q, { x: 4, y: 2.5 + r }), r, 0.003)
})

test('electron in a CRT: y = ½ (eE/m) t² inside the plates, E = 100 V/m, v = 1e7 m/s', () => {
  const w = EXAMPLES['Electron in a CRT']()
  const s = run(w, w.particles[0])
  const a = (E_C * CRT_E) / (SPECIES.electron.u * U_KG) // 1.76e13 m/s²
  near(a, 1.7588e13, 1e10)
  const q = at(s, 2) // 0.25 µs: x = 0.5 + 1e7 · 0.25e-6 = 3, it entered at x = 2 after 0.15 µs
  near(q.x, 3, 1e-6)
  near(q.y, 2.5 - 0.5 * a * (1e-7) ** 2, 0.002) // E up, electron goes down 8.8 cm
  near(q.vy, -a * 1e-7, 2e4)
})

test('near a point charge, kinetic plus potential energy stays put', () => {
  const energy = (w: World, p: { q: number; m: number }, q: State) => 0.5 * p.m * (q.vx ** 2 + q.vy ** 2) + p.q * fieldAt(w, q.x, q.y).V
  for (const name of ['Orbit round a charge', 'Alpha scattering (Rutherford)']) {
    const w = EXAMPLES[name]()
    for (const p of w.particles) {
      const s = run(w, p)
      const ke = 0.5 * p.m * (s[0].vx ** 2 + s[0].vy ** 2)
      for (const q of s) near(energy(w, p, q), energy(w, p, s[0]), 2e-3 * ke)
    }
  }
  const orbit = EXAMPLES['Orbit round a charge']()
  const v = Math.sqrt((K * 20e-9 * (E_C / MP)) / 1.5)
  near(v, 1.0716e5, 10) // proton round 20 nC at 1.5 m
  near(orbit.particles[0].vx, v, 1e-6)
  const s = run(orbit, orbit.particles[0])
  assert.equal(s.length, DURATION * 60 + 1)
  for (const q of s) near(Math.hypot(q.x - 4, q.y - 2.5), 1.5, 0.01)
})

test('dipole: zero potential on the bisector, field along the axis', () => {
  const f = fieldAt(EXAMPLES['Dipole field'](), 4, 2.5)
  near(f.V, 0)
  near(f.Ex, 2 * K * 5e-9, 0.1)
})

test('a scale of 100 fm per unit: the field of a gold nucleus at 1 unit is k·79e / (1e-13)²', () => {
  const f = fieldAt(EXAMPLES['Alpha scattering (Rutherford)'](), 6, 2.5)
  near(f.Ex / 1.1379e19, 1, 1e-3)
  near(f.V / ((K * GOLD) / NUCLEAR), 1, 1e-9)
})

test('examples save and load; bad files are refused', () => {
  for (const make of Object.values(EXAMPLES)) {
    const w = make()
    assert.deepEqual(parseWorld(JSON.stringify(w)), w)
  }
  assert.throws(() => parseWorld('{"v":1}'))
  assert.throws(() => parseWorld(JSON.stringify({ v: 2, span: 1, charges: [{ id: 'a', x: 1, y: 1, q: 1e9 }], regions: [], particles: [] })))
  assert.throws(() => parseWorld(JSON.stringify({ v: 2, charges: [], regions: [], particles: [] })), 'no time span')
})

test('species: charge in e and mass in u, in coulombs and kilograms', () => {
  const f = (k: string) => friendly(species(k, 0, 0, 0, 0))
  near(f('electron').u, 0.00054858, 1e-9)
  near(f('alpha').e, 2, 1e-9)
  near(f('alpha').u, 4.0015, 1e-9)
  near(f('proton').e, 1, 1e-9)
  near(f('electron').e, -1, 1e-9)
  near(species('electron', 0, 0, 0, 0).q, -1.602e-19, 1e-22)
  near(species('electron', 0, 0, 0, 0).m, 9.109e-31, 1e-33)
  near(MP, 1.6726e-27, 1e-31)
  near(species('positron', 0, 0, 0, 0).q / species('positron', 0, 0, 0, 0).m / 1.7588e11, 1, 1e-4)
  assert.equal(Object.keys(SPECIES).length, 6)
})

test('Rutherford with 5 MeV alpha particles on gold: closest approach 45 fm and tan(θ/2) = r0 / 2b', () => {
  const w = EXAMPLES['Alpha scattering (Rutherford)']()
  near(ALPHA_V, 1.5528e7, 2e3) // sqrt(2 · 5 MeV / m_alpha)
  const m = SPECIES.alpha.u * U_KG, L = NUCLEAR
  const KQq = K * GOLD * 2 * E_C // J·m
  near((KQq / (0.5 * m * ALPHA_V ** 2)) / 1e-15, 45.5, 0.1) // head-on distance at which all the energy is potential, fm
  const start = (b: number) => Math.hypot(5 - 0.3, b) * L // it starts 470 fm out, so it already has some potential energy
  const rmin = 1 / (1 / start(0) + (m * ALPHA_V ** 2) / (2 * KQq))
  const head = run(w, w.particles[0])
  near(Math.min(...head.map(q => dist(q, { x: 5, y: 2.5 }))), rmin / L, 0.01)
  const b = 0.4 * L
  const vInf2 = ALPHA_V ** 2 + (2 * KQq) / (m * start(0.4))
  const end = run(w, w.particles[2]).at(-1)!
  near(Math.atan2(end.vy, end.vx), 2 * Math.atan(KQq / (m * vInf2 * b)), 0.05) // 0.034 rad of the difference is the start 470 fm out, where the path is not yet on its asymptote
  near((0.5 * m * (end.vx ** 2 + end.vy ** 2) + KQq / (dist(end, { x: 5, y: 2.5 }) * L)) / (0.5 * m * ALPHA_V ** 2 + KQq / start(0.4)), 1, 1e-6)
})

test('dipole with a probe: a = (q/m) E on the bisector', () => {
  const w = EXAMPLES['Dipole with a probe charge']() // 1 nC, 0.2 mg
  const E = (2 * K * 5e-9 * 1) / 3.25 / Math.sqrt(3.25)
  near(E, 15.34, 0.01)
  near(fieldAt(w, 4, 4).Ex, E, 1e-6)
  near(run(w, w.particles[0])[6].vx / ((1e-9 / 2e-7) * E * 0.1), 1, 2e-3)
})

test('velocity selector beam: only v = E/B goes straight', () => {
  const w = EXAMPLES['Beam with a spread of speeds']()
  const tracks = runAll(w)
  assert.equal(w.particles.length, 5)
  near(w.particles[0].vx, 0.75e6, 1e-3)
  near(w.particles[2].vx, 1e6, 1e-6)
  for (const q of tracks[2]) near(q.y, 2.5, 1e-6)
  for (const i of [0, 1, 3, 4]) assert.ok(tracks[i].some(q => Math.abs(q.y - 2.5) > 0.1), `speed ${w.particles[i].vx}`)
})

test('two charged grains: a bound pair keeps its separation and the total energy', () => {
  const w = EXAMPLES['Orbiting pair (particles interact)']() // ±2 nC, 1 mg, 1 m apart, v = sqrt(k q² / 2 m d) = 0.134 m/s
  near(w.particles[1].vy, Math.sqrt((K * (2e-9) ** 2) / (2e-6)), 1e-6)
  near(w.particles[1].vy, 0.134, 1e-3)
  const energy = (a: State, b: State) =>
    0.5e-6 * (a.vx ** 2 + a.vy ** 2 + b.vx ** 2 + b.vy ** 2) + (K * w.particles[0].q * w.particles[1].q) / Math.sqrt(dist(a, b) ** 2 + EPS ** 2)
  const [a, b] = runAll(w)
  assert.equal(a.length, DURATION * 60 + 1)
  for (let i = 0; i < a.length; i++) {
    near(dist(a[i], b[i]), 1, 0.02)
    near(energy(a[i], b[i]) / energy(a[0], b[0]), 1, 1e-3)
  }
  // without the force they would just fly straight apart
  const free = runAll({ ...w, interact: false })
  assert.ok(dist(free[0].at(-1)!, free[1].at(-1)!) > 3)
})

test('two like charges approaching: energy is conserved and they stay apart', () => {
  const mk = (x: number, vx: number) => newParticle(x, 2.5, vx, 0, 1e-9, 1e-6)
  const w: World = { v: 2, span: 40, charges: [], regions: [], particles: [mk(2, 0.05), mk(6, -0.05)], interact: true }
  const [a, b] = runAll(w)
  const e = (i: number) => 0.5e-6 * (a[i].vx ** 2 + b[i].vx ** 2) + (K * 1e-18) / Math.sqrt(dist(a[i], b[i]) ** 2 + EPS ** 2)
  for (let i = 0; i < a.length; i++) near(e(i) / e(0), 1, 1e-3)
  const closest = Math.min(...a.map((q, i) => dist(q, b[i])))
  near(closest, (K * 1e-18) / e(0), 0.02) // all kinetic energy turned to potential energy
  assert.ok(a.at(-1)!.vx < 0 && b.at(-1)!.vx > 0, 'they bounce back')
})

test('a swarm of 24 interacting particles stays finite and fast enough', () => {
  const ps = beam((x, y, vx, vy) => newParticle(x, y, vx, vy, 1e-9, 1e-6), 20, { x: 4, y: 2.5 }, { vx: 0, vy: 0 }, 'position', 0.5)
  const t = performance.now()
  const tracks = runAll({ v: 2, span: 8, charges: [], regions: [], particles: ps, interact: true })
  assert.ok(performance.now() - t < 5000)
  for (const s of tracks.flat()) assert.ok(Number.isFinite(s.x + s.vx))
})

test('beams: n particles with the chosen spread', () => {
  const mk = (x: number, y: number, vx: number, vy: number) => newParticle(x, y, vx, vy)
  const pos = beam(mk, 5, { x: 1, y: 2.5 }, { vx: 2, vy: 0 }, 'position', 2)
  assert.deepEqual(pos.map(p => p.y), [1.5, 2, 2.5, 3, 3.5])
  const sp = beam(mk, 3, { x: 1, y: 2.5 }, { vx: 4e5, vy: 0 }, 'speed', 2e5)
  assert.deepEqual(sp.map(p => p.vx), [3e5, 4e5, 5e5])
  const an = beam(mk, 3, { x: 1, y: 2.5 }, { vx: 2, vy: 0 }, 'angle', 20)
  near(Math.atan2(an[2].vy, an[2].vx), (10 * Math.PI) / 180, 1e-9)
  near(Math.hypot(an[0].vx, an[0].vy), 2, 1e-9)
})

test('charge arrangements', () => {
  const c = { x: 4, y: 2.5 }
  const net = (l: { q: number }[]) => l.reduce((s, o) => s + o.q, 0)
  near(net(arrange('dipole', 2, c, 2, 5e-9)), 0, 1e-18)
  near(net(arrange('quadrupole', 4, c, 2, 5e-9)), 0, 1e-18)
  assert.equal(arrange('line', 6, c, 3, 5e-9).length, 6)
  const gon = arrange('polygon', 5, c, 2, 5e-9)
  for (const g of gon) near(dist(g, c), 1, 0.01)
  const plates = arrange('plates', 8, c, 4, 3e-9)
  assert.equal(plates.length, 16)
  near(net(plates), 0, 1e-18)
  const mid = fieldAt({ v: 2, span: 1, charges: plates, regions: [], particles: [] }, 4, 2.5)
  assert.ok(mid.Ey < 0 && Math.abs(mid.Ex) < 1e-6, 'field runs from + (top) to − (bottom)')
  near(mid.Ey, -172.5, 0.2)
})

test('auto time span: a 1e6 m/s proton crosses 12 scene units in 12 µs, rounded to 1e-5', () => {
  assert.equal(autoSpan(EXAMPLES['Circle in a magnetic field']()), 1e-5)
  assert.equal(autoSpan(EXAMPLES['Electron in a CRT']()), 1e-6)
  const rest = autoSpan({ ...EXAMPLES['Dipole with a probe charge'](), span: 8 }) // from rest, a = 0.077 m/s²: v ~ sqrt(2 a 3 m)
  assert.ok(rest > 1 && rest < 100)
})

test('old saved files (µC, mg, seconds) load as the same motion in real units; the new fields are kept; limits hold', () => {
  // old circle: q/m = 1 C/kg, 2 m/s, B = 2 T: r = m v / q B = 1 m
  const old = JSON.stringify({ v: 1, charges: [], regions: [{ id: 'b', kind: 'B', x: 0, y: 0, w: 8, h: 5, value: 2, angle: -90 }], particles: [{ id: 'p', x: 4, y: 3.5, vx: 2, vy: 0, q: 1, m: 1 }] })
  const w = parseWorld(old)
  assert.equal(w.v, 2)
  near(w.particles[0].q, E_C, 1e-25)
  near(w.particles[0].m / MP, 1, 1e-12)
  near(w.span, 8e-5, 1e-12)
  const s = run(w, w.particles[0])
  for (const q of s) near(Math.hypot(q.x - 4, q.y - 2.5), 1, 0.003)
  // old orbit: 1 µC, 1 mg round -20 nC at 1.5 m, v = sqrt(k Q / r) = 10.95 m/s, becomes 1.095e6 m/s round -2.09 µC
  const v = Math.sqrt((8.99e9 * 20e-9) / 1.5)
  const orbit = parseWorld(JSON.stringify({ v: 1, charges: [{ id: 'c', x: 4, y: 2.5, q: -20 }], regions: [], particles: [{ id: 'p', x: 4, y: 1, vx: v, vy: 0, q: 1, m: 1 }] }))
  near(orbit.charges[0].q / -2.088e-6, 1, 1e-3)
  for (const q of run(orbit, orbit.particles[0])) near(Math.hypot(q.x - 4, q.y - 2.5), 1.5, 0.01)
  assert.equal(w.interact, undefined)
  assert.equal('name' in w.particles[0], false)
  const e = EXAMPLES['Orbiting pair (particles interact)']()
  assert.equal(parseWorld(JSON.stringify(e)).interact, true)
  assert.equal(parseWorld(JSON.stringify(EXAMPLES['Electron in a CRT']())).particles[0].name, 'Electron')
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, x: 1, y: 1, q: 1e-9 }))
  const file = (o: object) => JSON.stringify({ v: 2, span: 1, charges: [], regions: [], particles: [], ...o })
  assert.equal(parseWorld(file({ charges: many(MAX.charges) })).charges.length, MAX.charges)
  assert.throws(() => parseWorld(file({ charges: many(MAX.charges + 1) })))
  assert.throws(() => parseWorld(file({ particles: [{ id: 'p', x: 1, y: 1, vx: 0, vy: 0, q: 1, m: 0 }] })))
  assert.throws(() => parseWorld('nonsense'))
})

test('a v1 file with interacting grains keeps its pair strength relative to the applied fields', () => {
  const grain = (id: string, x: number) => ({ id, x, y: 2.5, vx: 0, vy: 0, q: 1, m: 1 })
  const pair = parseWorld(JSON.stringify({ v: 1, interact: true, charges: [], regions: [], particles: [grain('a', -2), grain('b', 10)] }))
  const field = parseWorld(JSON.stringify({ v: 1, charges: [], regions: [{ id: 'e', kind: 'E', x: -2, y: 0, w: 10, h: 5, value: 100, angle: 0 }], particles: [grain('a', -2)] }))
  const first = (w: World) => Math.abs(runAll(w)[0][1].x - runAll(w)[0][0].x) // displacement after one frame ~ a t²/2
  // old model in µC, mg, V/m, m: a = K q² / (m r²) (r = 12) against a = q E / m
  const old = ((K * 1e-12) / 1e-6 / 144) / 100
  near(first(pair) / first(field) / old, 1, 0.01)
})
