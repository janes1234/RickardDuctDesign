// What is wrong, part by part: placed items that clash and diffusers no duct reaches.
// Clicking a row selects the part.
import type { Equipment } from '../types'

export interface Warning {
  id: string
  name: string
  text: string
}

interface Props {
  warnings: Warning[]
  onPick: (id: string) => void
}

export function WarningsPanel({ warnings, onPick }: Props) {
  return (
    <section className="panel warnings" aria-label="Warnings">
      <h2>Warnings{warnings.length > 0 && ` (${warnings.length})`}</h2>
      {warnings.length ? (
        <ul>
          {warnings.map((w, i) => (
            <li key={`${w.id}-${i}`}>
              <button className="warning-row" onClick={() => onPick(w.id)}>
                <span className="warning-mark" aria-hidden>
                  ⚠
                </span>
                <span className="warning-name">{w.name}</span>
                <span className="warning-text">{w.text}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing wrong.</p>
      )}
    </section>
  )
}

/** The warnings for `equipment`: clashes first, then diffusers with no duct in reach. */
export function warningsFor(equipment: Equipment[], clashing: string[], unlinked: Equipment[], storeyName: (guid: string) => string): Warning[] {
  const where = (e: Equipment) => `${e.name} (${storeyName(e.storeyGuid)})`
  return [
    ...equipment.filter((e) => clashing.includes(e.id)).map((e) => ({ id: e.id, name: where(e), text: 'Runs into the model or another part.' })),
    ...unlinked.map((e) => ({ id: e.id, name: where(e), text: 'Not connected: no duct within 1.5 m for its flex.' })),
  ]
}
