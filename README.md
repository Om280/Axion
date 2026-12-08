# Axion

Build. Understand. Experiment. A virtual physics lab for JEE Main and Advanced students.

## Run

    npm install
    npm run dev

`npm test` checks the physics. `npm run build` makes a static site in `dist/`.

## Sections

- **Mechanics** is the full workspace: drag in blocks, surfaces, pulleys, strings, springs and forces, and get free-body diagrams, equations, motion and graphs. Setups autosave and can be exported and imported.
- **One experiment each** for rotation, gravitation, fluids, thermodynamics, waves, electrostatics, current electricity, magnetism, alternating current, ray optics, wave optics and modern physics. Each section states what it does not cover yet.
- **Not built yet:** work, energy and power, units and measurement, properties of solids, electromagnetic waves, semiconductors.

## Layout

- `src/physics.ts` mechanics engine (impulse solver)
- `src/labs-mechanics.ts`, `src/labs-em.ts` the experiments: controls in; drawing, equations and graphs out
- `src/lab.ts` what an experiment is, `src/Lab.tsx` the page that shows one
- `src/modules.ts` the list of sections
