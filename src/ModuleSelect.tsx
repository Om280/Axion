import { MODULES } from './modules.ts'

export default function ModuleSelect({ current }: { current: string }) {
  return (
    <select className="modules" aria-label="Module" value={current} onChange={e => { location.hash = `/${e.target.value}` }}>
      {['Experiments', 'Not built yet'].map((group, i) => (
        <optgroup key={group} label={group}>
          {MODULES.filter(m => !m.experiment === !!i).map(m => <option key={m.id} value={m.id}>{m.title}</option>)}
        </optgroup>
      ))}
    </select>
  )
}
