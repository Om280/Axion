// The syllabus, one entry per section. A section with a lab (or Mechanics itself) names its experiment.
import type { Lab } from './lab.ts'
import { fluids, gravitation, rotation, thermodynamics, waves } from './labs-mechanics.ts'
import { alternating, current, electrostatics, magnetism, modern, rayOptics, waveOptics } from './labs-em.ts'

export type Module = { id: string; title: string; covers: string; missing: string; experiment?: string; lab?: Lab }

const m = (id: string, title: string, experiment: string, lab: Lab, covers: string, missing: string): Module =>
  ({ id, title, experiment, lab, covers, missing })
const planned = (id: string, title: string, covers: string): Module => ({ id, title, covers, missing: '' })

export const MODULES: Module[] = [
  {
    id: 'mechanics', title: 'Mechanics', experiment: 'Build and solve block systems',
    covers: 'Newton’s laws, friction, inclines, strings and pulleys, springs, collisions, impulse, projectiles',
    missing: 'movable and massive pulleys, circular motion, energy graphs',
  },
  m('rotation', 'Rotational motion', 'Rolling down an incline', rotation,
    'moment of inertia, rolling without slipping, rolling with sliding', 'torque on rigid bodies, angular momentum, toppling'),
  m('gravitation', 'Gravitation', 'Launching a satellite', gravitation,
    'orbital and escape speed, conic orbits, period', 'binary systems, gravitational potential of extended bodies'),
  m('fluids', 'Fluids', 'Water leaving a tank', fluids,
    'Bernoulli, speed of efflux, range of the jet', 'buoyancy, viscosity, surface tension, draining time'),
  m('thermodynamics', 'Thermodynamics', 'Processes of an ideal gas', thermodynamics,
    'isothermal, adiabatic, isobaric and isochoric processes, first law', 'cycles and efficiency, kinetic theory, heat transfer'),
  m('waves', 'Oscillations and waves', 'Superposing two waves', waves,
    'travelling waves, interference, standing waves, beats', 'Doppler effect, strings and organ pipes, pendulums'),
  m('electrostatics', 'Electrostatics', 'Point charges', electrostatics,
    'Coulomb’s law, field and potential of point charges', 'Gauss’s law, capacitors, dipoles in fields, conductors'),
  m('current', 'Current electricity', 'Series and parallel resistors', current,
    'Ohm’s law, internal resistance, power', 'building your own circuit, Kirchhoff with several cells, RC circuits, bridges'),
  m('magnetism', 'Magnetism', 'Charge in crossed fields', magnetism,
    'Lorentz force, circular motion, velocity selector', 'fields of currents, force on wires, magnetic materials'),
  m('ac', 'Alternating current', 'Series LCR circuit', alternating,
    'reactance, impedance, phase, resonance, power', 'electromagnetic induction, transformers, LC oscillations'),
  m('optics', 'Ray optics', 'Images from lenses and mirrors', rayOptics,
    'mirror and thin-lens formulae, magnification', 'refraction at surfaces, prisms, combinations, instruments'),
  m('wave-optics', 'Wave optics', 'Young’s double slit', waveOptics,
    'fringe width, intensity, shift due to a slab', 'diffraction, polarisation'),
  m('modern', 'Modern physics', 'Photoelectric effect', modern,
    'photon energy, work function, stopping potential', 'atomic spectra, de Broglie waves, nuclear physics'),
  planned('energy', 'Work, energy and power', 'the work–energy theorem, power, potential-energy curves and conservation of energy'),
  planned('units', 'Units and measurement', 'dimensions, errors, vernier calipers and screw gauge'),
  planned('solids', 'Properties of solids', 'stress, strain and elastic moduli'),
  planned('em-waves', 'Electromagnetic waves', 'displacement current and the spectrum'),
  planned('semiconductors', 'Semiconductors', 'diodes and logic gates'),
]

export const moduleFor = (hash: string) => MODULES.find(x => `#/${x.id}` === hash) ?? MODULES[0]
