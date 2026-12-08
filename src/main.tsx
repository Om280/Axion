import { useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import LabPage from './Lab.tsx'
import ModuleSelect from './ModuleSelect.tsx'
import { moduleFor } from './modules.ts'
import './style.css'

const listen = (f: () => void) => {
  addEventListener('hashchange', f)
  return () => removeEventListener('hashchange', f)
}

function Root() {
  const module = moduleFor(useSyncExternalStore(listen, () => location.hash))
  if (module.id === 'mechanics') return <App />
  if (module.lab) return <LabPage key={module.id} module={module} lab={module.lab} />
  return (
    <main className="planned">
      <header><b>Axion</b><ModuleSelect current={module.id} /></header>
      <article>
        <h1>{module.title}</h1>
        <p>Not built yet. This section will cover {module.covers}.</p>
      </article>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<Root />)
