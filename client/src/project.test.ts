import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { ago, pack, pills, unpack, type ProjectMeta } from './project'
import type { Duct, Equipment } from './types'
import { DEFAULT_INPUTS } from './types'

const p: ProjectMeta = { id: 'x', name: 'Block A', ifcName: 'a.ifc', created: 1, modified: 2, design: { equipment: [], ducts: [], inputs: DEFAULT_INPUTS } }

describe('.rdd files', () => {
  it('round-trip the design and the IFC', async () => {
    const { meta, ifc } = await unpack(await pack(p, new Blob(['ISO-10303-21;'])))
    expect(meta).toEqual({ name: 'Block A', ifcName: 'a.ifc', created: 1, modified: 2, design: p.design })
    expect(await ifc.text()).toBe('ISO-10303-21;')
  })

  it('refuse other files and newer versions', async () => {
    await expect(unpack(new Blob(['not a zip']))).rejects.toThrow('not a Duct Design project')
    const newer = zipSync({ 'manifest.json': strToU8(JSON.stringify({ format: 'rdd', version: 99 })) })
    await expect(unpack(new Blob([newer as Uint8Array<ArrayBuffer>]))).rejects.toThrow('newer')
  })
})

describe('launcher rows', () => {
  it('pills: to do when empty, done with ✓ once placed', () => {
    expect(pills(p)).toEqual([
      { text: 'No diffusers', done: false },
      { text: 'Place AHU', done: false },
      { text: '0 runs', done: false },
    ])
    const eq = (kind: string) => ({ kind }) as Equipment
    const full = { ...p, design: { ...p.design, equipment: [eq('diffuser'), eq('diffuser'), eq('ahu')], ducts: [{} as Duct] } }
    expect(pills(full).map((x) => x.text)).toEqual(['✓ 2 diffusers', '✓ 1 AHU', '✓ 1 run'])
  })

  it('ago', () => {
    const now = 1_000_000_000_000
    expect(ago(now - 20_000, now)).toBe('just now')
    expect(ago(now - 5 * 60_000, now)).toBe('5 min ago')
    expect(ago(now - 26 * 3_600_000, now)).toBe('yesterday')
    expect(ago(now - 3 * 86_400_000, now)).toBe('3 days ago')
  })
})
