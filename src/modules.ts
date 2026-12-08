// The syllabus, one entry per section. A section with a lab (or Mechanics itself) names its experiment.
import type { Lab } from './lab.ts'
import { fluids, gravitation, rotation, thermodynamics, waves } from './labs-mechanics.ts'
import { alternating, current, electrostatics, magnetism, modern, rayOptics, waveOptics } from './labs-em.ts'
import { bankedLab, collisionLab, lineMotionLab, loopLab, projectileLab, riverLab, workLab } from './labs-energy.ts'

/** an experiment is either a Lab or one of the builders (drawn by a component of the same name) */
export type Experiment = { id: string; title: string; lab?: Lab; builder?: 'mechanics' | 'circuit' | 'bench' | 'fields' }
export type Module = { id: string; title: string; covers: string; missing: string; experiments: Experiment[] }

const exp = (id: string, title: string, lab: Lab): Experiment => ({ id, title, lab })
const m = (id: string, title: string, covers: string, missing: string, ...experiments: Experiment[]): Module =>
  ({ id, title, covers, missing, experiments })

export const MODULES: Module[] = [
  m('mechanics', 'Mechanics',
    'Newton’s laws, friction, inclines, strings and pulleys, springs, collisions, impulse, projectiles',
    'movable and massive pulleys, circular motion, energy graphs',
    { id: 'builder', title: 'Build and solve block systems', builder: 'mechanics' }),
  m('kinematics', 'Kinematics',
    'straight-line motion and its graphs, projectiles, relative velocity, circular motion on banked roads', '',
    exp('projectile', 'Projectile motion', projectileLab),
    exp('line', 'Motion in a straight line', lineMotionLab),
    exp('river', 'Boat crossing a river', riverLab),
    exp('banked', 'Banked road', bankedLab)),
  m('energy', 'Work, energy and power',
    'work by variable forces, work–energy theorem, power, vertical circle, collisions in one and two dimensions', '',
    exp('work', 'Work by a variable force', workLab),
    exp('circle', 'Motion in a vertical circle', loopLab),
    exp('collisions', 'Collisions', collisionLab)),
  m('rotation', 'Rotational motion',
    'moment of inertia, rolling without slipping, rolling with sliding', 'torque on rigid bodies, angular momentum, toppling',
    exp('rolling', 'Rolling down an incline', rotation)),
  m('gravitation', 'Gravitation',
    'orbital and escape speed, conic orbits, period', 'binary systems, gravitational potential of extended bodies',
    exp('satellite', 'Launching a satellite', gravitation)),
  m('fluids', 'Fluids',
    'Bernoulli, speed of efflux, range of the jet', 'buoyancy, viscosity, surface tension, draining time',
    exp('efflux', 'Water leaving a tank', fluids)),
  m('thermodynamics', 'Thermodynamics',
    'isothermal, adiabatic, isobaric and isochoric processes, first law', 'cycles and efficiency, kinetic theory, heat transfer',
    exp('processes', 'Processes of an ideal gas', thermodynamics)),
  m('waves', 'Oscillations and waves',
    'travelling waves, interference, standing waves, beats', 'Doppler effect, strings and organ pipes, pendulums',
    exp('superposition', 'Superposing two waves', waves)),
  m('electrostatics', 'Electrostatics',
    'Coulomb’s law, field and potential of any arrangement of charges, motion of charges in fields', 'Gauss’s law, capacitors, dipoles in fields, conductors',
    { id: 'sandbox', title: 'Charges and fields sandbox', builder: 'fields' },
    exp('charges', 'Point charges', electrostatics)),
  m('current', 'Current electricity',
    'your own circuits, Kirchhoff’s laws with several cells, bridges, RC, LR and LC transients, internal resistance, power', 'drift velocity, temperature dependence, galvanometer conversion',
    { id: 'builder', title: 'Circuit builder', builder: 'circuit' },
    exp('resistors', 'Series and parallel resistors', current)),
  m('magnetism', 'Magnetism',
    'Lorentz force, circular motion, velocity selector', 'fields of currents, force on wires, magnetic materials',
    exp('crossed', 'Charge in crossed fields', magnetism),
    { id: 'sandbox', title: 'Charges and fields sandbox', builder: 'fields' }),
  m('ac', 'Induction and AC',
    'reactance, impedance, phase, resonance, power', 'electromagnetic induction, transformers, LC oscillations',
    exp('lcr', 'Series LCR circuit', alternating)),
  m('optics', 'Ray optics',
    'mirror and thin-lens formulae, magnification, combinations of lenses and mirrors, microscopes and telescopes', 'refraction at surfaces, total internal reflection, prisms',
    exp('image', 'Images from lenses and mirrors', rayOptics),
    { id: 'bench', title: 'Optics bench', builder: 'bench' }),
  m('wave-optics', 'Wave optics',
    'fringe width, intensity, shift due to a slab', 'diffraction, polarisation',
    exp('double-slit', 'Young’s double slit', waveOptics)),
  m('modern', 'Modern physics',
    'photon energy, work function, stopping potential', 'atomic spectra, de Broglie waves, nuclear physics',
    exp('photoelectric', 'Photoelectric effect', modern)),
  m('units', 'Units and measurement', '', 'dimensions, errors, vernier calipers and screw gauge'),
  m('solids', 'Properties of solids', '', 'stress, strain and elastic moduli'),
  m('em-waves', 'Electromagnetic waves', '', 'displacement current and the spectrum'),
  m('semiconductors', 'Semiconductors', '', 'diodes and logic gates'),
]

/** `#/module` or `#/module/experiment`; anything unknown falls back to the first */
export function route(hash: string) {
  const [, id, sub] = hash.split('/')
  const module = MODULES.find(x => x.id === id) ?? MODULES[0]
  return { module, experiment: module.experiments.find(e => e.id === sub) ?? module.experiments[0] }
}
