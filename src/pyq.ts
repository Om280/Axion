// Question types that keep coming back in JEE Main and Advanced papers, set up as one-click starting points.
// Chosen from the heaviest domains first (Mechanics, then Electrodynamics, then Modern physics); these are recurring
// patterns written from the syllabus, not copies of particular past questions.
// `set` lists only what the question fixes: everything else goes back to the experiment's defaults.
// Pick-lists are given as their position in the list.

export type Question = { ask: string; set: Record<string, number>; note: string }

export const QUESTIONS: Record<string, Question[]> = {
  'kinematics/projectile': [
    { ask: 'Two angles, same range', set: { u: 20, angle: 30, h: 0 }, note: 'On level ground 30° and 60° (any θ and 90° − θ) give the same range, R = u² sin 2θ / g. Try 60°.' },
    { ask: 'Angle for maximum range', set: { u: 20, angle: 45, h: 0 }, note: 'R is largest at 45°, and then the greatest height is R/4.' },
    { ask: 'Thrown from a height', set: { u: 20, angle: 30, h: 20 }, note: 'From a height the best angle is below 45°. Compare 30° with 45° and 20°.' },
  ],
  'kinematics/line': [
    { ask: 'Does it turn back?', set: { u: 12, a: -4, T: 10 }, note: 'It turns at t = u/|a| = 3 s, so the distance travelled is larger than the displacement.' },
    { ask: 'Stopping distance', set: { u: 20, a: -5, T: 6 }, note: 'It stops after u/|a| = 4 s, having covered u²/2|a| = 40 m.' },
  ],
  'kinematics/river': [
    { ask: 'Shortest time', set: { boat: 5, river: 3, heading: 90 }, note: 'Head straight across: the time is width ÷ boat speed, and the river only carries it downstream.' },
    { ask: 'Shortest path', set: { boat: 5, river: 3, heading: 127 }, note: 'Aim upstream so the upstream part of the boat’s velocity cancels the river: cos θ = −v_r/v_b. The drift is zero.' },
  ],
  'kinematics/banked': [
    { ask: 'Speed with no friction', set: { v: 14.5, r: 80, theta: 15, mu: 0 }, note: 'Only the normal force’s horizontal part turns the car: v = √(r g tan θ).' },
    { ask: 'Greatest safe speed', set: { v: 22, r: 80, theta: 15, mu: 0.3 }, note: 'Friction acts down the slope at its limit: v = √(r g (tan θ + μ)/(1 − μ tan θ)).' },
  ],
  'energy/circle': [
    { ask: 'Just completes the loop', set: { u: 7, R: 1, m: 1 }, note: 'At the top the weight alone gives the centripetal force, so v_top = √(gR) and v_bottom = √(5gR).' },
    { ask: 'Rises but never leaves', set: { u: 4.4, R: 1, m: 1 }, note: 'Up to v = √(2gR) it rises no higher than the centre, so the string never goes slack.' },
  ],
  'energy/collisions': [
    { ask: 'Perfectly inelastic', set: { m1: 2, u1: 4, m2: 2, u2: 0, e: 0 }, note: 'They move together at v = (m₁u₁ + m₂u₂)/(m₁ + m₂); momentum is kept, kinetic energy is not.' },
    { ask: 'Equal masses, elastic', set: { m1: 2, u1: 4, m2: 2, u2: 0, e: 1 }, note: 'Equal masses in a head-on elastic collision exchange velocities.' },
  ],
  'rotation/rolling': [
    { ask: 'Which body wins the race?', set: { body: 2, theta: 30, mu: 0.4 }, note: 'a = g sin θ / (1 + I/mR²). A solid sphere (5/7) beats a disc (2/3), a hollow sphere (3/5) and a ring (1/2).' },
    { ask: 'Does it roll without slipping?', set: { body: 1, theta: 45, mu: 0.3 }, note: 'A disc needs μ ≥ tan θ / 3 = 0.33, so with μ = 0.3 it slips. Raise μ to see rolling.' },
  ],
  'rotation/torque': [
    { ask: 'Tangential force on a disc', set: { body: 0, M: 2, F: 10, rf: 1, phi: 90, T: 3, tf: 0 }, note: 'τ = R F = 5 N m and I = ½MR² = 0.25 kg m², so α = 20 rad/s². After the force is removed ω stays constant.' },
    { ask: 'Force at an angle to the rod', set: { body: 3, M: 3, F: 12, rf: 1, phi: 30, T: 2, tf: 0 }, note: 'Only the part of F across the rod turns it: τ = L F sin 30° = 6 N m, I = ML²/3 = 1 kg m², so α = 6 rad/s².' },
  ],
  'rotation/offset': [
    { ask: 'Blow to a rod off-centre', set: { body: 0, M: 2, size: 1, F: 20, df: 0.5, T: 0.2 }, note: 'a = F/M whatever d is, α = F d/I. The point at L²/12d = 0.33 m on the other side of the centre has zero velocity.' },
    { ask: 'Blow at the end of the rod', set: { body: 0, M: 2, size: 1, F: 20, df: 1, T: 0.2 }, note: 'With d = L/2 the zero-velocity point is at L/6 from the centre, and the rotational energy is three times the translational.' },
  ],
  'rotation/rodfall': [
    { ask: 'Rod released from the horizontal', set: { M: 1, L: 1, theta0: 90 }, note: 'α = 3g/2L at release, ω = √(3g/L) at the bottom. The hinge pushes up with Mg/4 at the start and 5Mg/2 at the bottom.' },
  ],
  'rotation/pulley': [
    { ask: 'Massive pulley', set: { m: 1, M: 2, R: 0.3, tf: 0, h: 2 }, note: 'a = mg/(m + M/2) is less than g and T = Mmg/(2m + M) is less than mg, because the pulley has to be spun up.' },
    { ask: 'A very heavy pulley', set: { m: 1, M: 10, R: 0.3, tf: 0, h: 1 }, note: 'a = g/6 here: the heavier the pulley, the closer the mass is to hanging at rest, with T approaching mg.' },
  ],
  'rotation/angular': [
    { ask: 'Pulling the mass in', set: { I0: 2, m: 3, r1: 0.9, r2: 0.2, w: 2 }, note: 'L = Iω stays the same, so ω rises as the radius falls. Kinetic energy rises too: the pull does the work.' },
  ],
  'gravitation/sphere': [
    { ask: 'Inside a solid planet', set: { shell: 0, x: 0.5 }, note: 'Inside a uniform solid sphere g grows in proportion to the distance from the centre.' },
    { ask: 'Inside a thin shell', set: { shell: 1, x: 0.5 }, note: 'Inside a shell the field is zero everywhere.' },
  ],
  'fluids/efflux': [
    { ask: 'Hole at mid-height', set: { H: 4, h: 2 }, note: 'The range 2√(h(H − h)) is greatest when the hole is at depth H/2.' },
    { ask: 'Two holes, same range', set: { H: 4, h: 1 }, note: 'Depths h and H − h give the same range. Try h = 3.' },
  ],
  'fluids/buoyancy': [
    { ask: 'How much is under water?', set: { rhos: 600, rhol: 1000 }, note: 'A floating block sinks to the fraction ρ_s/ρ_l of its height.' },
  ],
  'thermodynamics/processes': [
    { ask: 'Isothermal expansion', set: { process: 0, gas: 0, V1: 10, V2: 25 }, note: 'ΔU = 0, so Q = W = nRT ln(V₂/V₁).' },
    { ask: 'Adiabatic expansion', set: { process: 1, gas: 0, V1: 10, V2: 25 }, note: 'Q = 0, so W = −ΔU and the gas cools; T V^(γ−1) is constant.' },
  ],
  'thermodynamics/carnot': [
    { ask: 'Efficiency of an engine', set: { Th: 600, Tc: 300 }, note: 'η = 1 − T_c/T_h = 50%, whatever the gas or the volume ratio.' },
  ],
  'waves/shm': [
    { ask: 'Period of a spring', set: { kind: 0, m: 1, k: 20 }, note: 'T = 2π√(m/k): change the mass or the spring, not the amplitude.' },
    { ask: 'Period of a pendulum', set: { kind: 1, L: 1, A: 0.05 }, note: 'For small swings T = 2π√(L/g), independent of mass and amplitude.' },
  ],
  'waves/standing': [
    { ask: 'Harmonics on a string', set: { kind: 0, n: 3 }, note: 'The n-th harmonic has n loops: f = n v / 2L, with v = √(T/μ).' },
  ],
  'electrostatics/charges': [
    { ask: 'Field zero between like charges', set: { q1: 2, q2: 2, q3: 0, x1: 300, y1: 250, x2: 500, y2: 250, xp: 400, yp: 250 }, note: 'At the midpoint of two equal like charges the fields cancel, but the potential does not.' },
    { ask: 'Potential zero, field not', set: { q1: 2, q2: -2, q3: 0, x1: 300, y1: 250, x2: 500, y2: 250, xp: 400, yp: 250 }, note: 'At the midpoint of a dipole V = 0, yet E is not zero. Zero potential does not mean zero field.' },
  ],
  'electrostatics/gauss': [
    { ask: 'Solid sphere of charge', set: { shape: 3 }, note: 'Inside, E grows in proportion to r; outside it falls as 1/r². Move r across the surface.' },
    { ask: 'Charged shell', set: { shape: 2 }, note: 'Inside a shell E = 0; outside it acts like a point charge.' },
  ],
  'electrostatics/capacitor': [
    { ask: 'Battery stays connected', set: { battery: 0, K: 4, fill: 100 }, note: 'V is fixed. Filling with a dielectric multiplies C, Q and the energy by K.' },
    { ask: 'Battery removed first', set: { battery: 1, K: 4, fill: 100 }, note: 'Q is fixed. Filling with a dielectric divides V and the energy by K.' },
  ],
  'electrostatics/dipole': [
    { ask: 'Greatest torque', set: { theta: 90 }, note: 'τ = pE sin θ is largest at 90°.' },
    { ask: 'Unstable equilibrium', set: { theta: 175 }, note: 'The dipole is stable along the field (0°) and unstable against it (180°): a nudge from 175° makes it swing round.' },
  ],
  'current/galvanometer': [
    { ask: 'Make an ammeter', set: { as: 0 }, note: 'Add a small resistance in parallel: S = I_g G / (I − I_g).' },
    { ask: 'Make a voltmeter', set: { as: 1 }, note: 'Add a large resistance in series: R = V/I_g − G.' },
  ],
  'magnetism/crossed': [
    { ask: 'Proton in a magnetic field', set: { kind: 0, E: 0 }, note: 'It moves in a circle, r = mv/qB, and the period 2πm/qB does not depend on its speed.' },
    { ask: 'Electron instead', set: { kind: 2, E: 0 }, note: 'The electron circles the other way and, being much lighter, in a far smaller circle.' },
  ],
  'magnetism/wires': [
    { ask: 'Parallel currents', set: { I1: 10, I2: 10 }, note: 'Currents in the same direction attract: F/L = μ₀I₁I₂/2πd.' },
    { ask: 'Opposite currents', set: { I1: 10, I2: -10 }, note: 'Currents in opposite directions repel with the same magnitude.' },
  ],
  'ac/lcr': [
    { ask: 'Resonance', set: { f: 35 }, note: 'At f₀ = 1/(2π√LC) ≈ 36 Hz, X_L = X_C, the impedance falls to R and the current is greatest.' },
  ],
  'optics/image': [
    { ask: 'Object at 2f', set: { kind: 0, f: 20, d: 40 }, note: 'The image is real, inverted, the same size and also at 2f (m = −1).' },
    { ask: 'Object inside f', set: { kind: 0, f: 20, d: 10 }, note: 'A convex lens gives a virtual, upright, magnified image: a magnifying glass.' },
    { ask: 'Convex mirror', set: { kind: 3, f: 20, d: 50 }, note: 'A convex mirror always gives a virtual, upright, smaller image.' },
  ],
  'optics/refraction': [
    { ask: 'Total internal reflection', set: { mode: 0, n1: 1.5, n2: 1, i: 42 }, note: 'Going to a rarer medium, sin C = n₂/n₁ ≈ 0.667 gives C ≈ 41.8°. At 42° nothing is refracted.' },
    { ask: 'Shift through a slab', set: { mode: 1, n2: 1.5, i: 45, t: 5 }, note: 'The ray comes out parallel to its old path, shifted sideways by t sin(i − r)/cos r.' },
  ],
  'optics/prism': [
    { ask: 'Minimum deviation', set: { A: 60, n: 1.5, i: 49 }, note: 'At minimum deviation the ray passes symmetrically (i = e): n = sin((A + δ_m)/2) / sin(A/2).' },
  ],
  'wave-optics/double-slit': [
    { ask: 'Slab over one slit', set: { t: 3 }, note: 'The whole pattern shifts toward the covered slit by (μ − 1)tD/d; the fringe width does not change.' },
  ],
  'wave-optics/polarisation': [
    { ask: 'Crossed polaroids', set: { three: 0, theta: 90 }, note: 'Two crossed polaroids pass nothing (Malus’s law: I = I₀ cos² θ).' },
    { ask: 'A third one between', set: { three: 1, theta: 90, mid: 45 }, note: 'A polaroid at 45° between the crossed pair lets I₀/8 through, from the unpolarised I₀.' },
  ],
  'modern/photoelectric': [
    { ask: 'Below the threshold', set: { metal: 1, lambda: 700 }, note: 'Red light is below the threshold frequency, so no electrons come out however bright it is.' },
    { ask: 'Stopping potential', set: { metal: 1, lambda: 300 }, note: 'eV₀ = hc/λ − φ. A brighter beam raises the current but not the stopping potential.' },
  ],
  'modern/bohr': [
    { ask: 'First line of the Lyman series', set: { Z: 1, n2: 2, n1: 1 }, note: 'Hydrogen 2 → 1 releases 10.2 eV (121.5 nm, ultraviolet).' },
    { ask: 'H-alpha (Balmer)', set: { Z: 1, n2: 3, n1: 2 }, note: 'Hydrogen 3 → 2 is 656 nm, the red visible line.' },
    { ask: 'He⁺ ion', set: { Z: 2, n2: 2, n1: 1 }, note: 'Energies scale as Z², so the same transition gives four times the energy (40.8 eV).' },
  ],
  'modern/decay': [
    { ask: 'After three half-lives', set: { N0: 400, half: 2 }, note: 'After 3 half-lives (6 s here) one eighth is left: 50 of 400.' },
  ],
  'modern/broglie': [
    { ask: 'Heavier particle, same voltage', set: { kind: 1, V: 100 }, note: 'λ = h/√(2mqV): at the same voltage a proton’s wavelength is far shorter than an electron’s.' },
  ],
  'modern/binding': [
    { ask: 'Fusion', set: { reaction: 0 }, note: 'Light nuclei joining move up the binding-energy curve, so energy is released.' },
    { ask: 'Fission', set: { reaction: 1 }, note: 'A heavy nucleus splitting also moves toward the peak near iron, so energy is released.' },
  ],
  'energy/work': [
    { ask: 'Force that grows with distance', set: { a: 10, b: 4, mu: 0, X: 5, v0: 0, m: 2 }, note: 'W = ∫F dx = ax + ½bx² = 100 J, the area under the line. The work–energy theorem then gives v = 10 m/s.' },
    { ask: 'Force that falls to zero', set: { a: 20, b: -4, mu: 0, X: 5, v0: 0, m: 2 }, note: 'F = 20 − 4x vanishes at 5 m; the area is a triangle, W = 50 J, so v = 7.07 m/s and the power ends at zero.' },
    { ask: 'Friction takes some of the work', set: { a: 20, b: 0, mu: 0.5, X: 4, v0: 0, m: 2 }, note: 'W − μmgx = ½mv²: 80 J − 39.2 J = 40.8 J, so v = 6.39 m/s.' },
  ],
  'rotation/com': [
    { ask: 'Equal masses', set: { m1: 3, m2: 3, m3: 3 }, note: 'With equal masses the centre of mass is the plain average of the positions: (4, 2.67) m.' },
    { ask: 'One heavy mass', set: { m1: 1, m2: 1, m3: 10 }, note: 'x_cm = Σmx/Σm is pulled close to the heavy mass at (4, 5): the centre of mass is at (4, 4.42) m.' },
  ],
  'rotation/inertia': [
    { ask: 'Disc about a point on its rim', set: { body: 2, M: 4, size: 1, d: 1 }, note: 'Parallel axis theorem: I = ½MR² + MR² = 3MR²/2 = 6 kg m², so α = τ/I is a third of that about the centre.' },
    { ask: 'Ring and disc compared', set: { body: 1, M: 4, size: 1, d: 0 }, note: 'The ring has all its mass at R: I = MR² = 4 kg m² against ½MR² = 2 for the disc, so k = R for the ring and R/√2 for the disc.' },
    { ask: 'Rod about one end', set: { body: 0, M: 3, size: 1, d: 0.5 }, note: 'I = ML²/12 + M(L/2)² = ML²/3 = 1 kg m²: four times the value about the middle (0.25).' },
  ],
  'rotation/balance': [
    { ask: 'Find the unknown mass', set: { pivot: 50, x1: 20, m1: 200, x2: 70, m2: 300, ms: 100 }, note: 'Σ torques = 0: 200 × 30 = m₂ × 20 gives 300 g. The weight of the scale acts at 50 cm, through the pivot, so it adds nothing.' },
    { ask: 'Pivot off the centre of the scale', set: { pivot: 40, x1: 20, m1: 200, x2: 70, m2: 100, ms: 100 }, note: 'Now the scale’s own weight acts 10 cm from the pivot: 200 × 20 = 100 × 30 + 100 × 10. Count it as a load at 50 cm.' },
  ],
  'rotation/topple': [
    { ask: 'Does it topple or slide?', set: { m: 5, b: 0.4, H: 1, h: 0.8, mu: 0.5, F: 15 }, note: 'Tipping needs F = mgb/2h = 12.25 N, sliding needs μmg = 24.5 N. Tipping comes first when μ > b/2h (0.5 > 0.25).' },
    { ask: 'Push low down', set: { m: 5, b: 0.4, H: 1, h: 0.2, mu: 0.5, F: 30 }, note: 'Pushing at 0.2 m, tipping would need 49 N, so the block slides at 24.5 N instead: lowering the push favours sliding.' },
  ],
  'gravitation/satellite': [
    { ask: 'Circular orbit', set: { k: 1, rho: 2 }, note: 'Launched at v_c = √(GM/r) level to the radius, e = 0 and the orbit is a circle: 5.6 km/s at 2 Earth radii.' },
    { ask: 'Elliptical orbit', set: { k: 1.2, rho: 2 }, note: 'Between v_c and √2 v_c the orbit is an ellipse with e = k² − 1 = 0.44; the far end is at r(1 + e)/(1 − e) = 5.14 Earth radii.' },
    { ask: 'Just past escape speed', set: { k: 1.42, rho: 2 }, note: 'At k = √2 = 1.414 the energy is zero and the path a parabola; above it E > 0 and the satellite never returns.' },
  ],
  'gravitation/binary': [
    { ask: 'Unequal stars', set: { m1: 3, m2: 1, d: 2 }, note: 'm₁r₁ = m₂r₂, so the heavier star circles closer to the centre of mass: 0.5 AU against 1.5 AU. Both share one period.' },
    { ask: 'Equal stars', set: { m1: 2, m2: 2, d: 2 }, note: 'Equal masses circle the midpoint at d/2 = 1 AU each, with ω = √(G(m₁ + m₂)/d³).' },
  ],
  'fluids/pascal': [
    { ask: 'Hydraulic lift', set: { F1: 50, A1: 5, A2: 250 }, note: 'The pressure F₁/A₁ = 100 kPa is the same everywhere, so F₂ = F₁A₂/A₁ = 2500 N. The large piston moves 1/50 as far: work is not multiplied.' },
    { ask: 'Gauge pressure at depth', set: { rho: 1000, h: 10 }, note: 'Gauge pressure ρgh = 98 kPa at 10 m of water; the absolute pressure is about one atmosphere more.' },
  ],
  'fluids/draining': [
    { ask: 'Time to empty', set: { h0: 2, A: 1, a: 10 }, note: 'Outflow speed √(2gh) falls as the tank empties; t = (A/a)√(2h₀/g) = 639 s, not the time at the starting speed.' },
    { ask: 'Double the hole', set: { h0: 2, A: 1, a: 20 }, note: 'The time to empty is inversely proportional to the hole area: 319 s, half as long.' },
    { ask: 'Height after half the time', set: { h0: 4, A: 1, a: 10 }, note: 'Since √h falls in proportion to t, after half of the 904 s the height is not h₀/2 but h₀/4 = 1 m.' },
  ],
  'fluids/terminal': [
    { ask: 'Twice the radius', set: { liquid: 0, r: 2, rhos: 7800 }, note: 'v_t = 2r²(ρ − σ)g/9η grows as r²: this ball falls four times as fast as one of radius 1 mm.' },
    { ask: 'When Stokes’ law fails', set: { liquid: 0, r: 5, rhos: 11000 }, note: 'Re = 2rvσ/η = 3 is above 1, so the flow is no longer smooth and the formula overestimates the speed.' },
  ],
  'fluids/capillary': [
    { ask: 'Water in a thin tube', set: { T: 0.072, angle: 0, rho: 1000, r: 1 }, note: 'h = 2T cos θ/ρgr is 14.7 mm here, and doubles to 29.4 mm if the radius is halved to 0.5 mm.' },
    { ask: 'Mercury is pushed down', set: { T: 0.47, angle: 140, rho: 13600, r: 0.5 }, note: 'The angle of contact is obtuse, so cos θ < 0 and h = −10.8 mm: the level falls inside the tube.' },
    { ask: 'Drop and bubble', set: { R: 2 }, note: 'A drop has one surface, ΔP = 2T/R; a soap bubble has two, ΔP = 4T/R. At 2 mm that is 72 Pa and 144 Pa.' },
  ],
  'thermodynamics/kinetic': [
    { ask: 'Hydrogen against oxygen', set: { gas: 4, T: 300 }, note: 'v_rms = √(3RT/M): at the same temperature hydrogen (2 g/mol) is 4 times as fast as oxygen (32 g/mol), but the average energy is equal.' },
    { ask: 'Temperature four times', set: { gas: 3, T: 1200 }, note: 'v_rms ∝ √T, so going from 300 K to 1200 K only doubles the speed of oxygen (484 to 967 m/s).' },
    { ask: 'Monatomic gas', set: { gas: 0 }, note: 'Helium has f = 3, so C_v = 3R/2 and γ = 1 + 2/f = 5/3; diatomic gases (f = 5) give 7/5.' },
  ],
  'waves/superposition': [
    { ask: 'In phase', set: { A1: 1, A2: 1, phi: 0 }, note: 'φ = 0 gives constructive interference, A = A₁ + A₂ = 2 cm.' },
    { ask: 'Out of phase', set: { A1: 2, A2: 1, phi: 180 }, note: 'φ = 180° gives A = |A₁ − A₂| = 1 cm; with equal amplitudes it would be zero.' },
    { ask: 'Phase difference 120°', set: { A1: 1, A2: 1, phi: 120 }, note: 'A = √(A₁² + A₂² + 2A₁A₂cos φ) = 1 cm: two equal waves 120° apart give a wave equal to each.' },
    { ask: 'Beats', set: { A1: 1, A2: 1, f1: 2, f2: 2.2, phi: 0 }, note: 'Close frequencies drift in and out of phase: the loudness beats at f₁ − f₂ = 0.2 per second.' },
  ],
  'waves/doppler': [
    { ask: 'Source approaching', set: { f: 500, vs: 100, vo: 0 }, note: 'f′ = f v/(v − v_s) = 708 Hz. The wavelength in front is shortened to (v − v_s)/f.' },
    { ask: 'Observer approaching', set: { f: 500, vs: 0, vo: -100 }, note: 'The same relative speed gives f′ = f(v + v_o)/v = 647 Hz, not 708: it matters whether the source or the observer moves.' },
    { ask: 'Echo from a wall', set: { f: 500, vs: 30 }, note: 'The wall hears f v/(v − u) and reflects it as a moving source: f″ = f(v + u)/(v − u) = 597 Hz. The beat with the original is the difference.' },
  ],
  'current/resistors': [
    { ask: 'Maximum power', set: { emf: 12, r: 5, R1: 1, R2: 6, R3: 12 }, note: 'The 6 Ω and 12 Ω in parallel make 4 Ω, so the load is 5 Ω = r: power is greatest, P = 7.2 W (I = 1.2 A).' },
    { ask: 'Equal resistors in parallel', set: { R2: 12, R3: 12 }, note: '12 Ω ∥ 12 Ω = 6 Ω, and the current splits equally, 0.6 A in each, the same voltage across both.' },
    { ask: 'Terminal voltage under load', set: { r: 2 }, note: 'V = ε − Ir: the cell supplies 1.33 A, so 2.67 V is lost inside and the terminals show 9.33 V.' },
  ],
  'current/drift': [
    { ask: 'Thickness does not matter', set: { metal: 0, d: 0.5 }, note: 'With V and L fixed, v_d = I/nAe = V/(ρLne) does not depend on the area: 0.87 mm/s for any diameter, while I changes with A.' },
    { ask: 'A hot wire', set: { metal: 0, T: 300 }, note: 'ρ = ρ₀(1 + αΔT) rises, so the field drives a smaller current and the drift speed falls to about half (0.42 mm/s).' },
    { ask: 'A poor conductor', set: { metal: 3 }, note: 'Nichrome’s resistivity is some 65 times copper’s, so for the same voltage v_d is far smaller (0.01 mm/s).' },
  ],
  'magnetism/currents': [
    { ask: 'Long straight wire', set: { kind: 0, I: 5, x: 20 }, note: 'B = μ₀I/2πr: 5 µT at 20 cm, half the 10 µT at 10 cm. Field ∝ 1/distance.' },
    { ask: 'Loop on its axis', set: { kind: 1, I: 5, N: 5, x: 20 }, note: 'At the centre B = μ₀NI/2R = 157 µT; going 20 cm along the axis, B = μ₀NIR²/2(R² + x²)^{3/2} falls to 14 µT.' },
  ],
  'magnetism/coil': [
    { ask: 'Greatest torque', set: { kind: 0, theta: 90 }, note: 'τ = NIAB sin θ is largest when the field is in the plane of the coil (θ = 90° to the normal): 1.6 × 10⁻⁵ N m, and U = 0.' },
    { ask: 'Stable equilibrium', set: { kind: 0, theta: 0 }, note: 'At θ = 0 the torque is zero and U = −mB is the lowest. At 180° it is also zero, but unstable.' },
    { ask: 'Moving-coil galvanometer', set: { kind: 1, I: 4 }, note: 'In a radial field the torque NIAB is the same at every angle, so NIAB = kφ gives deflection proportional to current: 4 mA turns it twice as far as 2 mA (92° against 46°).' },
  ],
  'magnetism/magnet': [
    { ask: 'On the axis and on the equator', set: { m: 1, r: 20 }, note: 'At the same distance B_axial = μ₀2m/4πr³ is twice B_equatorial: 25 µT and 12.5 µT. The field falls as 1/r³.' },
    { ask: 'Four times the moment', set: { m: 4 }, note: 'T = 2π√(I/mB) varies as 1/√m: a magnet four times as strong oscillates in half the period (7.4 s to 3.7 s).' },
    { ask: 'Torque at right angles', set: { theta: 90 }, note: 'τ = mB sin θ is greatest at 90° (3.6 × 10⁻⁵ N m), where U = −mB cos θ = 0.' },
  ],
  'magnetism/materials': [
    { ask: 'Diamagnetic bismuth', set: { kind: 0 }, note: 'χ is small and negative (−1.7 × 10⁻⁴): M opposes H, μ_r is just below 1 and the body is weakly repelled.' },
    { ask: 'Paramagnetic aluminium', set: { kind: 1 }, note: 'χ is small and positive and falls as 1/T (Curie’s law), so μ_r is just above 1.' },
    { ask: 'Ferromagnetic iron', set: { kind: 2 }, note: 'χ ≈ 5000, so B = μ₀(H + M) is thousands of times larger than in air for the same H: hence an iron core.' },
  ],
  'ac/rod': [
    { ask: 'Motional emf', set: { mode: 0, B: 1, L: 0.5, R: 2, v: 2 }, note: 'ε = BLv = 1 V, I = 0.5 A. The magnetic force BIL = 0.25 N opposes the pull; F v = I²R = 0.5 W.' },
    { ask: 'Double the speed', set: { mode: 0, B: 1, L: 0.5, R: 2, v: 4 }, note: 'ε and F double, but the power Fv = ε²/R rises four times (0.5 W to 2 W).' },
    { ask: 'Let go of the rod', set: { mode: 1, B: 1, L: 0.5, R: 2, v: 2, m: 0.2 }, note: 'The magnetic force slows it exponentially, v = v₀e^(−B²L²t/mR); it stops after mRv₀/B²L² = 3.2 m.' },
  ],
  'ac/generator': [
    { ask: 'Peak and rms emf', set: { N: 100, B: 0.2, A: 200, f: 50 }, note: 'ε₀ = NBAω = 125.7 V, and the rms value is ε₀/√2 = 88.9 V. The emf is zero when the flux is greatest.' },
    { ask: 'Spin it twice as fast', set: { f: 100 }, note: 'ε₀ = NBA·2πf doubles to 251 V, and the frequency of the alternating emf doubles too.' },
  ],
  'ac/transformer': [
    { ask: 'Step-up for transmission', set: { Np: 200, Ns: 2000 }, note: 'V_s/V_p = N_s/N_p, so 230 V becomes 2300 V and the line current is a tenth: the loss I²r is only 9.5 W.' },
    { ask: 'The same line without step-up', set: { Np: 200, Ns: 200 }, note: 'At 230 V the line carries ten times the current, and the loss is a hundred times larger: 945 W. That is why grids transmit at high voltage.' },
  ],
  'optics/surface': [
    { ask: 'Convex glass surface', set: { n1: 1, n2: 1.5, R: 20, u: 60 }, note: 'n₂/v − n₁/u = (n₂ − n₁)/R with u = −60 cm gives v = 180 cm, a real image with m = −2.' },
    { ask: 'Lens in water', set: { n1: 1.33, n2: 1.5, R: 20, R2: -20 }, note: 'Lensmaker’s formula uses n_glass/n_medium: f rises from 20 cm in air to 78 cm in water and the power falls to 1.28 D.' },
  ],
  'wave-optics/single-slit': [
    { ask: 'Narrower slit', set: { wl: 600, a: 25, D: 1 }, note: 'a sin θ = nλ: halving a doubles the angle to the first minimum, so the central maximum 2λD/a widens from 2.4 cm to 4.8 cm.' },
    { ask: 'Blue light', set: { wl: 400, a: 50, D: 1 }, note: 'The central maximum is proportional to λ: 1.6 cm at 400 nm, narrower than at 600 nm (2.4 cm).' },
  ],
  'wave-optics/huygens': [
    { ask: 'Into a denser medium', set: { n1: 1, n2: 2, i: 30 }, note: 'sin i/sin r = n₂/n₁ gives r = 14.5°: the ray bends toward the normal, the wavelength halves and the frequency is unchanged.' },
    { ask: 'Into a rarer medium', set: { n1: 1.5, n2: 1, i: 30 }, note: 'The wavefront speeds up and the ray bends away from the normal, r = 48.6°. Past sin i = n₂/n₁ (41.8°) there is no refracted ray.' },
  ],
  'modern/xray': [
    { ask: 'Cut-off wavelength', set: { V: 50, Z: 42 }, note: 'λ_min = hc/eV = 24.8 pm depends on the tube voltage alone; changing the target leaves it unchanged.' },
    { ask: 'Characteristic lines need enough voltage', set: { V: 40, Z: 74 }, note: 'Kα lines appear only when eV exceeds the K-shell energy. Tungsten at 40 kV shows a continuous spectrum only; raise V to 100 kV to see them.' },
  ],
  'units/gauges': [
    { ask: 'Vernier with a positive zero error', set: { tool: 0, length: 7.3, zero: 3 }, note: 'Zero error +3 divisions = +0.3 mm, so the object of 7.3 mm reads 7.6 mm. True reading = observed − zero error.' },
    { ask: 'Screw gauge, negative zero error', set: { tool: 1, length: 2.35, zero: -4 }, note: 'LC = pitch/divisions = 0.005 mm. A zero error of −4 divisions (−0.020 mm) is added back: 2.330 + 0.020 = 2.350 mm.' },
  ],
  'units/errors': [
    { ask: 'Timing more oscillations', set: { L: 100, dL: 1, n: 50, t: 100.5, dt: 0.1 }, note: 'Δg/g = ΔL/L + 2ΔT/T: the stopwatch error is shared by 50 swings, so the error in g falls from 0.60 % to 0.30 %.' },
    { ask: 'The short string dominates', set: { L: 20, dL: 10, n: 20, t: 18, dt: 0.1 }, note: 'A 10 mm error on 20 cm is 5 % and the time adds 1.1 %: the total is 6.1 %. Errors add, so attend to the largest term.' },
  ],
  'units/dimensions': [
    { ask: 'Gravitational constant', set: { q: 5 }, note: 'From F = Gm₁m₂/r²: [G] = [F][r²]/[m²] = M⁻¹L³T⁻².' },
    { ask: 'Planck’s constant', set: { q: 6 }, note: 'From E = hf: [h] = ML²T⁻², the same as angular momentum. Equal dimensions can be added or equated; they do not prove a formula.' },
    { ask: 'Surface tension', set: { q: 8 }, note: 'Force per unit length: MT⁻², the same as a spring constant.' },
  ],
  'solids/wire': [
    { ask: 'Twice the diameter', set: { metal: 0, d: 1 }, note: 'ΔL = FL/AY and A ∝ d²: doubling the diameter divides the extension by four (2.5 mm to 0.62 mm).' },
    { ask: 'Copper against steel', set: { metal: 1 }, note: 'Same load and size: ΔL ∝ 1/Y, and Y = 120 GPa for copper against 200 GPa for steel, so copper stretches 1.67 times as much.' },
  ],
  'solids/calorimetry': [
    { ask: 'Hot metal in water', set: { sample: 1, ms: 200, Ts: 100, mw: 300, Tw: 25 }, note: 'Heat lost = heat gained: m_s c_s(T_s − T) = m_w c_w(T − T_w) gives T = 34.4 °C, since water’s specific heat is large.' },
    { ask: 'Ice in warm water', set: { sample: 4, ms: 100, Ts: 0, mw: 300, Tw: 60 }, note: 'The ice first absorbs mL_f = 33.4 kJ to melt, then warms: m_w c_w(T_w − T) = mL_f + mc_wT gives T = 25 °C.' },
  ],
  'solids/conduction': [
    { ask: 'Copper then aluminium', set: { m1: 0, m2: 1 }, note: 'Same flow H in both slabs: the junction is at (k₁T_h + k₂T_c)/(k₁ + k₂) = 62.8 °C, nearer the better conductor’s end (copper).' },
    { ask: 'Copper then glass', set: { m1: 0, m2: 3 }, note: 'H is limited by the poor conductor: almost the whole drop is across the glass, so the junction stays near 99.8 °C.' },
  ],
  'solids/radiation': [
    { ask: 'Double the temperature', set: { T: 1200, Ts: 300 }, note: 'P ∝ T⁴, so doubling T gives about 16 times the power (6.2 kW/m² at 600 K, 105 kW/m² at 1200 K); exactly 16 if the surroundings were at 0 K.' },
    { ask: 'Wien’s law for the Sun', set: { T: 5800 }, note: 'λ_max T = 2.9 × 10⁻³ m K gives 500 nm, in the middle of the visible band.' },
    { ask: 'Cooling of a hot body', set: { T: 400, Ts: 300, k: 0.3 }, note: 'The excess over the surroundings decays as e^(−kt): it halves every ln2/k = 2.3 min. After 2.5 min the body is at 347 K.' },
  ],
  'em-waves/displacement': [
    { ask: 'Current in the gap', set: { V: 100, R: 10, radius: 10, gap: 2 }, note: 'While the capacitor charges, I_d = ε₀dΦ_E/dt equals the wire current (10 mA at the start), so the current is continuous.' },
    { ask: 'Smaller plates', set: { V: 100, R: 10, radius: 5, gap: 2 }, note: 'The same current through a smaller area: at the rim B = μ₀I/2πR rises from 20 nT to 40 nT. B grows linearly with r inside.' },
  ],
  'em-waves/spectrum': [
    { ask: 'Visible light', set: { logf: 14.7 }, note: 'f = 5 × 10¹⁴ Hz gives λ = c/f = 600 nm and photons of about 2.07 eV, in the visible band.' },
    { ask: 'X-rays', set: { logf: 18 }, note: 'f = 10¹⁸ Hz has λ = 0.3 nm and photon energy 4.1 keV: high-energy photons, same speed c.' },
    { ask: 'Microwaves', set: { logf: 11 }, note: 'f = 100 GHz gives λ = 3 mm. All EM waves travel at c in vacuum, with E₀/B₀ = c: try E₀ = 300 V/m for B₀ = 1 µT.' },
  ],
  'semiconductors/diode': [
    { ask: 'Forward bias', set: { kind: 0, V: 5, R: 330 }, note: 'A silicon diode drops about 0.6–0.7 V in forward bias, so I = (V − 0.6)/R = 13 mA, set by the resistor.' },
    { ask: 'Reverse bias', set: { kind: 0, V: -5, R: 330 }, note: 'Reverse biased, only the tiny saturation current flows (nA): the diode is practically an open circuit.' },
    { ask: 'Zener regulator', set: { kind: 3, V: -12, R: 330 }, note: 'In reverse breakdown the voltage stays near V_z (5.5 V here) while the current changes: it is 19.7 mA at −12 V and 7.7 mA at −8 V.' },
  ],
  'semiconductors/rectifier': [
    { ask: 'Half-wave rectifier', set: { kind: 0, V: 12, f: 50, R: 1000, C: 0 }, note: 'One diode passes half of each cycle: the ripple frequency is f = 50 Hz and the average is V₀/π (3.8 V).' },
    { ask: 'Full-wave rectifier', set: { kind: 1, V: 12, f: 50, R: 1000, C: 0 }, note: 'The bridge turns every half-cycle the same way: the ripple frequency is 2f = 100 Hz and the average is 2V₀/π.' },
    { ask: 'Smoothing capacitor', set: { kind: 1, V: 12, f: 50, R: 1000, C: 200 }, note: 'The capacitor holds the output between peaks: ripple ≈ V_peak/(f_r R C), so the output only swings 10.13–10.6 V.' },
  ],
  'semiconductors/opto': [
    { ask: 'Colour of an LED', set: { Eg: 1.9 }, note: 'The photon energy equals the band gap: λ = hc/E_g = 652 nm (red). A wider gap such as 2.7 eV gives blue (459 nm).' },
    { ask: 'Solar cell absorbs', set: { Eg: 1.1, light: 50, lambda: 1000 }, note: 'Light is absorbed if hc/λ ≥ E_g: 1.24 eV at 1000 nm exceeds 1.1 eV, so the cell produces current.' },
    { ask: 'Solar cell does not absorb', set: { Eg: 1.1, light: 50, lambda: 1300 }, note: 'At 1300 nm the photons have 0.95 eV, below the 1.1 eV gap: they pass through and there is no current.' },
  ],
  'semiconductors/logic': [
    { ask: 'NAND', set: { gate: 3, a: 1, b: 1 }, note: 'NAND is the inverse of AND: only (1, 1) gives 0. NAND and NOR are universal gates.' },
    { ask: 'NOR', set: { gate: 4, a: 0, b: 0 }, note: 'NOR gives 1 only when both inputs are 0 (Y = !(A + B)).' },
    { ask: 'XOR', set: { gate: 5, a: 1, b: 1 }, note: 'XOR gives 1 only when the inputs differ, so (1, 1) gives 0. A ⊕ B = A·!B + !A·B.' },
  ],
}
