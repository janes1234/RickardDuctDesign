// User projects: a .rdd file on the user's PC (the real record) and a copy in the browser's
// IndexedDB to pick up where they left off.
//
//   project.rdd (zip)   manifest.json  { format: "rdd", version, name, ifcName, created, modified }
//                       design.json    equipment, ducts, inputs
//                       model.ifc      the IFC as picked
import { strFromU8, strToU8, unzip, zip } from 'fflate'
import type { Duct, Equipment, Inputs } from './types'

const FORMAT = 'rdd'
const VERSION = 1

export interface Design {
  equipment: Equipment[]
  ducts: Duct[]
  inputs: Inputs
}

/** A project as kept in the browser. The IFC is stored apart (it never changes). */
export interface ProjectMeta {
  id: string
  name: string
  ifcName: string
  created: number
  modified: number
  design: Design
  /** The .rdd last saved to or opened from, so Save writes back to it (Chromium). */
  handle?: FileSystemFileHandle
  /** The design as JSON when last saved to or opened from that file: unlike now → unsaved changes. */
  savedDesign?: string
  /** When it was last saved to (or opened from) that file. */
  savedAt?: number
}

// ── For the launcher ───────────────────────────────────────────────────────

export const ago = (t: number, now = Date.now()) => {
  const m = Math.round((now - t) / 60_000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 60 * 24) return `${Math.round(m / 60)} h ago`
  const d = Math.round(m / 60 / 24)
  if (d === 1) return 'yesterday'
  if (d < 7) return `${d} days ago`
  return new Date(t).toLocaleDateString()
}

/** What is done and what is left, from the project's own data. `done: false` → to do. */
export function pills(p: ProjectMeta): { text: string; done: boolean }[] {
  const n = (k: string) => p.design.equipment.filter((e) => e.kind === k).length
  const diffusers = n('diffuser')
  const ahus = n('ahu')
  const runs = p.design.ducts.length
  // No balance / static pressure result is stored yet, so no "Unbalanced" pill.
  return [
    diffusers ? { text: `✓ ${diffusers} diffuser${diffusers > 1 ? 's' : ''}`, done: true } : { text: 'No diffusers', done: false },
    ahus ? { text: `✓ ${ahus} AHU`, done: true } : { text: 'Place AHU', done: false },
    runs ? { text: `✓ ${runs} run${runs > 1 ? 's' : ''}`, done: true } : { text: '0 runs', done: false },
  ]
}

// ── IndexedDB ────────────────────────────────────────────────────────────────

let db: Promise<IDBDatabase> | null = null
function open() {
  db ??= new Promise((resolve, reject) => {
    // Not 'duct-design': an earlier prototype left a database by that name with other stores.
    const r = indexedDB.open('duct-design-projects', 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('projects', { keyPath: 'id' })
      r.result.createObjectStore('ifc')
    }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  return db
}

async function tx<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const s = (await open()).transaction(store, mode).objectStore(store)
  return new Promise((resolve, reject) => {
    const r = run(s)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

/** Projects in the browser, the last edited first. */
export async function recentProjects(): Promise<ProjectMeta[]> {
  const all = await tx<ProjectMeta[]>('projects', 'readonly', (s) => s.getAll())
  return all.sort((a, b) => b.modified - a.modified)
}

export const putProject = (p: ProjectMeta) => tx('projects', 'readwrite', (s) => s.put(p))
export const putIfc = (id: string, ifc: Blob) => tx('ifc', 'readwrite', (s) => s.put(ifc, id))
export const getIfc = (id: string) => tx<Blob | undefined>('ifc', 'readonly', (s) => s.get(id))

export async function forgetProject(id: string) {
  await tx('projects', 'readwrite', (s) => s.delete(id))
  await tx('ifc', 'readwrite', (s) => s.delete(id))
}

// ── The .rdd file ────────────────────────────────────────────────────────────

const zipAsync = (files: Parameters<typeof zip>[0]) =>
  new Promise<Uint8Array>((res, rej) => zip(files, (e, d) => (e ? rej(e) : res(d))))
const unzipAsync = (data: Uint8Array) =>
  new Promise<Record<string, Uint8Array>>((res, rej) => unzip(data, (e, d) => (e ? rej(e) : res(d))))

export async function pack(p: ProjectMeta, ifc: Blob): Promise<Blob> {
  const manifest = { format: FORMAT, version: VERSION, name: p.name, ifcName: p.ifcName, created: p.created, modified: p.modified }
  const data = await zipAsync({
    'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
    'design.json': strToU8(JSON.stringify(p.design)),
    'model.ifc': new Uint8Array(await ifc.arrayBuffer()),
  })
  return new Blob([data as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
}

/** Reads a .rdd; throws a message the user can act on if it is not one. */
export async function unpack(file: Blob): Promise<{ meta: Omit<ProjectMeta, 'id'>; ifc: Blob }> {
  let files: Record<string, Uint8Array>
  try {
    files = await unzipAsync(new Uint8Array(await file.arrayBuffer()))
  } catch {
    throw new Error('This is not a Duct Design project file.')
  }
  const json = (name: string) => {
    if (!files[name]) throw new Error(`The project file has no ${name}.`)
    return JSON.parse(strFromU8(files[name]))
  }
  const m = json('manifest.json')
  if (m.format !== FORMAT) throw new Error('This is not a Duct Design project file.')
  if (typeof m.version !== 'number' || m.version > VERSION) throw new Error('This project was saved by a newer Duct Design. Update the app to open it.')
  const d = json('design.json')
  if (!files['model.ifc']) throw new Error('The project file has no model.ifc.')
  const design: Design = {
    equipment: Array.isArray(d.equipment) ? d.equipment : [],
    ducts: Array.isArray(d.ducts) ? d.ducts : [],
    inputs: d.inputs,
  }
  return {
    meta: { name: String(m.name ?? 'Untitled'), ifcName: String(m.ifcName ?? 'model.ifc'), created: m.created ?? Date.now(), modified: m.modified ?? Date.now(), design },
    ifc: new Blob([files['model.ifc'] as Uint8Array<ArrayBuffer>]),
  }
}

// ── Files on the PC (File System Access API: Chromium only) ──────────────────

export const canSaveFiles = typeof window !== 'undefined' && 'showSaveFilePicker' in window
const TYPES = [{ description: 'Duct Design project', accept: { 'application/zip': ['.rdd'] } }]

/** Writes the project to its file, asking where first if it has none (or `as`). The handle written to. */
export async function saveToFile(p: ProjectMeta, ifc: Blob, as = false): Promise<FileSystemFileHandle> {
  let handle = as ? undefined : p.handle
  if (handle && (await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') handle = undefined
  handle ??= await window.showSaveFilePicker({ suggestedName: `${p.name}.rdd`, types: TYPES })
  const w = await handle.createWritable()
  await w.write(await pack(p, ifc))
  await w.close()
  return handle
}

export async function pickProjectFile(): Promise<{ file: File; handle: FileSystemFileHandle }> {
  const [handle] = await window.showOpenFilePicker({ types: TYPES })
  return { file: await handle.getFile(), handle }
}

// Not yet in TypeScript's DOM types.
declare global {
  interface Window {
    showSaveFilePicker(o: { suggestedName?: string; types?: typeof TYPES }): Promise<FileSystemFileHandle>
    showOpenFilePicker(o: { types?: typeof TYPES }): Promise<FileSystemFileHandle[]>
  }
  interface FileSystemHandle {
    requestPermission(o: { mode: 'read' | 'readwrite' }): Promise<PermissionState>
  }
}
