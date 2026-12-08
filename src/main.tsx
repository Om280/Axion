import { useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import BenchBuilder from './BenchBuilder.tsx'
import CircuitBuilder from './CircuitBuilder.tsx'
import FieldsBuilder from './FieldsBuilder.tsx'
import LabPage from './Lab.tsx'
import ModuleSelect from './ModuleSelect.tsx'
import { route } from './modules.ts'
import './style.css'

const listen = (f: () => void) => {
  addEventListener('hashchange', f)
  return () => removeEventListener('hashchange', f)
}

const BUILDERS = { mechanics: App, circuit: CircuitBuilder, bench: BenchBuilder, fields: FieldsBuilder }

function Root() {
  const { module, experiment } = route(useSyncExternalStore(listen, () => location.hash))
  if (experiment?.builder) {
    const Builder = BUILDERS[experiment.builder]
    return <Builder />
  }
  if (experiment) {
    // the first experiment of a section keeps the section's own storage key, so earlier saved values still load
    const key = experiment === module.experiments[0] ? module.id : `${module.id}-${experiment.id}`
    return <LabPage key={key} store={key} module={module} title={experiment.title} lab={experiment.lab!} />
  }
  return (
    <main className="planned">
      <header><b>Axion</b><ModuleSelect /></header>
      <article>
        <h1>{module.title}</h1>
        <p>Not built yet. This section will cover {module.missing}.</p>
      </article>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<Root />)
