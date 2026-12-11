// The launcher, shown when nothing is open. One primary action (start from an IFC: drop zone),
// two secondary cards (open a .rdd, templates), then the recent projects as a list.
import { useEffect, useMemo, useRef, useState } from 'react'
import { version } from '../../package.json'
import { ago, canSaveFiles, forgetProject, pills, recentProjects, type ProjectMeta } from '../project'
import { ROWS as CONTROLS } from './ControlsHelp'
import { FolderIcon, MoonIcon, MoreIcon, SearchIcon, SunIcon, TemplateIcon, UploadIcon } from './Icons'

interface Props {
  onNew: (name: string, ifc: File | 'blank') => void
  onOpenFile: () => void
  onContinue: (p: ProjectMeta) => void
  onDevCanvas: () => void
  theme: 'light' | 'dark'
  onTheme: () => void
}

const DOCS = 'https://github.com/janes1234/RickardDuctDesign/tree/main/docs'
const LAUNCHER_KEYS: [string, string][] = [
  ['Ctrl+N', 'New project'],
  ['Ctrl+O', 'Open a .rdd project'],
]

type Draft = { from: 'ifc' | 'blank'; ifc: File | null }

export function StartScreen({ onNew, onOpenFile, onContinue, onDevCanvas, theme, onTheme }: Props) {
  const [recent, setRecent] = useState<ProjectMeta[] | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<'edited' | 'name'>('edited')
  const [hot, setHot] = useState(false)
  const [dropError, setDropError] = useState('')
  const [keysOpen, setKeysOpen] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => void recentProjects().then(setRecent, () => setRecent([])), [])

  // Shortcuts of this screen only: it is gone once a project is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || draft || keysOpen) return
      const key = e.key.toLowerCase()
      if (key === 'n') {
        e.preventDefault() // Chrome and Firefox keep Ctrl+N for a new window except in an app window
        setDraft({ from: 'ifc', ifc: null })
      } else if (key === 'o') {
        e.preventDefault()
        if (canSaveFiles) onOpenFile()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [draft, keysOpen, onOpenFile])

  const takeIfc = (f: File | undefined) => {
    if (!f) return
    if (!/\.ifc$/i.test(f.name)) return setDropError(`${f.name} is not an IFC file. Drop an .ifc file.`)
    setDropError('')
    setDraft({ from: 'ifc', ifc: f })
  }

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = (recent ?? []).filter((p) => p.name.toLowerCase().includes(q))
    return sort === 'name' ? list.sort((a, b) => a.name.localeCompare(b.name)) : list.sort((a, b) => b.modified - a.modified)
  }, [recent, query, sort])

  const forget = (p: ProjectMeta) => void forgetProject(p.id).then(() => setRecent((r) => r?.filter((x) => x.id !== p.id) ?? null))

  return (
    <div className="start">
      <div className="start-inner">
        <header className="start-head">
          <Logo />
          <div>
            <h1>Duct Design</h1>
            <p>Size and route supply ductwork in your BIM model.</p>
          </div>
          <a className="start-docs" href={DOCS} target="_blank" rel="noopener noreferrer">
            Docs
          </a>
          <button className="icon start-theme" title={`${theme === 'dark' ? 'Light' : 'Dark'} theme`} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} onClick={onTheme}>
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
        </header>

        <div className="start-actions">
          <section
            className="drop"
            data-hot={hot || undefined}
            aria-labelledby="drop-h"
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes('Files')) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'copy'
              setHot(true)
            }}
            onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setHot(false)}
            onDrop={(e) => {
              e.preventDefault()
              setHot(false)
              takeIfc(e.dataTransfer.files[0])
            }}
          >
            <h2 id="drop-h">
              <UploadIcon /> Start from an IFC model
            </h2>
            <p>Drop an .ifc file here. We read rooms, ceilings and diffusers, then ask where the AHU sits.</p>
            <div className="drop-buttons">
              <button className="primary" onClick={() => file.current?.click()}>
                Choose IFC file…
              </button>
              <button onClick={() => setDraft({ from: 'blank', ifc: null })}>Blank building</button>
              <kbd>Ctrl N</kbd>
            </div>
            {dropError && (
              <p className="drop-error" role="alert">
                {dropError}
              </p>
            )}
            <input
              ref={file}
              type="file"
              accept=".ifc"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                takeIfc(f)
              }}
            />
          </section>

          <div className="start-cards">
            <button className="action-card" disabled={!canSaveFiles} title={canSaveFiles ? undefined : 'Needs Chrome, Edge or Chromium'} onClick={onOpenFile}>
              <FolderIcon />
              <strong>Open project</strong>
              <span>
                A saved .rdd file · <kbd>Ctrl O</kbd>
              </span>
            </button>
            {/* TODO: templates (office floor, retail unit, classroom) once there are any to ship. */}
            <button className="action-card" aria-disabled="true" title="Coming soon" onClick={(e) => e.preventDefault()}>
              <TemplateIcon />
              <strong>From a template</strong>
              <span>Office floor, retail unit, classroom</span>
            </button>
          </div>
        </div>

        <section className="recent" aria-labelledby="recent-h">
          <div className="recent-bar">
            <h2 id="recent-h">
              Recent projects <span className="chip">{recent?.length ?? 0}</span>
            </h2>
            <label className="search">
              <SearchIcon />
              <input type="search" placeholder="Search projects" aria-label="Search projects" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <select aria-label="Sort recent projects" value={sort} onChange={(e) => setSort(e.target.value as 'edited' | 'name')}>
              <option value="edited">Sort: Last edited</option>
              <option value="name">Sort: Name</option>
            </select>
          </div>

          {recent?.length === 0 && <p className="recent-none">No projects yet. Drop an .ifc file above to start one.</p>}
          {!!recent?.length && !shown.length && <p className="recent-none">No projects match “{query.trim()}”.</p>}
          {!!shown.length && (
            <ul className="rows">
              {shown.map((p) => (
                <ProjectRow key={p.id} p={p} onOpen={() => onContinue(p)} onForget={() => forget(p)} />
              ))}
            </ul>
          )}
        </section>

        <footer className="start-foot">
          <span>
            v{version} · SI units (mm, L/s, Pa)
          </span>
          <button className="link" onClick={onDevCanvas}>
            Dev canvas (unsaved sandbox)
          </button>
          <button className="link" onClick={() => setKeysOpen(true)}>
            Keyboard shortcuts
          </button>
        </footer>
      </div>

      {draft && <NewProjectDialog draft={draft} onDone={() => setDraft(null)} onCreate={onNew} />}
      <KeysDialog open={keysOpen} onClose={() => setKeysOpen(false)} />
    </div>
  )
}

