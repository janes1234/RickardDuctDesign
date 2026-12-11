// The app shell: toolbar on top; system stats and layers on the left; the BIM
// workspace in the middle (with the controls help and user inputs floating in it);
// view buttons and properties on the right. State lives here; the 3D/2D work is in
// viewer/Viewer.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type * as THREE from 'three'
import { devCanvas, exportModel, growDuct, uploadModel } from './api'
import { InfoIcon, WarningIcon, LayersIcon, PanelIcon, StatsIcon, TreeIcon } from './components/Icons'
import { ModelTree, type TreeGroup } from './components/ModelTree'
import { ControlsHelp } from './components/ControlsHelp'
import { LayersPanel } from './components/LayersPanel'
import { PropertiesPanel } from './components/PropertiesPanel'
import { SystemStats } from './components/SystemStats'
import { RowSplitter, Splitter } from './components/Splitter'
import { Toolbar } from './components/Toolbar'
import { StartScreen } from './components/StartScreen'
import { canSaveFiles, getIfc, pickProjectFile, putIfc, putProject, recentProjects, saveToFile, unpack, type ProjectMeta } from './project'
import { ToolPalette, type Tool } from './components/ToolPalette'
import type { Measure } from './viewer/Viewer'
import { UserInputs } from './components/UserInputs'
import { WarningsPanel, warningsFor } from './components/WarningsPanel'
import { unlinkedDiffusers } from './viewer/equipment'
import { ViewButtons } from './components/ViewButtons'
import {
  type Duct,
  DEFAULT_INPUTS,
  DIFFUSER_DEPTH,
  type Equipment,
  type EquipmentKind,
  type GrowResult,
  type Inputs,
  type ModelInfo,
  type Selection,
  type ViewId,
} from './types'
import { THEME_KEY } from './viewer/theme'
import { HIDDEN_BY_DEFAULT, Viewer, type PlaceSpec } from './viewer/Viewer'
import { nextBranch, numberBranches } from './branches'
import './App.css'

/** Side panel sections' starting heights (px): System stats on the left, Warnings on the right. */
const STATS_H = 150
const WARNINGS_H = 180
const ORTHO_KEY = 'duct-design:ortho'
const PANELS_KEY = 'duct-design:panels'

/** How far (m, east) a paste or duplicate lands from the original. */
const SNAP_KEY = 'duct-design:snap'
const PASTE_STEP = 1 // m between a group and its copy

// Before projects the design lived here; now it lives in a project (project.ts).
for (const k of ['equipment', 'ducts', 'inputs']) localStorage.removeItem(`duct-design:${k}`)

/** "D7" after the highest D number in use, so names stay unique after deletes. */
function nextName(kind: EquipmentKind, list: Equipment[]) {
  const prefix = kind === 'diffuser' ? 'D' : kind === 'ahu' ? 'AHU' : 'OB'
  const re = new RegExp(`^${prefix}(\\d+)$`)
  const max = Math.max(0, ...list.map((e) => Number(re.exec(e.name)?.[1] ?? 0)))
  return `${prefix}${max + 1}`
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch {
    return fallback
  }
}

