# Axion

Build. Understand. Experiment. A virtual physics lab for JEE Main and Advanced students.

## Run

    npm install
    npm run dev

`npm test` checks the physics. `npm run build` makes a static site in `dist/`.

## What is in it

Four builders, where you assemble your own system and Axion derives the diagrams, equations, motion and graphs. Setups autosave and can be exported and imported.

- **Mechanics:** blocks, surfaces, strings, fixed, movable and massive pulleys, springs, forces and impulses
- **Circuit builder:** cells, resistors, capacitors, inductors, switches and meters
- **Optics bench:** lenses and mirrors in a row
- **Charges and fields:** point charges, field regions and moving particles

And 73 experiments with sliders, listed by section:

- **Mechanics:** the Mechanics builder
- **Kinematics:** Projectile motion, Motion in a straight line, Boat crossing a river, Banked road
- **Work, energy and power:** Work by a variable force, Motion in a vertical circle, Collisions
- **Rotational motion:** Rolling down an incline, Centre of mass, Moment of inertia, Moments on a metre scale, Angular momentum, Slide or topple
- **Gravitation:** Launching a satellite, Field of a sphere, Binary stars
- **Fluids:** Water leaving a tank, Pressure and the hydraulic lift, Floating and sinking, Draining a tank, Terminal velocity, Surface tension
- **Thermodynamics:** Processes of an ideal gas, Carnot cycle, Kinetic theory
- **Oscillations and waves:** Superposing two waves, Simple harmonic motion, Strings and pipes, Doppler effect
- **Electrostatics:** Point charges, Gauss’s law, Capacitor with a dielectric, Dipole in a field
- **Current electricity:** Series and parallel resistors, Drift velocity and resistivity, Galvanometer
- **Magnetism:** Charge in crossed fields, Fields of currents, Force between wires, Torque on a coil, Bar magnet, Magnetic materials
- **Induction and AC:** Series LCR circuit, Rod on rails, AC generator, Transformer
- **Ray optics:** Images from lenses and mirrors, Refraction and slab, Prism, Curved surfaces and lensmaker
- **Wave optics:** Young’s double slit, Single-slit diffraction, Polarisation, Huygens’ construction
- **Modern physics:** Photoelectric effect, de Broglie waves, Bohr atom, X-rays, Binding energy, Radioactive decay
- **Units and measurement:** Vernier calipers and screw gauge, Errors with a pendulum, Dimensions
- **Solids and heat:** Stretching a wire, Method of mixtures, Heat through a wall, Radiation and cooling
- **Electromagnetic waves:** Displacement current, Waves and the spectrum
- **Semiconductors:** Diode characteristics, Rectifier, LED and solar cell, Logic gates

The topic list followed is the JEE Main one as published at https://www.vedantu.com/jee-main/physics-syllabus. The official JEE Advanced syllabus has not been checked against it.

## Playing and variables

- Playback speed and looping are on every transport bar; Mechanics can also run for up to 60 s. "Hide graphs" gives the drawing the room.
- The **x** button beside a value in Mechanics and the experiments turns it into a variable. Dependent numbers then read as multiples of the starting value (×1.50) and the graphs keep a dashed starting curve. The circuit, optics bench and fields builders do not have this yet.

## Builders and phones

- Rotational motion has torque experiments: a force on a pivoted body, an offset push on a free body, a hinged rod, a massive pulley.
- Charges and fields has particle species, beams, fixed-charge arrangements, particle–particle forces, field lines and equipotentials.
- The circuit builder has AC sources, diodes, bulbs, rheostats, galvanometers and ground; the optics bench has slabs, prisms, screens and lens combinations.
- Below 900 px wide the page is one scrolling column, with the inspector as a bottom sheet.

## Typical questions

About 60 recurring JEE question patterns in `src/pyq.ts` appear as one-click starting points on the experiment pages, each with a note on what to look for. They are written from the syllabus and the published domain weights (Mechanics and Electrodynamics carry most of Main), not copied from particular past papers.

## Simplifications

Each experiment states its model on screen. The common ones: ideal strings, springs and pulley axles; paraxial optics; point or uniform fields; ideal gases; small angles where a formula says so. Magnetic hysteresis is described but not modelled.

## Layout

- `src/physics.ts` mechanics engine (impulse solver); `src/circuit.ts`, `src/bench.ts`, `src/fields.ts` the other builders
- `src/labs-*.ts` the experiments: controls in; drawing, equations and graphs out
- `src/view.tsx` playback pace, graph hiding and masking of variable values
- `src/lab.ts` what an experiment is, `src/Lab.tsx` the page that shows one
- `src/Shell.tsx` what the builders share
- `src/modules.ts` the list of sections
