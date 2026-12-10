// The BIM workspace: the IFC model in That Open Engine (three.js + fragments), with
// 3D, storey plans and side views, layer visibility, picking, and placing diffusers
// and AHUs in plan views. React drives it (App.tsx) and hears back through the
// callbacks; nothing in here knows about the UI around it.
import * as OBC from '@thatopen/components'
import * as FRAGS from '@thatopen/fragments'
import workerUrl from '@thatopen/fragments/worker?url'
import * as THREE from 'three'
import type { Equipment, EquipmentKind, ModelInfo, Selection, ViewId } from '../types'
import { EquipmentLayer, isClear } from './equipment'
import { showItems } from './visibility'
import { followTheme, token } from './theme'

type World = OBC.SimpleWorld<OBC.SimpleScene, OBC.OrthoPerspectiveCamera, OBC.SimpleRenderer>

/** Where web-ifc's .wasm files are served (copied from node_modules by `npm run copy:wasm`). */
const WASM_PATH = new URL('wasm/', location.href).href
/** Further than this (px) between press and release is a pan or orbit, not a click. */
const CLICK_SLOP = 4
/** Top storey (nothing above it): assumed storey height (m). */
const DEFAULT_STOREY_HEIGHT = 3.5
/**
 * An element filed under another storey shows in this one too when this much of it (m)
 * is inside this storey's band: a riser or a two-storey wall does, the slab or the
 * ceiling-void ductwork of the storey next door does not.
 */
const MIN_THROUGH = 1
/** Layers off when a model loads: they sit on top and hide the storey from above. */
export const HIDDEN_BY_DEFAULT = ['IfcCovering', 'IfcRoof']
/** Never obstacles: voids, zones, annotation and the spatial structure itself. */
const NOT_OBSTACLES = /^IFC(SPACE|OPENINGELEMENT|ANNOTATION|SITE|BUILDING|BUILDINGSTOREY|DISTRIBUTIONPORT|VIRTUALELEMENT|GRID|ZONE|PROJECT)$/

/** A storey in viewer coordinates (three.js, Y up, metres). */
export interface Storey {
  guid: string
  name: string
  /** Floor level (y): the IFC elevation. */
  level: number
  /** The next storey's level (y), else the top of everything in this one. */
  top: number
  /** Everything contained in the storey (its fragments local ids). */
  items: number[]
  /**
   * What every view of this storey shows, whole and uncut: its own items plus anything
   * filed under another storey that runs well into this one (see MIN_THROUGH).
   */
  shown: number[]
  /** Elements per IFC class among `shown` ("IfcWall" → 12), for the Layers panel. */
  counts: Record<string, number>
}

export interface PlaceSpec {
  kind: EquipmentKind
  size: Equipment['size']
  /** Underside above the storey floor (m). */
  aboveFloor: number
}

export interface ViewerCallbacks {
  /** `additive`: Shift or Ctrl was held, so add to (or toggle in) the selection. */
  onSelect(sel: Selection, additive: boolean): void
  onPlace(kind: EquipmentKind, at: THREE.Vector3, storeyGuid: string): void
  /** The preview under the cursor: clear, clashing, or none (cursor off the model). */
  onPreview(state: 'clear' | 'clash' | null): void
}

export class Viewer {
  private readonly components = new OBC.Components()
  private readonly world: World
  private readonly fragments: OBC.FragmentsManager
  private readonly ifcLoader: OBC.IfcLoader
  private readonly views: OBC.Views
  private readonly hider: OBC.Hider
  private readonly ready: Promise<void>
  readonly equipment = new EquipmentLayer()

