// Diffusers and AHUs in the scene: plain three.js boxes, kept apart from the IFC model
// (fragments). Also the placement preview and its clash test.
import * as THREE from 'three'
import type { Equipment } from '../types'
import { token } from './theme'

/** Boxes touching by less than this (m) do not clash: a unit standing on a slab. */
const TOUCH = 0.01

/** A box whose origin is the centre of its underside. */
function boxGeometry(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d)
  g.translate(0, h / 2, 0)
  return g
}

/** A thin accent line drawn over everything: the measure line. */
function overlayLines() {
  const l = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ depthTest: false }))
  l.renderOrder = 12
  l.frustumCulled = false
  l.visible = false
  return l
}

/** Shows `l` as segments between point pairs; none: hides it. */
function setLines(l: ReturnType<typeof overlayLines>, pairs: THREE.Vector3[]) {
  l.visible = pairs.length > 0
  if (!l.visible) return
  l.geometry.dispose()
  l.geometry = new THREE.BufferGeometry().setFromPoints(pairs)
  l.material.color.copy(token('--accent'))
}

/** Light fills: HVAC (blue, AHUs a shade deeper), selected (green) and clashing (red): the
 *  theme's colour faded into the surface, so they suit light and dark. Borders are the full colour. */
const TINT = 0.55 // mixed in linear light, so it looks paler than the number suggests
export const hvacTint = (kind: Equipment['kind'] | 'duct' = 'duct') => token('--surface').lerp(token('--accent'), kind === 'ahu' ? 0.5 : 0.3)
// A bright green (the theme's --stamp is a dark ink green, which made the fill murky).
export const selectTint = () => token('--surface').lerp(new THREE.Color('#5fd06f'), 0.55)
const clashTint = (selected = false) => token('--surface').lerp(token('--redline'), selected ? 0.85 : TINT)

const edgesOf = (mesh: THREE.Mesh) => (mesh.children[0] as THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>).material

export class EquipmentLayer {
  readonly group = new THREE.Group()
  private readonly measure = overlayLines()
  readonly preview: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>
  /** Dashed: not placed yet. Rebuilt (not scaled) per size, so dashes stay even on every side. */
  private readonly previewEdges: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineDashedMaterial>
  private previewSize = ''
  private meshes = new Map<string, THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>>()
  private hiddenKinds = new Set<Equipment['kind']>()
  /** Ids of the selected items (a drag on one moves them all). */
  selected = new Set<string>()
  /** Placed items that run into the model or each other: drawn light red until moved clear. */
  private clashing = new Set<string>()
  /** Items being dragged, and whether where they are now is clear. */
  private moving: { ids: string[]; clear: boolean } | null = null
  /** Only this storey's equipment shows; null: every storey's. */
  private storey: string | null = null