function ProjectRow({ p, onOpen, onForget }: { p: ProjectMeta; onOpen: () => void; onForget: () => void }) {
  const menu = useRef<HTMLDivElement>(null)
  const list = pills(p)
  const todo = list.some((x) => !x.done)
  return (
    <li className="row">
      <PlanThumb />
      <div className="row-text">
        <div className="row-name">
          <strong>{p.name}</strong>
          <span className="tag">{p.ifcName === 'Dev canvas.ifc' ? 'Blank' : 'IFC'}</span>
        </div>
        {/* Browsers give a saved file's name, never its folder. */}
        <span className="row-meta">
          Edited {ago(p.modified)} · {p.handle ? p.handle.name : 'Not saved to a file yet'}
        </span>
      </div>
      <ul className="pills" aria-label="Progress">
        {list.map((x) => (
          <li key={x.text} className="pill" data-done={x.done || undefined}>
            {x.text}
          </li>
        ))}
      </ul>
      <button className="row-open" onClick={onOpen}>
        {todo ? 'Continue setup' : 'Open'}
      </button>
      <button
        className="icon row-more"
        aria-label="More actions"
        aria-haspopup="menu"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const m = menu.current!
          m.style.top = `${r.bottom + 4}px`
          m.style.right = `${window.innerWidth - r.right}px`
          m.togglePopover()
        }}
      >
        <MoreIcon />
      </button>
      <div ref={menu} popover="auto" role="menu" className="menu">
        <button role="menuitem" onClick={onForget}>
          Remove from recents
        </button>
      </div>
    </li>
  )
}