  model: FRAGS.FragmentsModel | null = null
  storeys: Storey[] = []
  view: ViewId = '3d'
  /** Fragments moves the model near the origin by this much (viewer axes). */
  private offset = new THREE.Vector3()
  private placing: PlaceSpec | null = null
  /** Element boxes to test placements against; worked out on first use per model. */
  private obstacles: Promise<THREE.Box3[]> | null = null
  /** The storey every view is limited to (picked by opening its plan); null: the whole building. */
  focus: Storey | null = null
  /** IFC classes the Layers panel has turned off (upper case, as fragments names them). */
  private hiddenClasses = new Set<string>()
  /** Each IFC class's elements (upper case → local ids), read once per model. */
  private classIds = new Map<string, number[]>()
  private classNames = new Map<string, string>()
  /** Elements the model tree has turned off, one by one (local ids). */
  hiddenItems = new Set<number>()
  /** Each element's vertical extent (viewer y), to find what runs through a storey. */
  private heights = new Map<number, [number, number]>()
  /** Ducts made bigger with "Increase size" (a proof of concept, never saved): drawn from
   *  IfcOpenShell's new shape, in place of the model's own, which is hidden. */
  private readonly grown = new Map<string, { mesh: THREE.Mesh; localId: number }>()
  private readonly grownGroup = new THREE.Group()
  private readonly grownMaterial = new THREE.MeshLambertMaterial()
  private readonly grownSelected = new THREE.MeshLambertMaterial()
  private selectedGuid: string | null = null

  private readonly cb: ViewerCallbacks
  private readonly stopTheme: () => void
  private readonly grid: OBC.SimpleGrid

  constructor(container: HTMLElement, cb: ViewerCallbacks) {
    this.cb = cb
    const worlds = this.components.get(OBC.Worlds)
    const world = worlds.create<OBC.SimpleScene, OBC.OrthoPerspectiveCamera, OBC.SimpleRenderer>()
    world.scene = new OBC.SimpleScene(this.components)
    world.scene.setup()
    crispLighting(world.scene.three)
    world.scene.three.add(this.grownGroup)
    world.renderer = new OBC.SimpleRenderer(this.components, container)
    world.renderer.showLogo = false
    world.camera = new OBC.OrthoPerspectiveCamera(this.components)
    this.world = world
    this.components.init()
    // Equipment is drawn in a second pass. It keeps the model's depth buffer: whatever
    // the model hides, stays hidden.
    const overlay = new THREE.Scene()
    overlay.add(this.equipment.group)
    world.renderer.onAfterUpdate.add(() => {
      const r = world.renderer!.three
      r.autoClear = false
      r.render(overlay, world.camera.three)
      r.autoClear = true
    })

    // A plain grid with no fade into a hazy horizon; shown in 2D views only (switchView).
    const grid = this.components.get(OBC.Grids).create(world)
    grid.fade = false
    grid.visible = false
    this.grid = grid
    this.stopTheme = followTheme(() => {
      world.scene.three.background = token('--canvas')
      grid.config.color = token('--hairline')
      this.equipment.restyle()
      this.grownMaterial.color.copy(token('--rule'))
      this.grownSelected.color.copy(token('--accent'))
    })

    this.fragments = this.components.get(OBC.FragmentsManager)
    this.fragments.init(workerUrl)
    world.camera.controls.addEventListener('rest', () => this.fragments.core.update(true))
    this.fragments.list.onItemSet.add(({ value: model }) => {
      model.useCamera(this.world.camera.three)
      world.scene.three.add(model.object)
      this.fragments.core.update(true)
    })

    this.ifcLoader = this.components.get(OBC.IfcLoader)
    this.ready = this.ifcLoader.setup({ autoSetWasm: false, wasm: { path: WASM_PATH, absolute: true } })

    this.views = this.components.get(OBC.Views)
    this.views.world = world
    this.views.restoreCameraOnClose = false // switchView sets the 3D camera itself
    this.hider = this.components.get(OBC.Hider)

    this.listen(world.renderer.three.domElement)
  }

  // ── Model ────────────────────────────────────────────────────────────────────
  /** Replaces the model (one at a time) with an IFC file. Returns the seconds it took. */
  async load(name: string, bytes: Uint8Array) {
    await this.ready
    await this.switchView('3d')
    for (const id of [...this.views.list.keys()]) this.views.list.delete(id)
    for (const id of [...this.fragments.list.keys()]) await this.fragments.core.disposeModel(id)
    this.model = null
    this.storeys = []
    this.obstacles = null
    this.focus = null
    this.hiddenClasses = new Set(HIDDEN_BY_DEFAULT.map((c) => c.toUpperCase()))
    this.classIds.clear()
    this.hiddenItems.clear()
    this.heights.clear()
    this.clearGrown()
    this.equipment.setStorey(null)
    this.model = await this.ifcLoader.load(bytes, true, name)
    const [dx, dy, dz] = await this.model.getCoordinates()
    this.offset.set(dx, dy, dz)
    await this.fit3d()
  }

