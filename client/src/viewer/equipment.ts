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

export class EquipmentLayer {
  readonly group = new THREE.Group()
  readonly preview: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>
  private readonly previewEdges: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>
  private meshes = new Map<string, THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>>()
  private hiddenKinds = new Set<Equipment['kind']>()
  private selected = new Set<string>()
  /** Only this storey's equipment shows; null: every storey's. */
  private storey: string | null = null

  constructor() {
    this.group.name = 'equipment'
    this.preview = new THREE.Mesh(
      boxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthTest: false }),
    )
    this.previewEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(this.preview.geometry),
      new THREE.LineBasicMaterial({ depthTest: false }),
    )
    this.preview.add(this.previewEdges)
    this.preview.renderOrder = 10
    this.previewEdges.renderOrder = 11
    this.preview.visible = false
    this.group.add(this.preview)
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

  /** Colours from the theme: diffusers light, AHUs darker, the selected ones in accent. */
  restyle() {
    const ink = token('--ink')
    for (const [id, mesh] of this.meshes) {
      const kind = mesh.userData.kind as Equipment['kind']
      const fill = this.selected.has(id) ? token('--accent') : kind === 'diffuser' ? token('--surface') : token('--rule')
      mesh.material.color.copy(fill)
      ;(mesh.children[0] as THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>).material.color.copy(ink)
    }
  }

  /** The placed equipment under a ray, nearest first. */
  hit(ray: THREE.Raycaster) {
    const visible = [...this.meshes.values()].filter((m) => m.visible)
    const [hit] = ray.intersectObjects(visible, false)
    return hit ? { id: hit.object.userData.equipmentId as string, distance: hit.distance } : null
  }

  /** Boxes of the placed equipment, to test new placements against. */
  boxes(): THREE.Box3[] {
    return [...this.meshes.values()].map((m) => new THREE.Box3().setFromObject(m, true))
  }

  /** Moves and sizes the preview; blue when clear, red when it clashes. */
  showPreview(at: THREE.Vector3, size: Equipment['size'], clear: boolean) {
    this.preview.visible = true
    this.preview.position.copy(at)
    this.preview.scale.set(size.w, size.h, size.d)
    const colour = clear ? token('--accent') : token('--redline')
    this.preview.material.color.copy(colour)
    this.previewEdges.material.color.copy(colour)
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