/** A floor plan in miniature: rooms and a duct run. */
const PlanThumb = () => (
  <svg className="thumb" width="88" height="64" viewBox="0 0 88 64" fill="none" aria-hidden>
    <path d="M10 10h68v44H10zM10 30h30V10M40 30v-4" stroke="currentColor" strokeWidth="1.5" />
    <path d="M24 46h42" stroke="var(--accent)" strokeWidth="2.5" />
  </svg>
)

/** The mark: a supply duct branching to two outlets, in plan. */
const Logo = () => (
  <svg className="start-logo" width="52" height="52" viewBox="0 0 44 44" fill="none" aria-hidden>
    <rect width="44" height="44" rx="6" fill="var(--brand)" />
    <path d="M9 30h12V14h14M21 30h14" stroke="#fbfaf7" strokeWidth="4" strokeLinejoin="round" />
    <circle cx="35" cy="14" r="3" fill="#fbfaf7" />
    <circle cx="35" cy="30" r="3" fill="#fbfaf7" />
  </svg>
)

/** Shown while there is a draft (and gone after): the name, and the IFC or the blank building to start from. */
function NewProjectDialog({ draft, onDone, onCreate }: { draft: Draft; onDone: () => void; onCreate: Props['onNew'] }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [from, setFrom] = useState(draft.from)
  const [ifc, setIfc] = useState(draft.ifc)
  const file = useRef<HTMLInputElement>(null)
  const ready = from === 'blank' || !!ifc
  const fileName = ifc?.name.replace(/\.ifc$/i, '')
  const finalName = name.trim() || (from === 'ifc' && fileName) || 'Untitled'

  useEffect(() => dialog.current?.showModal(), [])

  return (
    <dialog
      ref={dialog}
      className="new-project"
      aria-labelledby="new-h"
      onClose={onDone}
      // A click on the backdrop (the dialog element itself, outside its form) closes it.
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
    >
      <form
        method="dialog"
        onSubmit={(e) => {
          if (!ready) return e.preventDefault()
          onCreate(finalName, from === 'blank' ? 'blank' : ifc!)
        }}
      >
        <h2 id="new-h">New project</h2>
        <label className="field">
          <span>Name</span>
          <input autoFocus placeholder={fileName ?? 'e.g. Block A – Level 2'} value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <fieldset className="choices">
          <legend>Start from</legend>
          <label className="choice">
            <input type="radio" name="from" checked={from === 'ifc'} onChange={() => setFrom('ifc')} />
            <strong>IFC model</strong>
            <span>{ifc ? ifc.name : "The architect's building, as IFC"}</span>
            <button type="button" onClick={() => (setFrom('ifc'), file.current?.click())}>
              {ifc ? 'Change…' : 'Choose file…'}
            </button>
          </label>
          <label className="choice">
            <input type="radio" name="from" checked={from === 'blank'} onChange={() => setFrom('blank')} />
            <strong>Blank building</strong>
            <span>Two empty 30 × 30 m storeys, with the obstacle tool</span>
          </label>
        </fieldset>
        <input
          ref={file}
          type="file"
          accept=".ifc"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) setIfc(f)
          }}
        />

        <footer>
          <button type="button" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button className="primary" disabled={!ready}>
            Create project
          </button>
        </footer>
      </form>
    </dialog>
  )
}

function KeysDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (open) dialog.current?.showModal()
  }, [open])
  return (
    <dialog ref={dialog} className="new-project keys" aria-labelledby="keys-h" onClose={onClose} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
      <form method="dialog">
        <h2 id="keys-h">Keyboard shortcuts</h2>
        <table className="help">
          <tbody>
            {[...LAUNCHER_KEYS, ...CONTROLS].map(([k, v]) => (
              <tr key={k}>
                <th>{k}</th>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <footer>
          <button className="primary">Close</button>
        </footer>
      </form>
    </dialog>
  )
}
