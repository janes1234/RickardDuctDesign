import { describe, expect, it } from 'vitest'
import { nextBranch, numberBranches, sectionLengths } from './branches'
import type { Duct } from './types'

const d = (id: string, branch?: number): Duct => ({ id, storeyGuid: 's', points: [{ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }, { x: 3, y: 4, z: 2 }], branch: branch as number })

describe('branches', () => {
  it('numbers new branches after the highest, keeping gaps from deletes', () => {
    expect(nextBranch([])).toBe(1)
    expect(nextBranch([d('a', 1), d('c', 3)])).toBe(4)
  })
  it('numbers old unnumbered branches after the numbered ones, in order', () => {
    expect(numberBranches([d('a'), d('b', 2), d('c')]).map((x) => x.branch)).toEqual([3, 2, 4])
  })
  it('measures each section', () => {
    expect(sectionLengths(d('a', 1))).toEqual([5, 2])
  })
})
