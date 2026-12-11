// Floating, bottom right of the workspace: the values new diffusers and AHUs take.
// Collapses to a pill.
import { FloatingPanel } from './FloatingPanel'
import { SlidersIcon } from './Icons'
import type { Inputs } from '../types'

interface Props {
  open: boolean
  onOpen: (open: boolean) => void
  inputs: Inputs
  onChange: (inputs: Inputs) => void
}

type Field = { key: keyof Inputs; label: string; unit: string; step: number; min: number }

const GROUPS: { title: string; fields: Field[] }[] = [
  {
    title: 'Diffusers',
    fields: [
      { key: 'diffuserAirflow', label: 'Airflow', unit: 'L/s', step: 5, min: 0 },
      { key: 'diffuserSize', label: 'Face size', unit: 'mm', step: 25, min: 100 },
      { key: 'ceilingHeight', label: 'Ceiling height', unit: 'm', step: 0.05, min: 0.5 },
    ],
  },
  {
    title: 'AHU',
    fields: [
      { key: 'ahuWidth', label: 'Width', unit: 'mm', step: 100, min: 100 },
      { key: 'ahuDepth', label: 'Depth', unit: 'mm', step: 100, min: 100 },
      { key: 'ahuHeight', label: 'Height', unit: 'mm', step: 100, min: 100 },
    ],
  },
  {
    title: 'Obstacle (dev canvas)',
    fields: [
      { key: 'obstacleLength', label: 'Length', unit: 'mm', step: 100, min: 100 },
      { key: 'obstacleWidth', label: 'Width', unit: 'mm', step: 100, min: 100 },
      { key: 'obstacleHeight', label: 'Height', unit: 'mm', step: 100, min: 100 },
    ],
  },
]

export function UserInputs({ open, onOpen, inputs, onChange }: Props) {
  return (
    <FloatingPanel side="right" icon={<SlidersIcon />} title="User inputs" open={open} onOpen={onOpen}>
      {GROUPS.map((g) => (
        <fieldset key={g.title}>
          <legend>{g.title}</legend>
          {g.fields.map((f) => (
            <label key={f.key}>
              <span>{f.label}</span>
              <input
                className="num"
                type="number"
                min={f.min}
                step={f.step}
                value={inputs[f.key]}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (e.target.value !== '' && Number.isFinite(v) && v >= f.min) onChange({ ...inputs, [f.key]: v })
                }}
              />
              <span className="unit">{f.unit}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <p className="muted small">New diffusers and AHUs take these values. Placed ones keep theirs.</p>
    </FloatingPanel>
  )
}
