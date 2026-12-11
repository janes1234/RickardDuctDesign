// Duct runs are branches, numbered 1, 2, 3… in the order drawn; a number is kept when others are
// deleted. Each straight of a branch is a section: branch 2's are 2.1, 2.2… from its start.
import type { Duct } from './types'

/** The number the next branch drawn takes. */
export const nextBranch = (ducts: Duct[]) => Math.max(0, ...ducts.map((d) => d.branch ?? 0)) + 1

/** Numbers any branch without one (saved before branches had numbers), after the numbered ones. */
export function numberBranches(ducts: Duct[]): Duct[] {
  let next = nextBranch(ducts)
  return ducts.map((d) => (d.branch ? d : { ...d, branch: next++ }))
}

/** The key that hides one section: the branch's id and the section's index. */
export const sectionKey = (d: Duct, i: number) => `${d.id}:${i}`

/** Each section's length, metres. */
export const sectionLengths = (d: Duct) =>
  d.points.slice(1).map((b, i) => Math.hypot(b.x - d.points[i].x, b.y - d.points[i].y, b.z - d.points[i].z))
