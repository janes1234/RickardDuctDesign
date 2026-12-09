// Calls to the IfcOpenShell server (server/app/main.py). In development Vite forwards
// /api to it (vite.config.ts).
import type { ElementData, GrowResult, ModelInfo } from './types'

const NOT_RUNNING = 'The IFC server is not running. Start it: see server/README.md.'

/** The response if OK; else an Error with the server's message (FastAPI's `detail`). */
async function check(r: Response) {
  if (r.ok) return r
  let detail: unknown
  try {
    detail = (await r.json())?.detail
  } catch {
    /* not JSON: the dev proxy answers like this when the server is down */
  }
  if (detail === undefined && r.status >= 500) throw new Error(NOT_RUNNING)
  throw new Error(typeof detail === 'string' ? detail : `${r.status} ${r.statusText}`)
}

/** Sends the IFC to the server, which reads its storeys and layers. */
export async function uploadModel(file: File): Promise<ModelInfo> {
  const form = new FormData()
  form.append('file', file)
  const r = await fetch('api/models', { method: 'POST', body: form }).catch(() => {
    throw new Error(NOT_RUNNING)
  })
  return (await check(r)).json()
}

export async function getElement(modelId: string, guid: string): Promise<ElementData> {
  const r = await fetch(`api/models/${modelId}/elements/${encodeURIComponent(guid)}`)
  return (await check(r)).json()
}

/** The duct `guid`, `steps` × 1 m bigger: worked out on the server, which keeps nothing. */
export async function growDuct(modelId: string, guid: string, steps: number): Promise<GrowResult> {
  const r = await fetch(`api/models/${modelId}/elements/${encodeURIComponent(guid)}/grow`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ steps }),
  })
  return (await check(r)).json()
}

/** Equipment in IFC world coordinates (metres, Z up), as the server's export takes it. */
export interface ExportItem {
  kind: 'diffuser' | 'ahu'
  name: string
  storeyGuid: string
  x: number
  y: number
  z: number
  width: number
  depth: number
  height: number
  airflowLps: number | null
}

/** The model with the equipment written in, as an IFC file. */
export async function exportModel(modelId: string, equipment: ExportItem[]): Promise<Blob> {
  const r = await fetch(`api/models/${modelId}/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ equipment }),
  })
  return (await check(r)).blob()
}
