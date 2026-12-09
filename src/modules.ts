// The syllabus, one entry per section. A section with a lab (or Mechanics itself) names its experiment.
import type { Lab } from './lab.ts'
import { fluids, gravitation, rotation, thermodynamics, waves } from './labs-mechanics.ts'
import { alternating, current, electrostatics, magnetism, modern, rayOptics, waveOptics } from './labs-em.ts'
import { bankedLab, collisionLab, lineMotionLab, loopLab, projectileLab, riverLab, workLab } from './labs-energy.ts'
import { angularLab, balanceLab, binaryLab, buoyancyLab, capillaryLab, comLab, drainLab, inertiaLab, pascalLab, sphereLab, terminalLab, toppleLab } from './labs-bodies.ts'
import { bindingLab, bohrLab, broglieLab, decayLab, huygensLab, polarisationLab, prismLab, refractionLab, singleSlitLab, surfaceLab, xrayLab } from './labs-light.ts'
import { capacitorLab, coilLab, currentFieldLab, dipoleLab, driftLab, galvanometerLab, gaussLab, generatorLab, magnetLab, materialsLab, rodLab, transformerLab, wiresLab } from './labs-electric.ts'
import { hingedRodLab, offsetLab, pulleyLab, torqueLab } from './labs-torque.ts'
import { carnotLab, dopplerLab, kineticLab, shmLab, standingLab } from './labs-heat-sound.ts'
import { calorimetryLab, conductionLab, dimensionLab, diodeLab, displacementLab, errorLab, gaugeLab, logicLab, optoLab, radiationLab, rectifierLab, spectrumLab, wireLab } from './labs-new.ts'

/** an experiment is either a Lab or one of the builders (drawn by a component of the same name) */
export type Experiment = { id: string; title: string; lab?: Lab; builder?: 'mechanics' | 'circuit' | 'bench' | 'fields' }
export type Module = { id: string; title: string; covers: string; experiments: Experiment[] }

const exp = (id: string, title: string, lab: Lab): Experiment => ({ id, title, lab })
const m = (id: string, title: string, covers: string, ...experiments: Experiment[]): Module =>
  ({ id, title, covers, experiments })

