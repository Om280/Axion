import { MODULES, route } from './modules.ts'

/** the section menu, plus a menu of its experiments when it has more than one */
export default function ModuleSelect() {
  const { module, experiment } = route(location.hash)
  return (
    <>
      <select className="modules" aria-label="Section" value={module.id} onChange={e => { location.hash = `/${e.target.value}` }}>
        {['Sections', 'Not built yet'].map((group, i) => (
          <optgroup key={group} label={group}>
            {MODULES.filter(m => !m.experiments.length === !!i).map(m => <option key={m.id} value={m.id}>{m.title}</option>)}
          </optgroup>
        ))}
      </select>
      {module.experiments.length > 1 && (
        <select className="modules" aria-label="Experiment" value={experiment.id} onChange={e => { location.hash = `/${module.id}/${e.target.value}` }}>
          {module.experiments.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>
      )}
    </>
  )
}
