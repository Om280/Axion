import { useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import BenchBuilder from './BenchBuilder.tsx'
import CircuitBuilder from './CircuitBuilder.tsx'
import FieldsBuilder from './FieldsBuilder.tsx'
import LabPage from './Lab.tsx'
import Landing from './Landing.tsx'
import { QUESTIONS } from './pyq.ts'
import { route } from './modules.ts'
import '@fontsource-variable/inter-tight/wght.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import '@fontsource-variable/bricolage-grotesque/standard.css'
import '@fontsource-variable/stix-two-text/wght.css'
import '@fontsource-variable/stix-two-text/wght-italic.css'
import '@fontsource/stix-two-math/400.css'
import './style.css'
import './polish.css'

const listen = (f: () => void) => {
  addEventListener('hashchange', f)
  return () => removeEventListener('hashchange', f)
}

const BUILDERS = { mechanics: App, circuit: CircuitBuilder, bench: BenchBuilder, fields: FieldsBuilder }

function Root() {
  const hash = useSyncExternalStore(listen, () => location.hash)
  if (hash === '' || hash === '#' || hash === '#/') return <Landing />
  const { module, experiment } = route(hash)
  if (experiment.builder) {
    const Builder = BUILDERS[experiment.builder]
    return <Builder />
  }
  // the first experiment of a section keeps the section's own storage key, so earlier saved values still load
  const key = experiment === module.experiments[0] ? module.id : `${module.id}-${experiment.id}`
  return <LabPage key={key} store={key} module={module} title={experiment.title} lab={experiment.lab!} questions={QUESTIONS[`${module.id}/${experiment.id}`]} />
}

createRoot(document.getElementById('root')!).render(<Root />)
