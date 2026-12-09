// Variables for the builders: a quantity marked as a variable keeps working, but every number that depends on it is shown
// as a multiple of the value it had when marked (see mask in lab.ts and maskTree in view.tsx).
import { useStored } from './view.tsx'

/** marked quantities for one builder: key -> value when marked. Keys are free text, e.g. `${part.id}.value`. */
export function useBuilderVars(store: string) {
  const [vars, setVars] = useStored<Record<string, number>>(`axion-vars-${store}`, {})
  const flip = (key: string, now: number) => setVars(old => {
    const next = { ...old }
    if (key in next) delete next[key]
    else next[key] = now
    return next
  })
  const variable = (key: string, now: number, symbol: React.ReactNode) => ({ on: key in vars, symbol, toggle: () => flip(key, now) })
  return { vars, marked: Object.keys(vars).length > 0, flip, variable }
}