  /**
   * Storeys as the IFC server read them, placed in viewer coordinates, each with a
   * plan view; plus the four side views around the whole model.
   */
  async setStoreys(info: ModelInfo) {
    const model = this.model
    if (!model) return
    const contents = await storeyContents(model)
    const localIds = await model.getLocalIdsByGuids(info.storeys.map((s) => s.guid))

    const classes = await model.getItemsOfCategories(info.layers.map((l) => new RegExp(`^${l.ifcClass.toUpperCase()}$`)))
    this.classIds = new Map(Object.entries(classes))
    this.classNames = new Map(info.layers.map((l) => [l.ifcClass.toUpperCase(), l.ifcClass]))

    const storeys: Omit<Storey, 'top'>[] = []
    for (const [i, s] of info.storeys.entries()) {
      const items = contents.get(localIds[i] ?? -1) ?? []
      let level = s.elevation === null ? null : this.fromIfc({ x: 0, y: 0, z: s.elevation }).y
      if (level === null && items.length) level = (await model.getMergedBox(items)).min.y // no level in the file
      if (level === null || !Number.isFinite(level)) continue
      storeys.push({ guid: s.guid, name: s.name, level, items, shown: items, counts: {} })
    }
    const all = [...new Set(storeys.flatMap((s) => s.items))]
    const boxes = await model.getBoxes(all)
    this.heights = new Map()
    all.forEach((id, i) => {
      const b = boxes[i]
      if (b && !b.isEmpty()) this.heights.set(id, [b.min.y, b.max.y])
    })
    const order = storeys.sort((a, b) => a.level - b.level)
    this.storeys = order.map((s, i) => {
      let top = order[i + 1]?.level ?? s.level + DEFAULT_STOREY_HEIGHT
      if (i === order.length - 1) for (const id of s.items) top = Math.max(top, this.heights.get(id)?.[1] ?? top) // roof: all of it
      return { ...s, top }
    })
    this.makePlanViews()
    await this.applyVisibility()

    this.views.createElevations({
      combine: true,
      world: this.world,
      namingCallback: () => ({ front: 'front', back: 'back', left: 'left', right: 'right' }),
    })
  }

  /** Viewer coordinates (three.js, Y up) → IFC world coordinates (Z up), metres. */
  toIfc(p: THREE.Vector3) {
    const o = this.offset
    return { x: p.x - o.x, y: -(p.z - o.z), z: p.y - o.y }
  }

  /** IFC world coordinates (Z up) → viewer coordinates (three.js, Y up), metres. */
  fromIfc(p: { x: number; y: number; z: number }) {
    const o = this.offset
    return new THREE.Vector3(p.x + o.x, p.z + o.y, -p.y + o.z)
  }

  /** Shows the placed equipment (positions in IFC coordinates). */
  setEquipment(list: Equipment[]) {
    this.equipment.sync(list.map((e) => ({ ...e, at: this.fromIfc(e.at) })))
  }

  // ── Grown ducts (proof of concept) ───────────────────────────────────────────
  /** Shows the duct `guid` with a new shape: a mesh in IFC world coordinates (metres, Z
   *  up), as the server's IfcOpenShell tessellation gives it. Hides the model's own. */
  async setGrown(guid: string, verts: number[], faces: number[]) {
    const model = this.model
    if (!model) return
    const [localId] = await model.getLocalIdsByGuids([guid])
    if (localId === null || localId === undefined) return
    const pos = new Float32Array(verts.length)
    for (let i = 0; i < verts.length; i += 3) {
      const p = this.fromIfc({ x: verts[i], y: verts[i + 1], z: verts[i + 2] })
      pos[i] = p.x
      pos[i + 1] = p.y
      pos[i + 2] = p.z
    }
    const indexed = new THREE.BufferGeometry()
    indexed.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    indexed.setIndex(faces)
    // Unshared corners, so every face is flat, as the model draws them.
    const geometry = indexed.toNonIndexed()
    indexed.dispose()
    geometry.computeVertexNormals()

    const old = this.grown.get(guid)
    if (old) {
      this.grownGroup.remove(old.mesh)
      old.mesh.geometry.dispose()
    }
    const mesh = new THREE.Mesh(geometry, guid === this.selectedGuid ? this.grownSelected : this.grownMaterial)
    const [data] = await model.getItemsData([localId], { attributesDefault: false })
    mesh.userData = { guid, category: String((data?._category as { value?: unknown } | undefined)?.value ?? '') }
    this.grownGroup.add(mesh)
    this.grown.set(guid, { mesh, localId })
    await this.applyVisibility()
  }

