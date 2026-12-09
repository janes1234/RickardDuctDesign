// Top bar: import/export the model, Design (not wired yet) and the theme.
// The drawing tools live in the floating ToolPalette over the workspace.
import { useRef } from 'react'
import { DesignIcon, ExportIcon, ImportIcon, MoonIcon, SunIcon } from './Icons'

interface Props {
  hasModel: boolean
  busy: boolean
  onImport: (file: File) => void
  onExport: () => void
  theme: 'light' | 'dark'
  onTheme: () => void
}

export function Toolbar({ hasModel, busy, onImport, onExport, theme, onTheme }: Props) {
  const file = useRef<HTMLInputElement>(null)
  return (
    <header className="toolbar" role="toolbar" aria-label="File">
      <span className="toolbar-title">Duct Design</span>
      <div className="toolbar-group">
        <button title="Import an IFC model (Ctrl+O)" disabled={busy} onClick={() => file.current?.click()}>
          <ImportIcon /> Import
        </button>
        <button title="Export the model with the diffusers and AHUs, as IFC" disabled={!hasModel || busy} onClick={onExport}>
          <ExportIcon /> Export
        </button>
        <input
          ref={file}
          type="file"
          accept=".ifc"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = '' // the same file again still fires change
            if (f) onImport(f)
          }}
        />
      </div>
      <div className="toolbar-end">
        {/* Not wired yet: routes and sizes the ducts in a later step. */}
        <button className="primary" disabled={!hasModel} title="Design the ducts (coming next)" onClick={() => {}}>
          <DesignIcon /> Design
        </button>
        <button
          className="icon"
          title={`${theme === 'dark' ? 'Light' : 'Dark'} theme`}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          onClick={onTheme}
        >
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
      </div>
    </header>
  )
}
