import Select from './Select.tsx'
import { MODULES, route } from './modules.ts'

/** the section menu, plus a menu of its experiments when it has more than one */
export default function ModuleSelect() {
  const { module, experiment } = route(location.hash)
  return (
    <>
      <Select className="modules" label="Section" value={module.id} options={MODULES.map(m => ({ value: m.id, label: m.title }))}
        onChange={id => { location.hash = `/${id}` }} />
      {module.experiments.length > 1 && (
        <Select className="modules" label="Experiment" value={experiment.id} options={module.experiments.map(e => ({ value: e.id, label: e.title }))}
          onChange={id => { location.hash = `/${module.id}/${id}` }} />
      )}
    </>
  )
}