  private clearGrown() {
    for (const { mesh } of this.grown.values()) mesh.geometry.dispose()
    this.grownGroup.clear()
    this.grown.clear()
  }

  // ── Views ────────────────────────────────────────────────────────────────────
  /** Elements per IFC class among `items`. */
  private countsOf(items: number[]) {
    const inStorey = new Set(items)
    const counts: Record<string, number> = {}
    for (const [upper, ids] of this.classIds) {
      const n = ids.reduce((sum, id) => sum + (inStorey.has(id) ? 1 : 0), 0)
      if (n) counts[this.classNames.get(upper) ?? upper] = n
    }
    return counts
  }

  /**
   * What each storey shows (see Storey.shown), and a plan per storey: the view from
   * straight above everything it shows, nothing cut.
   */
  private makePlanViews() {
    for (const id of [...this.views.list.keys()]) if (id.startsWith('plan:') || id.startsWith('bottom:')) this.views.list.delete(id)
    const c = this.model?.box.getCenter(new THREE.Vector3()) ?? new THREE.Vector3()
    for (const s of this.storeys) {
      const own = new Set(s.items)
      const through: number[] = []
      for (const [id, [lo, hi]] of this.heights) {
        if (!own.has(id) && Math.min(hi, s.top) - Math.max(lo, s.level) >= MIN_THROUGH) through.push(id)
      }
      s.shown = through.length ? [...s.items, ...through] : s.items
      s.counts = this.countsOf(s.shown)

      let lo = s.level
      let hi = s.top
      for (const id of s.shown) {
        const h = this.heights.get(id)
        if (h) [lo, hi] = [Math.min(lo, h[0]), Math.max(hi, h[1])]
      }
      // The view's plane sits above everything shown and reaches below all of it: it cuts nothing.
      const view = this.views.create(new THREE.Vector3(0, -1, 0), new THREE.Vector3(c.x, hi + 1, c.z), {
        id: `plan:${s.guid}`,
        world: this.world,
      })
      view.range = hi - lo + 2
      // And the same from straight below.
      const under = this.views.create(new THREE.Vector3(0, 1, 0), new THREE.Vector3(c.x, lo - 1, c.z), {
        id: `bottom:${s.guid}`,
        world: this.world,
      })
      under.range = hi - lo + 2
    }
  }

  async switchView(view: ViewId) {
    this.equipment.hidePreview()
    this.cb.onPreview(null)
    if (view === '3d') {
      if (this.views.hasOpenViews) this.views.close()
      await this.fit3d()
    } else {
      const id = view
      if (!this.views.list.has(id)) return
      this.views.open(id)
      const storey = this.storeyOf(view)
      const box = await this.boxOf(storey ?? this.focus)
      if (box && !box.isEmpty()) await this.world.camera.controls.fitToBox(box, false, { cover: false })
    }
    this.grid.visible = view !== '3d'
    this.model?.useCamera(this.world.camera.three)
    this.fragments.core.update(true)
    this.view = view
  }

  private async fit3d() {
    const camera = this.world.camera
    await camera.projection.set('Perspective')
    camera.set('Orbit')
    const box = await this.boxOf(this.focus)
    if (!box || box.isEmpty()) return
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    const { center: c, radius: r } = sphere
    await camera.controls.setLookAt(c.x + r, c.y + r * 0.8, c.z + r, c.x, c.y, c.z, false)
    await camera.controls.fitToSphere(sphere, false)
  }