function currentTheme(): 'light' | 'dark' {
  const t = document.documentElement.dataset.theme
  if (t === 'light' || t === 'dark') return t
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** What a new diffuser or AHU looks like, from the user inputs. */
function placeSpec(kind: EquipmentKind, inputs: Inputs): PlaceSpec {
  if (kind === 'diffuser') {
    const s = inputs.diffuserSize / 1000
    return { kind, size: { w: s, d: s, h: DIFFUSER_DEPTH }, aboveFloor: inputs.ceilingHeight }
  }
  if (kind === 'obstacle') {
    return { kind, size: { w: inputs.obstacleLength / 1000, d: inputs.obstacleWidth / 1000, h: inputs.obstacleHeight / 1000 }, aboveFloor: 0 }
  }
  return {
    kind,
    size: { w: inputs.ahuWidth / 1000, d: inputs.ahuDepth / 1000, h: inputs.ahuHeight / 1000 },
    aboveFloor: 0,
  }
}

/** "3.215 m (ΔX 3.000, ΔY 1.155)", with ΔZ only from a side. */
function fmtMeasure(m: Measure) {
  const parts = [`ΔX ${m.dx.toFixed(3)}`, `ΔY ${m.dy.toFixed(3)}`]
  if (Math.abs(m.dz) >= 0.0005) parts.push(`ΔZ ${m.dz.toFixed(3)}`)
  return `${m.d.toFixed(3)} m (${parts.join(', ')})`
}

/** The storeys as the panels need them. */
const storeyList = (v: Viewer) => v.storeys.map((s) => ({ guid: s.guid, name: s.name, height: s.top - s.level, counts: s.counts }))

type Status = { text: string; error?: boolean } | null

export default function App() {
  const workspace = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer | null>(null)

  const [info, setInfo] = useState<ModelInfo | null>(null)
  const [hasModel, setHasModel] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const [view, setView] = useState<ViewId>('3d')
  const [storeys, setStoreys] = useState<{ guid: string; name: string; height: number; counts: Record<string, number> }[]>([])
  /** The storey every view is limited to: set by opening its plan. null: the whole building. */
  const [focus, setFocus] = useState<string | null>(null)
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS)
  /** The open project; null on the start screen and on the dev canvas (not saved). */
  const [project, setProject] = useState<ProjectMeta | null>(null)
  const [selection, setSelection] = useState<Selection>(null)
  const [tool, setTool] = useState<Tool>('select')
  // The tool, as the viewer sees it: placing equipment or not.
  /** The dev canvas is open: an empty building, where obstacles can be placed. */
  const isDevCanvas = info?.name === 'Dev canvas.ifc'
  const placing: EquipmentKind | null = tool === 'diffuser' || tool === 'ahu' || tool === 'obstacle' ? tool : null
  const ducting = tool === 'duct'
  /** Duct runs drawn by the user: client side only until Design sizes them. */
  const [ducts, setDucts] = useState<Duct[]>([])
  // Same key order as project.ts writes, so an unchanged design compares equal.
  const designJson = useMemo(() => JSON.stringify({ equipment, ducts, inputs }), [equipment, ducts, inputs])
  /** Changes not yet saved to the project's .rdd file. */
  const dirty = !!project && designJson !== project.savedDesign
  /** Placed items that clash, as the viewer last worked out. */
  const [clashing, setClashing] = useState<string[]>([])
  const [ductState, setDuctState] = useState<{ drawing: boolean; snap: 'start' | 'connect' | null }>({ drawing: false, snap: null })
  const [ortho, setOrtho] = useState(() => localStorage.getItem(ORTHO_KEY) === 'on')
  const clipboard = useRef<{ items: Equipment[]; pastes: number } | null>(null)
  const [panels, setPanels] = useState(() => load(PANELS_KEY, { left: 232, right: 288, leftOpen: true, rightOpen: true, leftTab: 'tree' as 'tree' | 'layers', statsH: STATS_H, warningsH: WARNINGS_H }))
  const [preview, setPreview] = useState<'clear' | 'clash' | null>(null)
  const [measure, setMeasure] = useState<Measure | null>(null)
  const [snap, setSnap] = useState(() => localStorage.getItem(SNAP_KEY) !== 'off')
  const [hidden, setHidden] = useState<Set<string>>(new Set(HIDDEN_BY_DEFAULT))
  /** Elements hidden one by one in the model tree (local ids), mirrored from the viewer. */
  const [hiddenItems, setHiddenItems] = useState<Set<number>>(new Set())
  /** Placed items and duct sections hidden from the tree (keys as in branches.ts / EquipmentLayer). */
  const [hiddenDesign, setHiddenDesign] = useState<Set<string>>(new Set())
  useEffect(() => viewer.current?.equipment.setHidden(hiddenDesign), [hiddenDesign, hasModel])
  const toggleDesign = useCallback((keys: string[], visible: boolean) => {
    setHiddenDesign((prev) => {
      const next = new Set(prev)
      for (const k of keys) {
        if (visible) next.delete(k)
        else next.add(k)
      }
      return next
    })
  }, [])
  const [tree, setTree] = useState<Map<string, TreeGroup[]>>(new Map())
  const [inputsOpen, setInputsOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [theme, setTheme] = useState(currentTheme)
  /** Ducts made bigger with "Increase size", by GlobalId. Kept in memory only: a proof of
   *  concept that IfcOpenShell can change a part; it is not saved or exported. */
  const [grown, setGrown] = useState<Map<string, GrowResult>>(() => new Map())
  const [growing, setGrowing] = useState(false)

  // The viewer's callbacks read the latest state through this.
  const latest = useRef({ inputs, equipment })
  useEffect(() => {
    latest.current = { inputs, equipment }
  }, [inputs, equipment])

  // ── Viewer ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    const v = new Viewer(workspace.current!, {
      onSelect: (sel, add) =>
        setSelection((prev) => {
          if (!add) return sel
          // Shift/Ctrl+click: toggle placed items in and out; empty space keeps what is there.
          if (!sel) return prev
          if (sel.kind === 'equipment' && prev?.kind === 'equipment') {
            const id = sel.ids[0]
            const ids = prev.ids.includes(id) ? prev.ids.filter((x) => x !== id) : [...prev.ids, id]
            return ids.length ? { kind: 'equipment', ids } : null
          }
          if ((sel.kind === 'duct' || sel.kind === 'flex') && prev?.kind === sel.kind) {
            const id = sel.ids[0]
            const ids = prev.ids.includes(id) ? prev.ids.filter((x) => x !== id) : [...prev.ids, id]
            return ids.length ? { kind: sel.kind, ids } : null
          }
          if (sel.kind === 'ifc' && prev?.kind === 'ifc') {
            const g = sel.guids[0]
            const guids = prev.guids.includes(g) ? prev.guids.filter((x) => x !== g) : [...prev.guids, g]
            return guids.length ? { kind: 'ifc', guids } : null
          }
          return sel
        }),
      onPreview: setPreview,
      onClashes: setClashing,
      onMeasure: setMeasure,
      onPlace: (kind: EquipmentKind, at: THREE.Vector3, storeyGuid: string) => {
        const { inputs, equipment } = latest.current
        const spec = placeSpec(kind, inputs)
        const item: Equipment = {
          id: crypto.randomUUID(),
          kind,
          name: nextName(kind, equipment),
          storeyGuid,
          at: v.toIfc(at),
          size: spec.size,
          airflowLps: kind === 'diffuser' ? inputs.diffuserAirflow : null,
        }
        setEquipment((list) => [...list, item])
      },
      onMove: (moves) => {
        const to = new Map(moves.map((m) => [m.id, v.toIfc(m.at)]))
        setEquipment((list) => list.map((e) => (to.has(e.id) ? { ...e, at: to.get(e.id)! } : e)))
        setSelection({ kind: 'equipment', ids: [...to.keys()] })
      },
      onRotate: (id, deg) => setEquipment((list) => list.map((e) => (e.id === id ? { ...e, rot: ((e.rot ?? 0) + deg + 360) % 360 } : e))),
      onDuctState: (drawing, snap) => setDuctState({ drawing, snap }),
      onDuct: (points, storeyGuid) =>
        setDucts((list) => [...list, { id: crypto.randomUUID(), storeyGuid, points: points.map((p) => v.toIfc(p)), branch: nextBranch(list) }]),
    })
    viewer.current = v
    if (import.meta.env.DEV) Object.assign(window, { viewer: v }) // for poking at it in the console
    return () => {
      viewer.current = null
      v.dispose()
    }
  }, [])

  useEffect(() => {
    if (hasModel) viewer.current?.setEquipment(equipment)
  }, [equipment, hasModel, info])

  useEffect(() => {
    if (hasModel) viewer.current?.setDucts(ducts)
  }, [ducts, hasModel, info])

  useEffect(() => {
    localStorage.setItem(PANELS_KEY, JSON.stringify(panels))
  }, [panels])

  // Autosave to the browser a second after the last change, to pick up where the user left off.
  const latestProject = useRef(project)
  useEffect(() => {
    latestProject.current = project
  }, [project])
  const autosave = useCallback(() => {
    const p = latestProject.current
    if (!p) return Promise.resolve()
    return putProject({ ...p, design: JSON.parse(designJson), modified: Date.now() }).catch((e: Error) =>
      setStatus({ text: `Could not keep the project in this browser: ${e.message}`, error: true }),
    )
  }, [designJson])
  useEffect(() => {
    if (!hasModel) return
    const t = setTimeout(() => void autosave(), 1000)
    return () => clearTimeout(t)
  }, [autosave, hasModel])

  useEffect(() => {
    document.title = project ? `${project.name}${dirty ? ' ●' : ''} – Duct Design` : 'Duct Design'
    if (!dirty) return
    // The browser copy is kept, but the .rdd file is the real record: warn before leaving.
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [project, dirty])

  useEffect(() => {
    viewer.current?.setPlacing(placing ? placeSpec(placing, inputs) : null)
  }, [placing, inputs])

  useEffect(() => {
    viewer.current?.setMeasuring(tool === 'measure')
    viewer.current?.setDucting(tool === 'duct')
  }, [tool])

  useEffect(() => {
    if (viewer.current) viewer.current.ortho = ortho
    localStorage.setItem(ORTHO_KEY, ortho ? 'on' : 'off')
  }, [ortho])

  useEffect(() => {
    if (viewer.current) viewer.current.snap = snap
    localStorage.setItem(SNAP_KEY, snap ? 'on' : 'off')
  }, [snap])

  useEffect(() => {
    void viewer.current?.highlight(selection)
  }, [selection])

  // ── Actions ─────────────────────────────────────────────────────────────────
  const switchView = useCallback(async (v: ViewId) => {
    // Top and bottom focus their storey; 3D and the sides then stay on that storey.
    const guid = v.replace(/^(plan|bottom):/, '')
    if (guid !== v && guid !== 'all') {
      await viewer.current?.setFocus(guid)
      setFocus(guid)
    }
    await viewer.current?.switchView(v)
    setView(v)
  }, [])

  /** Picking a storey opens it in 3D; the cube buttons then show it from each side. */
  const openStorey = useCallback(async (guid: string) => {
    await viewer.current?.setFocus(guid)
    setFocus(guid)
    await viewer.current?.switchView('3d')
    setView('3d')
  }, [])

  /** Back to the whole building: in 3D if top or bottom was open (those are always one storey). */
  const showAllStoreys = useCallback(async () => {
    await viewer.current?.setFocus(null)
    setFocus(null)
    // Top and bottom stay, of the whole building.
    const next = view.replace(/^(plan|bottom):.*/, '$1:all') as ViewId
    await viewer.current?.switchView(next)
    setView(next)
  }, [view])

  const importIfc = useCallback(
    async (file: File) => {
      const v = viewer.current
      if (!v || busy) return
      setBusy(true)
      setSelection(null)
      setTool('select')
      setHidden(new Set(HIDDEN_BY_DEFAULT))
      setHiddenItems(new Set())
      setTree(new Map())
      setGrown(new Map())
      setInfo(null)
      setHasModel(false)
      setStoreys([])
      setFocus(null)
      setView('3d')
      setStatus({ text: `Loading ${file.name} (${(file.size / 1e6).toFixed(1)} MB)…` })
      try {
        const bytes = new Uint8Array(await file.arrayBuffer())
        // Both at once: the browser draws the model while IfcOpenShell reads it.
        const [shown, read] = await Promise.allSettled([v.load(file.name, bytes), uploadModel(file)])
        if (shown.status === 'rejected') {
          setHasModel(false)
          setInfo(null)
          setStatus({ text: `Could not show ${file.name}: ${String(shown.reason?.message ?? shown.reason)}`, error: true })
        } else if (read.status === 'rejected') {
          setHasModel(true)
          setInfo(null)
          setStatus({
            text: `${read.reason?.message ?? read.reason} Without it there are no storeys, properties or export.`,
            error: true,
          })
        } else {
          await v.setStoreys(read.value)
          setHasModel(true)
          setInfo(read.value)
          setStoreys(storeyList(v))
          setStatus(null)
          // The tree's names come after: the model is already usable meanwhile.
          void Promise.all(v.storeys.map(async (s) => [s.guid, await v.storeyTree(s.guid)] as const)).then((e) => setTree(new Map(e)))
        }
      } catch (e) {
        setStatus({ text: `Could not load ${file.name}: ${(e as Error).message}`, error: true })
      } finally {
        setBusy(false)
      }
    },
    [busy],
  )

  // ── Projects ────────────────────────────────────────────────────────────────
  /** Puts a project's design in place and loads its IFC. `fromFile`: it matches its .rdd. */
  const startProject = async (p: ProjectMeta, ifc: Blob, fromFile = false) => {
    const design = { equipment: p.design.equipment, ducts: numberBranches(p.design.ducts), inputs: { ...DEFAULT_INPUTS, ...p.design.inputs } }
    const started = fromFile ? { ...p, design, savedDesign: JSON.stringify(design), savedAt: p.modified } : { ...p, design }
    setEquipment(design.equipment)
    setDucts(design.ducts)
    setInputs(design.inputs)
    setProject(started)
    if (fromFile) await putProject(started)
    await importIfc(new File([ifc], p.ifcName))
  }

  const fail = (what: string) => (e: Error) => setStatus({ text: `${what}: ${e.message}`, error: true })
  // AbortError: the user cancelled the file dialog.
  const openFailed = (e: Error) => e.name !== 'AbortError' && fail('Could not open the project')(e)

  const newProject = async (name: string, ifc: File | 'blank') => {
    const file = ifc === 'blank' ? await devCanvas() : ifc
    const now = Date.now()
    const p: ProjectMeta = { id: crypto.randomUUID(), name, ifcName: file.name, created: now, modified: now, design: { equipment: [], ducts: [], inputs: DEFAULT_INPUTS } }
    await putIfc(p.id, file)
    await putProject(p)
    await startProject(p, file)
  }

  const continueProject = async (p: ProjectMeta) => {
    const ifc = await getIfc(p.id)
    if (!ifc) throw new Error('its model is missing from this browser. Open its .rdd file instead.')
    await startProject(p, ifc)
  }

  const openProjectFile = async () => {
    const { file, handle } = await pickProjectFile()
    const { meta, ifc } = await unpack(file)
    // The same file opened before: reuse its browser copy rather than list it twice.
    let id: string = crypto.randomUUID()
    for (const r of await recentProjects()) if (await r.handle?.isSameEntry(handle)) id = r.id
    await putIfc(id, ifc)
    await startProject({ ...meta, id, handle }, ifc, true)
  }

  const saveProject = async (as: boolean) => {
    const p = latestProject.current
    if (!p || !canSaveFiles || busy) return
    setBusy(true)
    setStatus({ text: 'Saving…' })
    try {
      const ifc = await getIfc(p.id)
      if (!ifc) throw new Error('the model is missing from this browser')
      const now = { ...p, design: JSON.parse(designJson), modified: Date.now() }
      const handle = await saveToFile(now, ifc, as)
      const saved = { ...now, handle, savedDesign: designJson, savedAt: Date.now() }
      await putProject(saved)
      setProject(saved)
      setStatus({ text: `Saved ${handle.name}` })
      setTimeout(() => setStatus((s) => (s?.text === `Saved ${handle.name}` ? null : s)), 2000)
    } catch (e) {
      // AbortError: the user cancelled the file dialog.
      setStatus((e as Error).name === 'AbortError' ? null : { text: `Could not save: ${(e as Error).message}`, error: true })
    }
    setBusy(false)
  }

  const renameProject = (name: string) => {
    const p = latestProject.current
    if (!p || p.name === name) return
    const next = { ...p, name }
    setProject(next)
    void putProject(next).catch(fail('Could not rename the project'))
  }

  // shortcut: a reload clears the viewer and all model state; add a Viewer.unload if reloads get slow.
  const closeProject = () => void autosave().then(() => location.reload())

  const exportIfc = useCallback(async () => {
    if (!info) return
    const known = new Set(info.storeys.map((s) => s.guid))
    const items = equipment
      .filter((e): e is Equipment & { kind: 'diffuser' | 'ahu' } => known.has(e.storeyGuid) && e.kind !== 'obstacle')
      .map((e) => ({
        kind: e.kind,
        name: e.name,
        storeyGuid: e.storeyGuid,
        ...e.at,
        width: e.size.w,
        depth: e.size.d,
        height: e.size.h,
        rot: e.rot ?? 0,
        airflowLps: e.airflowLps,
      }))
    setBusy(true)
    setStatus({ text: 'Writing the IFC…' })
    try {
      const blob = await exportModel(info.id, items)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = info.name.replace(/\.ifc$/i, '') + ' - Duct Design.ifc'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      const skipped = equipment.length - items.length
      setStatus(skipped ? { text: `${skipped} item(s) on storeys not in this model were left out.` } : null)
    } catch (e) {
      setStatus({ text: `Export failed: ${(e as Error).message}`, error: true })
    }
    setBusy(false)
  }, [info, equipment])

  /** Picks a tool; picking the current one again goes back to Select. Drawing works in any
   *  2D view of a storey: from 3D, or a side with no storey picked, go to the top view. */
  const chooseTool = useCallback(
    (next: Tool) => {
      if (next !== 'select' && !hasModel) return
      if (next === tool || next === 'select') return setTool('select')
      setTool(next)
      setSelection(null)
      if (view === '3d' || !focus) {
        const last = focus ?? equipment.at(-1)?.storeyGuid
        const target = storeys.find((s) => s.guid === last) ?? storeys[0]
        if (target) void switchView(`plan:${target.guid}`)
      }
    },
    [hasModel, tool, view, focus, equipment, storeys, switchView],
  )

  const toggleLayers = useCallback((keys: string[], visible: boolean) => {
    const v = viewer.current
    if (v && keys.length) void v.setLayersVisible(keys, visible).then(() => setHiddenItems(new Set(v.hiddenItems)))
    setHidden((prev) => {
      const next = new Set(prev)
      for (const k of keys) {
        if (visible) next.delete(k)
        else next.add(k)
      }
      return next
    })
  }, [])

  /** The model tree's eyes. Showing an element of a hidden class turns that layer back on. */
  const toggleItems = useCallback(async (ids: number[], visible: boolean) => {
    const v = viewer.current
    if (!v) return
    const shown = await v.setItemsVisible(ids, visible)
    setHiddenItems(new Set(v.hiddenItems))
    if (shown.length)
      setHidden((prev) => {
        const next = new Set(prev)
        for (const c of shown) next.delete(c)
        return next
      })
  }, [])

  /** Hides every selected model element at once (H); the selection goes with them. */
  const hideSelection = useCallback(async () => {
    if (selection?.kind !== 'ifc' || !viewer.current) return
    await toggleItems(await viewer.current.localIdsOf(selection.guids), false)
    setSelection(null)
  }, [selection, toggleItems])

  /** "Increase size": the duct 1 m bigger again, from IfcOpenShell on the server. */
  const growSelected = useCallback(
    async (guid: string) => {
      if (!info || growing) return
      setGrowing(true)
      try {
        const r = await growDuct(info.id, guid, (grown.get(guid)?.steps ?? 0) + 1)
        await viewer.current?.setGrown(guid, r.verts, r.faces)
        setGrown((m) => new Map(m).set(guid, r))
      } catch (e) {
        setStatus({ text: `Could not resize the duct: ${(e as Error).message}`, error: true })
      }
      setGrowing(false)
    },
    [info, grown, growing],
  )

  const editEquipment = useCallback((id: string, patch: Partial<Equipment>) => {
    setEquipment((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  }, [])

  const deleteEquipment = useCallback((id: string | string[]) => {
    const gone = new Set(Array.isArray(id) ? id : [id])
    setEquipment((list) => list.filter((e) => !gone.has(e.id)))
    setSelection(null)
  }, [])

  const deleteDucts = useCallback((ids: string[]) => {
    setDucts((list) => list.filter((d) => !ids.includes(d.id)))
    setSelection(null)
  }, [])

  const selectedIds = selection?.kind === 'equipment' ? selection.ids : []

  /** Adds copies of `items`, `times` group-widths (plus a PASTE_STEP gap) east, so they never
   *  land on the originals, with fresh names; selects the copies. */
  const addCopies = (items: Equipment[], times: number) => {
    if (!items.length) return
    const west = Math.min(...items.map((e) => e.at.x - e.size.w / 2))
    const east = Math.max(...items.map((e) => e.at.x + e.size.w / 2))
    // Right beside the originals; any that land in a wall show red, to be dragged clear.
    const step = times * (east - west + PASTE_STEP)
    const ids = items.map(() => crypto.randomUUID())
    setEquipment((list) => {
      const copies: Equipment[] = []
      items.forEach((e, i) =>
        copies.push({ ...e, id: ids[i], name: nextName(e.kind, [...list, ...copies]), at: { ...e.at, x: e.at.x + step } }),
      )
      return [...list, ...copies]
    })
    setSelection({ kind: 'equipment', ids })
  }

  const selectedItems = () => equipment.filter((e) => selectedIds.includes(e.id))


  const toggleTheme = useCallback(() => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    localStorage.setItem(THEME_KEY, next)
    setTheme(next)
  }, [])

  // ── Keyboard ────────────────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      const mod = e.ctrlKey || e.metaKey
      if (mod && key === 's') {
        e.preventDefault() // the browser's save page
        return void saveProject(e.shiftKey)
      }
      const t = e.target as HTMLElement
      if (t.closest('input, select, textarea')) return
      if (mod && !e.altKey) {
        if (key === 'a' && equipment.length) {
          e.preventDefault()
          setSelection({ kind: 'equipment', ids: equipment.map((x) => x.id) })
        } else if (key === 'c' && selectedIds.length) {
          clipboard.current = { items: selectedItems(), pastes: 0 }
        } else if (key === 'x' && selectedIds.length) {
          clipboard.current = { items: selectedItems(), pastes: -1 } // pasted back in place first
          deleteEquipment(selectedIds)
        } else if (key === 'v' && clipboard.current) {
          e.preventDefault()
          const c = clipboard.current
          c.pastes++
          addCopies(c.items, c.pastes)
        } else if (key === 'd' && selectedIds.length) {
          e.preventDefault() // the browser's bookmark
          addCopies(selectedItems(), 1)
        }
        return
      }
      if (e.altKey) return
      if (key === 'f3') {
        e.preventDefault() // the browser's find
        setSnap((on) => !on)
      } else if (key === 'f8') {
        e.preventDefault()
        setOrtho((on) => !on)
      } else if (ducting && key === 'enter') {
        viewer.current?.finishDuct()
      } else if (ducting && key === 'backspace') {
        // The last point of the run being drawn, else the last run.
        if (!viewer.current?.undoDuctPoint()) setDucts((list) => list.slice(0, -1))
      } else if (key === 'escape') {
        if (tool !== 'select') setTool('select')
        else setSelection(null)
      } else if ((key === 'delete' || key === 'backspace') && selection?.kind === 'duct') {
        deleteDucts(selection.ids)
      } else if ((key === 'delete' || key === 'backspace') && selectedIds.length) {
        deleteEquipment(selectedIds)
      } else if (key === 'v') chooseTool('select')
      else if (key === 'd') chooseTool('diffuser')
      else if (key === 'a') chooseTool('ahu')
      else if (key === 'o' && isDevCanvas) chooseTool('obstacle')
      else if (key === 'r') chooseTool('duct')
      else if (key === 'm') chooseTool('measure')
      else if (key === 'f' && hasModel) void viewer.current?.fit()
      else if (key === 'h') void hideSelection()
      else if (key === '3' && hasModel) void switchView('3d')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // ── Layout ──────────────────────────────────────────────────────────────────
  const storeyName = (guid: string) => storeys.find((s) => s.guid === guid)?.name ?? 'Not in this model'
  const warnings = warningsFor(equipment, clashing, unlinkedDiffusers(equipment, ducts), storeyName)
  const focusStorey = storeys.find((s) => s.guid === focus)
  const planStorey = view === '3d' ? undefined : focusStorey
  const tooHigh =
    placing === 'diffuser' && planStorey && inputs.ceilingHeight + DIFFUSER_DEPTH > planStorey.height
      ? ` The ceiling height (${inputs.ceilingHeight} m) does not fit this storey (${planStorey.height.toFixed(2)} m to the next floor): lower it in User inputs.`
      : ''
  const hint = placing
    ? planStorey
      ? `Placing ${placing === 'diffuser' ? 'diffusers' : placing === 'ahu' ? 'an AHU' : 'obstacles (size in User inputs)'}: click to place.${preview === 'clash' ? ' Something is in the way here: it will show red.' : ''} Esc to stop.${tooHigh}`
      : 'Placing works in the 2D views of a storey. Pick a storey and a side on the right.'
    : tool === 'measure'
      ? planStorey
        ? measure
          ? `${measure.live ? 'Measuring' : 'Measured'}: ${fmtMeasure(measure)}.${measure.live ? ' Click the second point.' : ' Click to measure again.'} Esc to stop.`
          : 'Measure: click two points. Esc to stop.'
        : 'Measuring works in the 2D views of a storey. Pick a storey and a side on the right.'
    : ducting
      ? view === '3d'
        ? 'Ducting works in the 2D views (plans and sides). Pick a storey and a side on the right.'
        : ductState.drawing
          ? ductState.snap === 'connect'
            ? 'Click to connect to this duct: that ends the run.'
            : `Click for each bend; finish on a duct to connect, or double-click / Enter. Ortho (F8) ${ortho ? 'on' : 'off'}. Backspace undoes, Esc stops.`
          : ductState.snap === 'start'
            ? 'Click to start a duct run here.'
            : "Ducting: move onto an AHU's supply spigot (the blue disc) or any duct; a green ring shows where a run can start."
      : null

  // Shows or hides a side panel; hidden, it is a strip of its sections' icons.
  const sideToggle = (side: 'left' | 'right') => {
    const key = side === 'left' ? 'leftOpen' : 'rightOpen'
    const open = panels[key]
    const label = `${open ? 'Hide' : 'Show'} the ${side} panel`
    return (
      <button className="icon side-toggle" title={label} aria-label={label} aria-expanded={open} onClick={() => setPanels((p) => ({ ...p, [key]: !open }))}>
        <PanelIcon side={side} />
      </button>
    )
  }
  /** The last of an item, if not 0, shows as a count badge: there is something to look at in there. */
  const rail = (side: 'left' | 'right', items: [string, React.JSX.Element, (() => void)?, number?][]) => (
    <div className="rail">
      {sideToggle(side)}
      {items.map(([title, icon, then, count]) => (
        <button
          key={title}
          className="icon tool"
          title={title}
          aria-label={title}
          onClick={() => {
            setPanels((p) => ({ ...p, [side === 'left' ? 'leftOpen' : 'rightOpen']: true }))
            then?.()
          }}
        >
          {icon}
          {!!count && (
            <span className="badge" aria-hidden>
              {count > 99 ? '99+' : count}
            </span>
          )}
        </button>
      ))}
    </div>
  )
  const RAIL = 37 // a collapsed panel: 36px of icons and its hairline

  return (
    <div
      className="app"
      style={{
        gridTemplateColumns: `${panels.leftOpen ? panels.left : RAIL}px minmax(0, 1fr) ${panels.rightOpen ? panels.right : RAIL}px`,
      }}
    >
      <aside className="left" style={{ '--side-w': `${panels.leftOpen ? panels.left : RAIL}px` } as React.CSSProperties}>
        {panels.leftOpen ? (
          <>
            <div className="side-head">{sideToggle('left')}</div>
            <div className="side-section" style={{ height: panels.statsH }}>
              <SystemStats info={info} equipment={equipment} storey={focusStorey?.name ?? null} />
            </div>
            <RowSplitter height={panels.statsH} grows="above" reset={STATS_H} onHeight={(statsH) => setPanels((p) => ({ ...p, statsH }))} />
            <div className="tabs" role="tablist" aria-label="Model">
              {(['tree', 'layers'] as const).map((t) => (
                <button key={t} role="tab" aria-selected={panels.leftTab === t} onClick={() => setPanels((p) => ({ ...p, leftTab: t }))}>
                  {t === 'tree' ? 'Tree' : 'Layers'}
                </button>
              ))}
            </div>
            <div className="tab-body" role="tabpanel">
              {panels.leftTab === 'tree' ? (
                <ModelTree
                  storeys={storeys}
                  tree={tree}
                  equipment={equipment}
                  ducts={ducts}
                  hiddenDesign={hiddenDesign}
                  onDesign={toggleDesign}
                  hiddenClasses={hidden}
                  hiddenItems={hiddenItems}
                  focus={focus}
                  selection={selection}
                  disabled={!hasModel || busy}
                  onItems={toggleItems}
                  onSelect={setSelection}
                  onStorey={openStorey}
                  onAllStoreys={showAllStoreys}
                />
              ) : (
                <LayersPanel info={info} storey={focusStorey ?? null} hidden={hidden} onToggle={toggleLayers} />
              )}
            </div>
            <Splitter side="left" width={panels.left} onWidth={(left) => setPanels((p) => ({ ...p, left }))} />
          </>
        ) : (
          rail('left', [
            ['System', <StatsIcon />],
            ['Tree', <TreeIcon />, () => setPanels((p) => ({ ...p, leftTab: 'tree' }))],
            ['Layers', <LayersIcon />, () => setPanels((p) => ({ ...p, leftTab: 'layers' }))],
          ])
        )}
      </aside>
      <main className="workspace" data-placing={placing ? preview ?? 'none' : undefined} data-measuring={tool === 'measure' || undefined}>
        <div ref={workspace} className="viewport" />
        <Toolbar
          hasModel={hasModel}
          busy={busy}
          title={project?.name ?? (isDevCanvas ? 'Dev canvas' : 'Duct Design')}
          project={project && { dirty, savedAt: project.savedAt }}
          onSave={(as) => void saveProject(as)}
          onBack={closeProject}
          onRename={renameProject}
          onExport={exportIfc}
          theme={theme}
          onTheme={toggleTheme}
        />
        <ToolPalette tool={tool} disabled={!hasModel} onTool={chooseTool} snap={snap} onSnap={() => setSnap(!snap)} ortho={ortho} onOrtho={() => setOrtho(!ortho)} obstacles={isDevCanvas} />
        <ViewButtons view={view} focus={focus} disabled={!hasModel || busy} onView={switchView} onFit={() => void viewer.current?.fit()} />
        {!hasModel && !busy && (
          <StartScreen
            onNew={(name, ifc) => void newProject(name, ifc).catch(fail('Could not start the project'))}
            onOpenFile={() => void openProjectFile().catch(openFailed)}
            onContinue={(p) => void continueProject(p).catch(fail(`Could not open ${p.name}`))}
            onDevCanvas={() => void devCanvas().then(importIfc, fail('Could not open the dev canvas'))}
            theme={theme}
            onTheme={toggleTheme}
          />
        )}
        {(status || hint) && (
          <div className={`status${status?.error ? ' error' : ''}`} role="status">
            {status?.text ?? hint}
            {status?.error && (
              <button className="link" onClick={() => setStatus(null)}>
                Dismiss
              </button>
            )}
          </div>
        )}
        <ControlsHelp open={helpOpen} onOpen={setHelpOpen} />
        <UserInputs open={inputsOpen} onOpen={setInputsOpen} inputs={inputs} onChange={setInputs} />
      </main>
      <aside className="right" style={{ '--side-w': `${panels.rightOpen ? panels.right : RAIL}px` } as React.CSSProperties}>
        {panels.rightOpen ? (
          <>
            <Splitter side="right" width={panels.right} onWidth={(right) => setPanels((p) => ({ ...p, right }))} />
            <div className="side-head">{sideToggle('right')}</div>
            <PropertiesPanel
              selection={selection}
              modelId={info?.id ?? null}
              equipment={equipment}
              terminals={info?.terminals ?? []}
              grown={grown}
              growing={growing}
              onGrow={growSelected}
              storeyName={storeyName}
              onEdit={editEquipment}
              onDelete={deleteEquipment}
              ducts={ducts}
              onDeleteDucts={deleteDucts}
            />
            <RowSplitter height={panels.warningsH} grows="below" reset={WARNINGS_H} onHeight={(warningsH) => setPanels((p) => ({ ...p, warningsH }))} />
            <div className="side-section" style={{ height: panels.warningsH }}>
              <WarningsPanel warnings={warnings} onPick={(id) => setSelection({ kind: 'equipment', ids: [id] })} />
            </div>
          </>
        ) : (
          rail('right', [
            ['Properties', <InfoIcon />],
            [`Warnings${warnings.length ? ` (${warnings.length})` : ''}`, <WarningIcon />, undefined, warnings.length],
          ])
        )}
      </aside>
    </div>
  )
}