export const MODULES: Module[] = [
  m('mechanics', 'Mechanics',
    'Newton’s laws, friction, inclines, strings, fixed, movable and massive pulleys, springs, collisions, impulse, projectiles, energy graphs',
    { id: 'builder', title: 'Build and solve block systems', builder: 'mechanics' }),
  m('kinematics', 'Kinematics',
    'straight-line motion and its graphs, projectiles, relative velocity, circular motion on banked roads',
    exp('projectile', 'Projectile motion', projectileLab),
    exp('line', 'Motion in a straight line', lineMotionLab),
    exp('river', 'Boat crossing a river', riverLab),
    exp('banked', 'Banked road', bankedLab)),
  m('energy', 'Work, energy and power',
    'work by variable forces, work–energy theorem, power, vertical circle, collisions in one and two dimensions',
    exp('work', 'Work by a variable force', workLab),
    exp('circle', 'Motion in a vertical circle', loopLab),
    exp('collisions', 'Collisions', collisionLab)),
  m('rotation', 'Rotational motion',
    'centre of mass, torque and equilibrium, moment of inertia and both axis theorems, angular momentum, toppling, rolling with and without sliding',
    exp('rolling', 'Rolling down an incline', rotation),
    exp('com', 'Centre of mass', comLab),
    exp('inertia', 'Moment of inertia', inertiaLab),
    exp('balance', 'Moments on a metre scale', balanceLab),
    exp('angular', 'Angular momentum', angularLab),
    exp('topple', 'Slide or topple', toppleLab),
    exp('torque', 'Torque on a rigid body', torqueLab),
    exp('offset', 'Force at an offset on a free body', offsetLab),
    exp('rodfall', 'Rod released from the horizontal', hingedRodLab),
    exp('pulley', 'Pulley and hanging mass', pulleyLab)),
  m('gravitation', 'Gravitation',
    'orbital and escape speed, conic orbits, period, energy of a satellite, g with altitude and depth, potential of a sphere and shell, binary stars',
    exp('satellite', 'Launching a satellite', gravitation),
    exp('sphere', 'Field of a sphere', sphereLab),
    exp('binary', 'Binary stars', binaryLab)),
  m('fluids', 'Fluids',
    'pressure and Pascal’s law, buoyancy, Bernoulli and efflux, draining time, viscosity and terminal velocity, surface tension and capillarity',
    exp('efflux', 'Water leaving a tank', fluids),
    exp('pascal', 'Pressure and the hydraulic lift', pascalLab),
    exp('buoyancy', 'Floating and sinking', buoyancyLab),
    exp('draining', 'Draining a tank', drainLab),
    exp('terminal', 'Terminal velocity', terminalLab),
    exp('capillary', 'Surface tension', capillaryLab)),
  m('thermodynamics', 'Thermodynamics',
    'isothermal, adiabatic, isobaric and isochoric processes, zeroth, first and second laws, Carnot engine and refrigerator, kinetic theory, Maxwell speeds, mean free path',
    exp('processes', 'Processes of an ideal gas', thermodynamics),
    exp('carnot', 'Carnot cycle', carnotLab),
    exp('kinetic', 'Kinetic theory', kineticLab)),
  m('waves', 'Oscillations and waves',
    'simple harmonic motion, spring and pendulum, damping and resonance, travelling waves, interference, beats, strings, organ pipes and the resonance tube, Doppler effect',
    exp('superposition', 'Superposing two waves', waves),
    exp('shm', 'Simple harmonic motion', shmLab),
    exp('standing', 'Strings and pipes', standingLab),
    exp('doppler', 'Doppler effect', dopplerLab)),
  m('electrostatics', 'Electrostatics',
    'Coulomb’s law, field and potential of any arrangement of charges, motion of charges, Gauss’s law, conductors, capacitors and dielectrics, dipole in a field',
    { id: 'sandbox', title: 'Charges and fields sandbox', builder: 'fields' },
    exp('charges', 'Point charges', electrostatics),
    exp('gauss', 'Gauss’s law', gaussLab),
    exp('capacitor', 'Capacitor with a dielectric', capacitorLab),
    exp('dipole', 'Dipole in a field', dipoleLab)),
  m('current', 'Current electricity',
    'your own circuits, Kirchhoff’s laws, bridges, RC, LR and LC transients, internal resistance, power, drift velocity and mobility, temperature dependence, galvanometer conversion and half deflection',
    { id: 'builder', title: 'Circuit builder', builder: 'circuit' },
    exp('resistors', 'Series and parallel resistors', current),
    exp('drift', 'Drift velocity and resistivity', driftLab),
    exp('galvanometer', 'Galvanometer', galvanometerLab)),
  m('magnetism', 'Magnetism',
    'Lorentz force, velocity selector, Biot–Savart and Ampere’s laws, force between wires, torque on a coil, moving-coil galvanometer, bar magnet, magnetic materials',
    exp('crossed', 'Charge in crossed fields', magnetism),
    { id: 'sandbox', title: 'Charges and fields sandbox', builder: 'fields' },
    exp('currents', 'Fields of currents', currentFieldLab),
    exp('wires', 'Force between wires', wiresLab),
    exp('coil', 'Torque on a coil', coilLab),
    exp('magnet', 'Bar magnet', magnetLab),
    exp('materials', 'Magnetic materials', materialsLab)),
  m('ac', 'Induction and AC',
    'Faraday’s and Lenz’s laws, motional emf, eddy-current braking, generator, transformer, self and mutual inductance, reactance, impedance, resonance, power; LC and LR in the circuit builder',
    exp('lcr', 'Series LCR circuit', alternating),
    exp('rod', 'Rod on rails', rodLab),
    exp('generator', 'AC generator', generatorLab),
    exp('transformer', 'Transformer', transformerLab)),
  m('optics', 'Ray optics',
    'refraction, total internal reflection, glass slab, spherical surfaces and the lensmaker’s formula, prisms and dispersion, mirrors and lenses, microscopes and telescopes',
    exp('image', 'Images from lenses and mirrors', rayOptics),
    { id: 'bench', title: 'Optics bench', builder: 'bench' },
    exp('refraction', 'Refraction and slab', refractionLab),
    exp('prism', 'Prism', prismLab),
    exp('surface', 'Curved surfaces and lensmaker', surfaceLab)),
  m('wave-optics', 'Wave optics',
    'Huygens’ principle, Young’s double slit, single-slit diffraction, resolving power, polarisation, Brewster’s law',
    exp('double-slit', 'Young’s double slit', waveOptics),
    exp('single-slit', 'Single-slit diffraction', singleSlitLab),
    exp('polarisation', 'Polarisation', polarisationLab),
    exp('huygens', 'Huygens’ construction', huygensLab)),
  m('modern', 'Modern physics',
    'photoelectric effect, de Broglie waves, Bohr atom and spectra, X-rays, binding energy, fission and fusion, radioactive decay; Rutherford scattering in the fields sandbox',
    exp('photoelectric', 'Photoelectric effect', modern),
    exp('broglie', 'de Broglie waves', broglieLab),
    exp('bohr', 'Bohr atom', bohrLab),
    exp('xray', 'X-rays', xrayLab),
    exp('binding', 'Binding energy', bindingLab),
    exp('decay', 'Radioactive decay', decayLab)),
  m('units', 'Units and measurement',
    'vernier calipers, screw gauge, zero error, errors in measurement, significant figures, dimensions and dimensional analysis',
    exp('gauges', 'Vernier calipers and screw gauge', gaugeLab),
    exp('errors', 'Errors with a pendulum', errorLab),
    exp('dimensions', 'Dimensions', dimensionLab)),
  m('solids', 'Solids and heat',
    'stress, strain and elastic moduli, thermal expansion, calorimetry, latent heat, conduction, radiation, Newton’s law of cooling',
    exp('wire', 'Stretching a wire', wireLab),
    exp('calorimetry', 'Method of mixtures', calorimetryLab),
    exp('conduction', 'Heat through a wall', conductionLab),
    exp('radiation', 'Radiation and cooling', radiationLab)),
  m('em-waves', 'Electromagnetic waves',
    'displacement current, transverse nature of EM waves, intensity, the spectrum and its uses',
    exp('displacement', 'Displacement current', displacementLab),
    exp('spectrum', 'Waves and the spectrum', spectrumLab)),
  m('semiconductors', 'Semiconductors',
    'diode and Zener characteristics, rectifiers, LED, photodiode, solar cell, logic gates',
    exp('diode', 'Diode characteristics', diodeLab),
    exp('rectifier', 'Rectifier', rectifierLab),
    exp('opto', 'LED and solar cell', optoLab),
    exp('logic', 'Logic gates', logicLab)),
]

/** `#/module` or `#/module/experiment`; anything unknown falls back to the first */
export function route(hash: string) {
  const [, id, sub] = hash.split('/')
  const module = MODULES.find(x => x.id === id) ?? MODULES[0]
  return { module, experiment: module.experiments.find(e => e.id === sub) ?? module.experiments[0] }
}