  /** What a view frames: a storey's contents, or the whole model. */
  private async boxOf(storey: Storey | null | undefined) {
    if (storey?.items.length && this.model) return this.model.getMergedBox(storey.items)
    return this.model?.box
  }

  storeyOf(view: ViewId) {
    const guid = view.replace(/^(plan|bottom):/, '')
    return guid === view ? undefined : this.storeys.find((s) => s.guid === guid)
  }

  /** Zooms to everything in the current view. */
  async fit() {
    await this.switchView(this.view)
  }

  // ── Layers and storey focus ────────────────────────────────────────────────────
  /** Shows or hides every element of some IFC classes (e.g. "IfcWall"), in one pass. */
  async setLayersVisible(ifcClasses: string[], visible: boolean) {
    for (const c of ifcClasses) {
      const upper = c.toUpperCase()
      if (visible) this.hiddenClasses.delete(upper)
      else this.hiddenClasses.add(upper)
      // The last switch wins: the layer overrides what the tree hid of this class.
      for (const id of this.classIds.get(upper) ?? []) this.hiddenItems.delete(id)
    }
    await this.applyVisibility()
  }

  /**
   * Shows or hides single elements (the model tree). Showing one of a hidden class turns the
   * class back on with only the rest of it hidden. Returns those classes ("IfcWall"), so the
   * Layers panel can follow.
   */
  async setItemsVisible(ids: number[], visible: boolean) {
    const reopened = visible ? showItems(ids, this.hiddenClasses, this.hiddenItems, this.classIds) : []
    if (!visible) for (const id of ids) this.hiddenItems.add(id)
    await this.applyVisibility()
    return reopened.map((upper) => this.classNames.get(upper) ?? upper)
  }