  constructor() {
    this.group.name = 'equipment'
    this.preview = new THREE.Mesh(
      boxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, opacity: 0.5 }),
    )
    this.previewEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(this.preview.geometry),
      new THREE.LineDashedMaterial({ depthTest: false, dashSize: 0.06, gapSize: 0.04 }),
    )
    this.preview.add(this.previewEdges)
    this.preview.renderOrder = 10
    this.previewEdges.renderOrder = 11
    this.preview.visible = false
    this.group.add(this.preview, this.measure)
  }

  /** Makes the scene match `list` (a handful of boxes: rebuilt from scratch). */
  sync(list: Equipment[]) {
    for (const mesh of this.meshes.values()) {
      this.group.remove(mesh)
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    this.meshes.clear()
    for (const e of list) {
      const geometry = boxGeometry(e.size.w, e.size.h, e.size.d)
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial())
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial())
      mesh.add(edges)
      mesh.position.set(e.at.x, e.at.y, e.at.z)
      mesh.userData = { equipmentId: e.id, kind: e.kind, storeyGuid: e.storeyGuid }
      this.meshes.set(e.id, mesh)
      this.group.add(mesh)
    }
    this.updateVisible()
    this.restyle()
  }

  setStorey(guid: string | null) {
    this.storey = guid
    this.updateVisible()
  }

  private updateVisible() {
    for (const mesh of this.meshes.values()) {
      const { kind, storeyGuid } = mesh.userData as { kind: Equipment['kind']; storeyGuid: string }
      mesh.visible = !this.hiddenKinds.has(kind) && (this.storey === null || storeyGuid === this.storey)
    }
  }

  setKindVisible(kind: Equipment['kind'], visible: boolean) {
    if (visible) this.hiddenKinds.delete(kind)
    else this.hiddenKinds.add(kind)
    this.updateVisible()
  }

  select(ids: string[]) {
    this.selected = new Set(ids)
    this.restyle()
  }

  /** Colours from the theme: diffusers light, AHUs darker; selected ones show by a light
   *  green tint and a green outline, never a solid fill. */
  restyle() {
    for (const [id, mesh] of this.meshes) {
      const kind = mesh.userData.kind as Equipment['kind']
      const on = this.selected.has(id)
      const clash = this.moving?.ids.includes(id) ? !this.moving.clear : this.clashing.has(id)
      mesh.material.color.copy(clash ? clashTint(on) : on ? selectTint() : hvacTint(kind))
      edgesOf(mesh).color.copy(clash ? token('--redline') : on ? token('--stamp') : token('--accent'))
    }
  }

  setClashing(ids: string[]) {
    this.clashing = new Set(ids)
    this.restyle()
  }

  /** Ids of every placed item. */
  ids() {
    return [...this.meshes.keys()]
  }

  /** The placed equipment under a ray, nearest first. */
  hit(ray: THREE.Raycaster) {
    const visible = [...this.meshes.values()].filter((m) => m.visible)
    const [hit] = ray.intersectObjects(visible, false)
    return hit ? { id: hit.object.userData.equipmentId as string, distance: hit.distance } : null
  }

  /** A placed item's underside centre and size, to move it. */
  get(id: string) {
    const m = this.meshes.get(id)
    if (!m) return null
    const { width: w, height: h, depth: d } = m.geometry.parameters
    return { at: m.position.clone(), size: { w, h, d } }
  }

  /** Underside centres of the items on show, but for `except`: what snapping lines up with. */
  centres(except: string[] = []): THREE.Vector3[] {
    return [...this.meshes].filter(([id, m]) => m.visible && !except.includes(id)).map(([, m]) => m.position)
  }

  /** The measure line from `a` to `b`; null: none. */
  showMeasure(a: THREE.Vector3 | null, b?: THREE.Vector3) {
    setLines(this.measure, a && b ? [a, b] : [])
  }

  /** Boxes of the placed equipment, to test new placements against; `except`: the ones being moved. */
  boxes(except: string[] = []): THREE.Box3[] {
    return [...this.meshes]
      .filter(([id]) => !except.includes(id))
      .map(([, m]) => new THREE.Box3().setFromObject(m, true))
  }

  /** Moves and sizes the preview: a see-through, dashed placed item; light red when it clashes. */
  showPreview(at: THREE.Vector3, size: Equipment['size'], clear: boolean, kind: Equipment['kind'] = 'diffuser') {
    const key = `${size.w},${size.h},${size.d}`
    if (key !== this.previewSize) {
      this.previewSize = key
      this.preview.geometry.dispose()
      this.preview.geometry = boxGeometry(size.w, size.h, size.d)
      this.previewEdges.geometry.dispose()
      this.previewEdges.geometry = new THREE.EdgesGeometry(this.preview.geometry)
      this.previewEdges.computeLineDistances()
    }
    this.preview.visible = true
    this.preview.position.copy(at)
    this.preview.material.color.copy(clear ? hvacTint(kind) : clashTint())
    this.previewEdges.material.color.copy(clear ? token('--accent') : token('--redline'))
  }

  /** Draws the items in `from` (id → underside centre) moved by `delta`, looking as they do
   *  when placed, light red when they clash; a null delta puts them back as they were. */
  dragTo(from: Map<string, THREE.Vector3>, delta: THREE.Vector3 | null, clear = true) {
    for (const [id, at] of from) this.meshes.get(id)?.position.copy(at).add(delta ?? new THREE.Vector3())
    this.moving = delta ? { ids: [...from.keys()], clear } : null
    this.restyle()
  }

  hidePreview() {
    this.preview.visible = false
  }
}

/** True if a box of `size` with its underside centred at `at` overlaps none of `obstacles`. */
export function isClear(at: THREE.Vector3, size: Equipment['size'], obstacles: THREE.Box3[]) {
  const box = new THREE.Box3(
    new THREE.Vector3(at.x - size.w / 2 + TOUCH, at.y + TOUCH, at.z - size.d / 2 + TOUCH),
    new THREE.Vector3(at.x + size.w / 2 - TOUCH, at.y + size.h - TOUCH, at.z + size.d / 2 - TOUCH),
  )
  return !obstacles.some((o) => o.intersectsBox(box))
}

/** Lines `at` up with the nearest of `targets` on each of `axes` the view shows, that is across
 *  `normal`, when within `tol`. Moves `at` in place. */
export function snapAlign(
  at: THREE.Vector3,
  targets: THREE.Vector3[],
  normal: THREE.Vector3,
  tol: number,
  axes: ('x' | 'y' | 'z')[] = ['x', 'z'],
) {
  for (const a of axes) {
    if (Math.abs(normal[a]) > 0.1) continue // the view's depth axis: not the cursor's
    let best: THREE.Vector3 | null = null
    for (const t of targets) if (Math.abs(t[a] - at[a]) <= tol && (!best || Math.abs(t[a] - at[a]) < Math.abs(best[a] - at[a]))) best = t
    if (best) at[a] = best[a]
  }
}
