// Diffusers and AHUs in the scene: plain three.js boxes, kept apart from the IFC model
// (fragments). Also the placement preview and its clash test, the user's duct runs, the flex
// from each diffuser to the nearest duct, and a warning over diffusers with none in reach.
import * as THREE from 'three'
import type { Duct, Equipment } from '../types'
import { token } from './theme'

/** Boxes touching by less than this (m) do not clash: a unit standing on a slab. */
const TOUCH = 0.01
/** Longest flexible duct from a diffuser to a duct (m), Rickard's rule. */
export const FLEX_MAX = 1.5
/** Drawn duct runs are this square (m) until Design sizes them. */
const DUCT_SIZE = 0.3
const QUARTER = Math.PI / 2
/** Flexible duct: radius (m, a 200 mm neck until Design sizes it) and the pitch of its ribs (m). */
const FLEX_R = 0.1
const FLEX_PITCH = 0.03

/** Light and dark bands across the tube: the ribs of foil flex. */
function ribTexture() {
  const c = document.createElement('canvas')
  c.width = 16
  c.height = 1
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 16, 0)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(0.5, '#8a9098')
  grad.addColorStop(1, '#ffffff')
  g.fillStyle = grad
  g.fillRect(0, 0, 16, 1)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Diffusers with no duct within FLEX_MAX of their top centre (IFC coordinates, any storey):
 *  for the Warnings panel; the scene marks the same ones with a triangle. */
export function unlinkedDiffusers(list: Equipment[], ducts: Duct[]) {
  return list.filter((e) => e.kind === 'diffuser' && !flexFor(e, ducts))
}

/** The flex a diffuser gets, as the scene draws it (IFC coordinates in): its straight reach to
 *  the duct and its length along the bend (m); null: no duct within FLEX_MAX. */
export function flexFor(e: Equipment, ducts: Duct[]) {
  const v = (p: { x: number; y: number; z: number }) => new THREE.Vector3(p.x, p.z, -p.y) // y up, as drawn
  const segs = ducts.flatMap((d) => d.points.slice(1).map((b, i): [THREE.Vector3, THREE.Vector3] => [v(d.points[i]), v(b)]))
  const top = v({ ...e.at, z: e.at.z + e.size.h })
  const near = nearestOnSegments(top, segs)
  if (!near || near.d > FLEX_MAX) return null
  return { reach: near.d, length: near.d < 0.01 ? 0 : flexCurve(top, near.at).getLength() }
}

/** The flex from a diffuser's top `p` to a duct at `q`: up out of the neck, then a slack bend
 *  into the duct's side. */
export function flexCurve(p: THREE.Vector3, q: THREE.Vector3) {
  const rise = Math.max(0.15, (q.y - p.y) * 0.6)
  const back = new THREE.Vector3(p.x - q.x, 0, p.z - q.z)
  back.setLength(Math.min(back.length() * 0.5, 0.4))
  return new THREE.CubicBezierCurve3(p, p.clone().setY(p.y + rise), q.clone().add(back), q)
}

/** A yellow warning triangle, drawn once: the mark over a diffuser with no duct in reach. */
function warningTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#f5c518'
  g.strokeStyle = '#3a2f00'
  g.lineWidth = 4
  g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(32, 5)
  g.lineTo(60, 58)
  g.lineTo(4, 58)
  g.closePath()
  g.fill()
  g.stroke()
  g.fillStyle = '#3a2f00'
  g.font = 'bold 34px sans-serif'
  g.textAlign = 'center'
  g.fillText('!', 32, 53)
  return new THREE.CanvasTexture(c)
}

/** A ring: where a duct can start or connect, under the cursor with the duct tool. */
function ringTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.lineWidth = 7
  g.strokeStyle = '#ffffff'
  g.beginPath()
  g.arc(32, 32, 24, 0, Math.PI * 2)
  g.stroke()
  g.lineWidth = 4
  g.strokeStyle = '#1fa64a'
  g.stroke()
  g.fillStyle = '#1fa64a'
  g.beginPath()
  g.arc(32, 32, 5, 0, Math.PI * 2)
  g.fill()
  return new THREE.CanvasTexture(c)
}