  /** A storey's own elements for the model tree, by IFC class ("IfcWall"), named. */
  async storeyTree(guid: string) {
    const model = this.model
    const storey = this.storeys.find((s) => s.guid === guid)
    if (!model || !storey) return []
    const classOf = new Map<number, string>()
    for (const [upper, ids] of this.classIds) for (const id of ids) classOf.set(id, this.classNames.get(upper) ?? upper)
    const ids = storey.items.filter((id) => classOf.has(id))
    const [guids, data] = await Promise.all([
      model.getGuidsByLocalIds(ids),
      model.getItemsData(ids, { attributesDefault: false, attributes: ['Name'] }),
    ])
    const groups = new Map<string, { localId: number; guid: string; name: string }[]>()
    ids.forEach((localId, i) => {
      const guid = guids[i]
      if (!guid) return
      const ifcClass = classOf.get(localId)!
      const name = String((data[i]?.Name as { value?: unknown } | undefined)?.value ?? '') || ifcClass.replace(/^Ifc/, '')
      if (!groups.has(ifcClass)) groups.set(ifcClass, [])
      groups.get(ifcClass)!.push({ localId, guid, name })
    })
    return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([ifcClass, items]) => ({ ifcClass, items }))
  }

  /** Limits every view (3D, sides, plans) to one storey; null shows the whole building. */
  async setFocus(guid: string | null) {
    const next = guid ? (this.storeys.find((s) => s.guid === guid) ?? null) : null
    if (next === this.focus) return
    this.focus = next
    this.equipment.setStorey(next?.guid ?? null)
    await this.applyVisibility()
  }

  /** Visible: in the focused storey (if any) and not in a hidden class. Runs one at a time:
   *  overlapping passes could finish out of order and leave an older state on screen. */
  private applyVisibility() {
    this.visibility = this.visibility.catch(() => {}).then(() => this.applyVisibilityNow())
    return this.visibility
  }
  private visibility = Promise.resolve()

  private async applyVisibilityNow() {
    const model = this.model
    if (!model) return
    const hidden = new Set<number>()
    for (const c of this.hiddenClasses) for (const id of this.classIds.get(c) ?? []) hidden.add(id)
    for (const id of this.hiddenItems) hidden.add(id)
    // A grown duct: its stand-in shows where the model's would, and the model's never does.
    for (const { mesh, localId } of this.grown.values()) {
      mesh.visible = !hidden.has(localId) && (!this.focus || this.focus.shown.includes(localId))
      hidden.add(localId)
    }
    if (this.focus) {
      const shown = this.focus.shown.filter((id) => !hidden.has(id))
      await this.hider.isolate({ [model.modelId]: new Set(shown) })
    } else {
      await this.hider.set(true)
      if (hidden.size) await this.hider.set(false, { [model.modelId]: hidden })
    }
    await this.fragments.core.update(true)
  }

  // ── Selection ────────────────────────────────────────────────────────────────
  async highlight(sel: Selection) {
    if (!this.model) return
    await this.fragments.resetHighlight()
    this.equipment.select(sel?.kind === 'equipment' ? sel.ids : [])
    this.selectedGuid = sel?.kind === 'ifc' ? sel.guid : null
    for (const [guid, { mesh }] of this.grown) mesh.material = guid === this.selectedGuid ? this.grownSelected : this.grownMaterial
    if (sel?.kind === 'ifc' && this.model) {
      const [localId] = await this.model.getLocalIdsByGuids([sel.guid])
      if (localId !== null && localId !== undefined) {
        await this.fragments.highlight(
          { color: token('--accent'), opacity: 1, transparent: false, renderedFaces: FRAGS.RenderedFaces.TWO },
          { [this.model.modelId]: new Set([localId]) },
        )
      }
    }
    await this.fragments.core.update(true)
  }

  /** Selects what is under the cursor: placed equipment or an IFC element, the nearer. */
  private async pick(ev: PointerEvent) {
    // Equipment: our own ray. The model: That Open's GPU picker,
    // which sees only what is on screen (hidden layers are skipped).
    const add = ev.shiftKey || ev.ctrlKey || ev.metaKey
    const ray = this.rayAt(ev)
    const equipment = this.equipment.hit(ray)
    const caster = this.components.get(OBC.Raycasters).get(this.world)
    const hit = (await caster.castRay({ items: [] })) as unknown as FRAGS.RaycastResult | null
    // Grown ducts are ours too (the picker does not see them).
    const grown = ray.intersectObjects(this.grownGroup.children.filter((m) => m.visible), false)[0]
    if (equipment && (!hit || equipment.distance <= hit.distance) && (!grown || equipment.distance <= grown.distance)) {
      return this.cb.onSelect({ kind: 'equipment', ids: [equipment.id] }, add)
    }
    if (grown && (!hit || grown.distance <= hit.distance)) {
      const { guid, category } = grown.object.userData as { guid: string; category: string }
      return this.cb.onSelect({ kind: 'ifc', guid, category }, add)
    }
    if (!hit?.fragments) return this.cb.onSelect(null, add)
    const [guid] = await hit.fragments.getGuidsByLocalIds([hit.localId])
    const [data] = await hit.fragments.getItemsData([hit.localId], { attributesDefault: false })
    const category = String((data?._category as { value?: unknown } | undefined)?.value ?? '')
    this.cb.onSelect(guid ? { kind: 'ifc', guid, category } : null, add)
  }

  // ── Placing ──────────────────────────────────────────────────────────────────
  /** Starts (or, with null, stops) placing equipment: in any 2D view of the focused storey. */
  setPlacing(spec: PlaceSpec | null) {
    this.placing = spec
    if (!spec) {
      this.equipment.hidePreview()
      this.cb.onPreview(null)
    }
  }

  /** Where a box would go under the cursor in the open 2D view, and whether it is clear.
   *  Its height is always the spec's; from a side the cursor sets only the run along the view. */
  private async previewAt(ev: PointerEvent) {
    const storey = this.view === '3d' ? undefined : (this.storeyOf(this.view) ?? this.focus)
    if (!this.placing || !storey) return null
    const ray = this.rayAt(ev)
    const y = storey.level + this.placing.aboveFloor
    const look = this.world.camera.three.getWorldDirection(new THREE.Vector3())
    // shortcut: from a side the depth is the model's middle, until ducts take depth from a pick.
    const plane =
      Math.abs(look.y) > 0.9
        ? new THREE.Plane(new THREE.Vector3(0, 1, 0), -y)
        : new THREE.Plane().setFromNormalAndCoplanarPoint(look, this.model?.box.getCenter(new THREE.Vector3()) ?? new THREE.Vector3())
    const at = ray.ray.intersectPlane(plane, new THREE.Vector3())
    if (!at) return null
    at.y = y
    const obstacles = [...(await this.getObstacles()), ...this.equipment.boxes()]
    return { at, storey, clear: isClear(at, this.placing.size, obstacles) }
  }

  private getObstacles() {
    this.obstacles ??= (async () => {
      const model = this.model
      if (!model) return []
      const byCategory = await model.getItemsOfCategories([/.*/])
      const ids = Object.entries(byCategory)
        .filter(([category]) => !NOT_OBSTACLES.test(category))
        .flatMap(([, ids]) => ids)
      const withGeometry = new Set(await model.getItemsIdsWithGeometry())
      const solid = ids.filter((id) => withGeometry.has(id))
      return (await model.getBoxes(solid)).filter((b) => !b.isEmpty())
    })()
    return this.obstacles
  }

  // ── Input ────────────────────────────────────────────────────────────────────
  private rayAt(ev: PointerEvent) {
    const rect = this.world.renderer!.three.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((ev.clientX - rect.left) / rect.width) * 2 - 1,
      -((ev.clientY - rect.top) / rect.height) * 2 + 1,
    )
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, this.world.camera.three)
    return ray
  }

  private listen(canvas: HTMLCanvasElement) {
    let down: { x: number; y: number } | null = null
    let moveToken = 0
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 0) down = { x: e.clientX, y: e.clientY }
    })
    canvas.addEventListener('pointermove', async (e) => {
      if (!this.placing) return
      const mine = ++moveToken
      const p = await this.previewAt(e)
      if (mine !== moveToken) return // a newer move already answered
      if (!p || !this.placing) {
        this.equipment.hidePreview()
        this.cb.onPreview(null)
        return
      }
      this.equipment.showPreview(p.at, this.placing.size, p.clear)
      this.cb.onPreview(p.clear ? 'clear' : 'clash')
    })
    canvas.addEventListener('pointerleave', () => {
      moveToken++
      this.equipment.hidePreview()
      this.cb.onPreview(null)
    })
    canvas.addEventListener('pointerup', async (e) => {
      if (!down || e.button !== 0) return
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
      down = null
      if (moved > CLICK_SLOP) return
      if (!this.placing) return void this.pick(e)
      const p = await this.previewAt(e)
      if (p?.clear && this.placing) this.cb.onPlace(this.placing.kind, p.at, p.storey.guid)
    })
  }

  dispose() {
    this.stopTheme()
    this.model = null
    this.components.dispose()
  }
}

/**
 * CAD-like lighting: little ambient light and a strong key light from one side, plus a
 * weak fill from the other, so every face direction gets its own flat tone (as in
 * FreeCAD). That Open's default gives the ambient light 1.5, which washes faces out.
 */
function crispLighting(scene: THREE.Scene) {
  for (const light of [...scene.children]) if (light instanceof THREE.Light) scene.remove(light)
  scene.add(new THREE.AmbientLight(0xffffff, 0.45))
  const key = new THREE.DirectionalLight(0xffffff, 2.4)
  key.position.set(7, 4, 3)
  const fill = new THREE.DirectionalLight(0xffffff, 0.6)
  fill.position.set(-3, 6, -7)
  scene.add(key, fill)
}

/** Each storey's contents, by the storey's local id, from the model's spatial tree. */
async function storeyContents(model: FRAGS.FragmentsModel) {
  const tree = await model.getSpatialStructure()
  const out = new Map<number, number[]>()
  const collect = (node: FRAGS.SpatialTreeItem, ids: number[] = []) => {
    if (node.localId !== null) ids.push(node.localId)
    for (const child of node.children ?? []) collect(child, ids)
    return ids
  }
  // The tree alternates: a category node (category set, no localId) groups the items
  // of that class (localId set), whose children are the next level down.
  const walk = (node: FRAGS.SpatialTreeItem) => {
    if (node.category === 'IFCBUILDINGSTOREY') {
      for (const s of node.children ?? []) if (s.localId !== null) out.set(s.localId, collect(s))
      return
    }
    node.children?.forEach(walk)
  }
  walk(tree)
  return out
}