/** The point on any of `segs` nearest `p`, and how far it is; null: no segments. */
export function nearestOnSegments(p: THREE.Vector3, segs: [THREE.Vector3, THREE.Vector3][]) {
  let best: { at: THREE.Vector3; d: number } | null = null
  for (const [a, b] of segs) {
    const at = new THREE.Line3(a, b).closestPointToPoint(p, true, new THREE.Vector3())
    const d = at.distanceTo(p)
    if (!best || d < best.d) best = { at, d }
  }
  return best
}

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
export const hvacTint = (kind: Equipment['kind'] | 'duct' = 'duct') =>
  kind === 'obstacle' ? token('--surface').lerp(token('--ink'), 0.25) : token('--surface').lerp(token('--accent'), kind === 'ahu' ? 0.5 : 0.3)
/** Outlines: HVAC parts in the accent, obstacles (not HVAC) in ink. */
const edgeTint = (kind: Equipment['kind']) => token(kind === 'obstacle' ? '--ink' : '--accent')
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
  /** Hidden by the tree: placed items by id, duct sections as "ductId:index" (branches.ts). */
  private hidden = new Set<string>()
  /** Ids of the selected items (a drag on one moves them all). */
  selected = new Set<string>()
  /** Placed items that run into the model or each other: drawn light red until moved clear. */
  private clashing = new Set<string>()
  /** Items being dragged, and whether where they are now is clear. */
  private moving: { ids: string[]; clear: boolean } | null = null
  /** Only this storey's equipment shows; null: every storey's. */
  private storey: string | null = null
  /** The user's duct runs, one box per straight. */
  private readonly ducts = new THREE.Group()
  /** Duct centrelines (viewer axes) with their storey, for flex links and starting branches. */
  private segs: { a: THREE.Vector3; b: THREE.Vector3; storeyGuid: string; id: string; section: number }[] = []
  /** Flex from each diffuser in reach to its duct: ribbed foil tubes. */
  private readonly flex = new THREE.Group()
  private readonly flexMaterial = new THREE.MeshBasicMaterial({ map: ribTexture(), color: '#c4c9cf' })
  private readonly flexSelected = new THREE.MeshBasicMaterial({ map: this.flexMaterial.map, color: '#7fdc8c' })
  /** Diffuser ids whose flex is selected. */
  private selectedFlex = new Set<string>()
  private readonly warnings = new THREE.Group()
  private readonly warningMaterial = new THREE.SpriteMaterial({ map: warningTexture(), depthTest: false, sizeAttenuation: false })
  /** Warning triangle size: a share of the view in 3D, metres in 2D (set per frame to stay ~32 px). */
  private warningSize = 0.05
  /** Ids of the selected duct runs. */
  private selectedDucts = new Set<string>()
  /** Where a click with the duct tool would start or connect a run. */
  private readonly snapMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(), depthTest: false, sizeAttenuation: false }))
  /** The duct being drawn: its points so far and the cursor. */
  private readonly draft = overlayLines()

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
    this.snapMark.visible = false
    this.snapMark.renderOrder = 14
    this.group.add(this.preview, this.measure, this.ducts, this.flex, this.warnings, this.draft, this.snapMark)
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
      mesh.rotation.y = ((e.rot ?? 0) * Math.PI) / 180 // counter-clockwise from above, as in IFC
      if (e.kind === 'ahu') {
        // The supply spigot: a disc on the +X face, where duct runs start.
        const r = Math.min(0.15, e.size.h * 0.4, e.size.d * 0.4)
        const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
        disc.geometry.rotateY(QUARTER)
        disc.position.set(e.size.w / 2 + 0.002, e.size.h / 2, 0)
        disc.material.color.copy(token('--accent'))
        mesh.add(disc)
      }
      mesh.userData = { equipmentId: e.id, kind: e.kind, storeyGuid: e.storeyGuid }
      this.meshes.set(e.id, mesh)
      this.group.add(mesh)
    }
    this.updateVisible()
    this.restyle()
  }

  /** Makes the drawn ducts match `runs` (viewer axes). */
  setDucts(runs: { id: string; storeyGuid: string; points: THREE.Vector3[] }[]) {
    for (const m of this.ducts.children as THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>[]) {
      m.geometry.dispose()
      m.material.dispose()
    }
    this.ducts.clear()
    this.segs = runs.flatMap((r) => r.points.slice(1).map((b, i) => ({ a: r.points[i], b, storeyGuid: r.storeyGuid, id: r.id, section: i })))
    for (const { a, b, storeyGuid, id, section } of this.segs) {
      // Overlapping by half a size at each end, so bends close up.
      const g = new THREE.BoxGeometry(DUCT_SIZE, DUCT_SIZE, a.distanceTo(b) + DUCT_SIZE)
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: hvacTint('duct') }))
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: token('--accent') })))
      mesh.position.copy(a).add(b).multiplyScalar(0.5)
      mesh.lookAt(b)
      mesh.userData = { storeyGuid, ductId: id, section }
      this.ducts.add(mesh)
    }
    this.updateVisible()
    this.styleDucts()
  }

  selectDucts(ids: string[]) {
    this.selectedDucts = new Set(ids)
    this.styleDucts()
  }

  /** Duct runs: HVAC blue, selected ones light green with a green outline, as placed items. */
  private styleDucts() {
    for (const m of this.ducts.children as THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>[]) {
      const on = this.selectedDucts.has(m.userData.ductId)
      m.material.color.copy(on ? selectTint() : hvacTint('duct'))
      edgesOf(m).color.copy(on ? token('--stamp') : token('--accent'))
    }
  }

  /** Selects flex by its diffuser's id. */
  selectFlex(ids: string[]) {
    this.selectedFlex = new Set(ids)
    for (const t of this.flex.children as THREE.Mesh[]) t.material = this.selectedFlex.has(t.userData.diffuserId) ? this.flexSelected : this.flexMaterial
  }

  /** The flex under a ray (its diffuser's id), nearest first. */
  hitFlex(ray: THREE.Raycaster) {
    const [hit] = ray.intersectObjects(this.flex.children, false)
    return hit ? { id: hit.object.userData.diffuserId as string, distance: hit.distance } : null
  }

  /** The duct run under a ray, nearest first. */
  hitDuct(ray: THREE.Raycaster) {
    const [hit] = ray.intersectObjects(this.ducts.children.filter((m) => m.visible), false)
    return hit ? { id: hit.object.userData.ductId as string, distance: hit.distance } : null
  }

  /** Sizes the warning triangles: see warningSize. */
  setWarningSize(size: number) {
    if (size === this.warningSize) return
    this.warningSize = size
    for (const s of this.warnings.children) s.scale.setScalar(size)
    this.snapMark.scale.setScalar(size * 0.75)
  }

  /** The ring where the duct tool would start or connect a run; null: none. */
  showSnap(at: THREE.Vector3 | null) {
    this.snapMark.visible = !!at
    if (at) this.snapMark.position.copy(at)
  }

  /** Duct centrelines on show: to start a branch from. */
  ductSegments(): [THREE.Vector3, THREE.Vector3][] {
    return this.segs.filter((s) => this.storey === null || s.storeyGuid === this.storey).map((s) => [s.a, s.b])
  }

  /** Supply spigots of the AHUs on show (viewer axes): where duct runs start. */
  spigots(): THREE.Vector3[] {
    return [...this.meshes.values()]
      .filter((m) => m.visible && m.userData.kind === 'ahu')
      .map((m) => m.localToWorld(new THREE.Vector3(m.geometry.parameters.width / 2, m.geometry.parameters.height / 2, 0)))
  }

  /** The duct being drawn through `points`; none: hides it. */
  showDraft(points: THREE.Vector3[]) {
    setLines(this.draft, points.slice(1).flatMap((b, i) => [points[i], b]))
  }

  /** Each diffuser on show gets flex to the nearest duct (3D, top centre to centreline) within
   *  FLEX_MAX, or a warning triangle over it. */
  private updateLinks() {
    const segs = this.ductSegments()
    for (const t of this.flex.children as THREE.Mesh[]) t.geometry.dispose()
    this.flex.clear()
    this.warnings.clear()
    for (const m of this.meshes.values()) {
      if (!m.visible || m.userData.kind !== 'diffuser') continue
      const top = m.position.clone().setY(m.position.y + m.geometry.parameters.height)
      const near = nearestOnSegments(top, segs)
      if (near && near.d <= FLEX_MAX) {
        if (near.d < 0.01) continue // the duct sits on the neck
        const curve = flexCurve(top, near.at)
        const g = new THREE.TubeGeometry(curve, 24, FLEX_R, 12)
        // Ribs at an even pitch along any length: stretch u (along the tube) to match.
        const uv = g.attributes.uv
        const ribs = curve.getLength() / FLEX_PITCH
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * ribs)
        const tube = new THREE.Mesh(g, this.selectedFlex.has(m.userData.equipmentId) ? this.flexSelected : this.flexMaterial)
        tube.userData = { diffuserId: m.userData.equipmentId }
        this.flex.add(tube)
        continue
      }
      const s = new THREE.Sprite(this.warningMaterial)
      s.scale.setScalar(this.warningSize)
      s.center.set(0.5, 0) // stands on the diffuser
      s.position.copy(top)
      s.renderOrder = 13
      this.warnings.add(s)
    }
  }

  setStorey(guid: string | null) {
    this.storey = guid
    this.updateVisible()
  }

  private updateVisible() {
    for (const mesh of this.meshes.values()) {
      const { equipmentId, storeyGuid } = mesh.userData as { equipmentId: string; storeyGuid: string }
      mesh.visible = !this.hidden.has(equipmentId) && (this.storey === null || storeyGuid === this.storey)
    }
    for (const m of this.ducts.children)
      m.visible = !this.hidden.has(`${m.userData.ductId}:${m.userData.section}`) && (this.storey === null || m.userData.storeyGuid === this.storey)
    this.updateLinks()
  }

  /** Hides these placed items and duct sections (keys as in `hidden`); shows the rest. */
  setHidden(keys: Set<string>) {
    this.hidden = new Set(keys)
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
      edgesOf(mesh).color.copy(clash ? token('--redline') : on ? token('--stamp') : edgeTint(kind))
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

  /** A placed item's underside centre and plan footprint (turned a quarter: width and depth swap). */
  get(id: string) {
    const m = this.meshes.get(id)
    if (!m) return null
    const { width: w, height: h, depth: d } = m.geometry.parameters
    const across = Math.round(m.rotation.y / QUARTER) % 2 !== 0
    return { at: m.position.clone(), size: across ? { w: d, h, d: w } : { w, h, d }, kind: m.userData.kind as Equipment['kind'] }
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
    this.previewEdges.material.color.copy(clear ? edgeTint(kind) : token('--redline'))
  }

  /** Draws the items in `from` (id → underside centre) moved by `delta`, looking as they do
   *  when placed, light red when they clash; a null delta puts them back as they were. */
  dragTo(from: Map<string, THREE.Vector3>, delta: THREE.Vector3 | null, clear = true) {
    for (const [id, at] of from) this.meshes.get(id)?.position.copy(at).add(delta ?? new THREE.Vector3())
    this.moving = delta ? { ids: [...from.keys()], clear } : null
    this.restyle()
    this.updateLinks()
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
