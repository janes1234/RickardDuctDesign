// The BIM workspace: the IFC model in That Open Engine (three.js + fragments), with
// 3D, storey plans and side views, layer visibility, picking, and placing diffusers
// and AHUs in plan views. React drives it (App.tsx) and hears back through the
// callbacks; nothing in here knows about the UI around it.
import * as OBC from '@thatopen/components'
import * as FRAGS from '@thatopen/fragments'
import workerUrl from '@thatopen/fragments/worker?url'
import * as THREE from 'three'
import type { Duct, Equipment, EquipmentKind, ModelInfo, Selection, ViewId } from '../types'
import { EquipmentLayer, hvacTint, isClear, selectTint, snapAlign } from './equipment'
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
/** The model's own HVAC parts, drawn blue like the items placed here. (IFC2X3 files type
 *  ducts as plain IfcFlowSegment, shared with pipes, so those stay grey.) */
const HVAC = [/^IFCDUCT(SEGMENT|FITTING|SILENCER)$/, /^IFCAIRTERMINAL(BOX)?$/, /^IFCDAMPER$/]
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

export interface Measure {
  d: number
  dx: number
  dy: number
  dz: number
  /** Still following the cursor: the second point is not clicked yet. */
  live: boolean
}

/** Snapping lines items up within this many pixels of another's centre. */
const SNAP_PX = 10
/** A duct run starts on an AHU spigot or a duct within this many pixels of the cursor. */
const PICK_PX = 14

export interface ViewerCallbacks {
  /** `additive`: Shift or Ctrl was held, so add to (or toggle in) the selection. */
  onSelect(sel: Selection, additive: boolean): void
  onPlace(kind: EquipmentKind, at: THREE.Vector3, storeyGuid: string): void
  /** Placed items dragged to new spots (viewer axes) in a 2D view; clashing ones stay red. */
  onMove(moves: { id: string; at: THREE.Vector3 }[]): void
  /** A hover button on a placed item was clicked: turn it by `deg` (counter-clockwise from above). */
  onRotate(id: string, deg: 90 | -90): void
  /** A duct run was drawn (viewer axes, two points or more). */
  onDuct(points: THREE.Vector3[], storeyGuid: string): void
  /** The duct tool's state, for the hint: drawing a run or not, and what is under the cursor. */
  onDuctState(drawing: boolean, snap: 'start' | 'connect' | null): void
  /** The measure tool's reading (m, IFC axes: x east, y north, z up); null: none. */
  onMeasure(m: Measure | null): void
  /** Placed items that run into the model or each other (worked out after every change). */
  onClashes(ids: string[]): void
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
  /** Line items up with each other while placing, dragging and measuring. */
  snap = true
  /** Duct straights lock to the plan's X or Y axis. */
  ortho = false
  /** The duct tool: points of the run being drawn (the first on a spigot or a duct). */
  private ducting: { points: THREE.Vector3[]; storey: Storey | null } | null = null
  private ductTool = false
  /** The placed item under the cursor in a 2D view, and its rotate buttons (on its middle). */
  private hoverId: string | null = null
  private readonly rotateButtons = document.createElement('div')
  private measuring = false
  /** The measure's first point, once clicked. */
  private measureFrom: THREE.Vector3 | null = null
  /** The measured length, shown at the middle of the measure line. */
  private readonly measureLabel = document.createElement('div')
  private measureMid: THREE.Vector3 | null = null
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
  private selectedGuids = new Set<string>()
  /** The selected model elements (local ids), to put back as they were on the next selection. */
  private selectedLocal: number[] = []
  private lastSel: Selection = null
  private hvacIds = new Set<number>()
  /** The selected model element's outline: edge lines built once per selection, so orbiting
   *  costs nothing (an outline pass would redraw the scene every frame). */
  private readonly selectEdges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial())
  private readonly grownEdges = new THREE.LineSegments(new THREE.BufferGeometry(), this.selectEdges.material)

  private readonly cb: ViewerCallbacks
  private readonly stopTheme: () => void
  private readonly grid: OBC.SimpleGrid

  constructor(container: HTMLElement, cb: ViewerCallbacks) {
    this.cb = cb
    this.measureLabel.className = 'measure-label'
    this.measureLabel.hidden = true
    container.append(this.measureLabel)
    this.rotateButtons.className = 'rotate-handles'
    this.rotateButtons.hidden = true
    for (const [deg, text, label] of [[90, '↺', 'Rotate 90° counter-clockwise'], [-90, '↻', 'Rotate 90° clockwise']] as const) {
      const b = document.createElement('button')
      b.textContent = text
      b.title = b.ariaLabel = label
      b.addEventListener('click', () => this.hoverId && this.cb.onRotate(this.hoverId, deg))
      this.rotateButtons.append(b)
    }
    // Back onto the canvas, its pointermove takes over; anywhere else, the buttons go.
    this.rotateButtons.addEventListener('pointerleave', (e) => {
      if (e.relatedTarget !== this.world.renderer?.three.domElement) this.hoverId = null
    })
    container.append(this.rotateButtons)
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
      this.placeMeasureLabel()
      this.placeRotateButtons()
      this.sizeWarnings()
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
      this.grownMaterial.color.copy(hvacTint())
      this.grownSelected.color.copy(selectTint())
      this.selectEdges.material.color.copy(token('--stamp'))
      void this.paintHvac().then(() => this.highlight(this.lastSel))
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
    // A window resize changes the camera; fragments drops the model until told to redraw.
    // (Side panels do not resize the view: it sits under them.)
    this.resizeWatch.observe(container)
  }

  private readonly resizeWatch = new ResizeObserver(() => void this.fragments.core.update(true))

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
    this.hvacIds.clear()
    this.selectedLocal = []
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
    this.hvacIds = new Set(Object.values(await model.getItemsOfCategories(HVAC)).flat())
    await this.paintHvac()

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
      // That Open's "left" looks from the east (+X) and its "right" from the west: swapped, so our
      // Left is seen from the west and Right from the east, as on a drawing. Front is from the south.
      namingCallback: () => ({ front: 'front', back: 'back', left: 'right', right: 'left' }),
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

  /** The model's local ids of elements by GlobalId (the unknown left out). */
  async localIdsOf(guids: string[]) {
    if (!this.model) return []
    return (await this.model.getLocalIdsByGuids(guids)).filter((id): id is number => id !== null && id !== undefined)
  }

  /** Shows the placed equipment (positions in IFC coordinates). */
  setEquipment(list: Equipment[]) {
    this.equipment.sync(list.map((e) => ({ ...e, at: this.fromIfc(e.at) })))
    void this.markClashes()
  }

  /** Shows the user's duct runs (IFC coordinates). */
  setDucts(list: Duct[]) {
    this.equipment.setDucts(list.map((d) => ({ id: d.id, storeyGuid: d.storeyGuid, points: d.points.map((p) => this.fromIfc(p)) })))
  }

  private clashRun = 0
  /** Marks the placed items that run into the model or each other (light red until moved). */
  private async markClashes() {
    const run = ++this.clashRun
    const model = await this.getObstacles()
    if (run !== this.clashRun) return // the list changed meanwhile
    const clashing = this.equipment.ids().filter((id) => {
      const it = this.equipment.get(id)!
      return !isClear(it.at, it.size, [...model, ...this.equipment.boxes([id])])
    })
    this.equipment.setClashing(clashing)
    this.cb.onClashes(clashing)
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
    const mesh = new THREE.Mesh(geometry, this.selectedGuids.has(guid) ? this.grownSelected : this.grownMaterial)
    mesh.userData = { guid }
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
    // The whole building from above and below (All storeys): the same, around everything.
    const box = this.model?.box
    if (box && !box.isEmpty()) {
      const range = box.max.y - box.min.y + 2
      this.views.create(new THREE.Vector3(0, -1, 0), new THREE.Vector3(c.x, box.max.y + 1, c.z), { id: 'plan:all', world: this.world }).range = range
      this.views.create(new THREE.Vector3(0, 1, 0), new THREE.Vector3(c.x, box.min.y - 1, c.z), { id: 'bottom:all', world: this.world }).range = range
    }
  }

  async switchView(view: ViewId) {
    this.equipment.hidePreview()
    this.cb.onPreview(null)
    this.setMeasuring(this.measuring)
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
      await this.backOut()
    }
    this.grid.visible = view !== '3d'
    this.model?.useCamera(this.world.camera.three)
    this.fragments.core.update(true)
    this.view = view
  }

  /**
   * Fitting moves a 2D view's target to the middle of the model but keeps the camera's short
   * offset from it, which leaves the camera inside the model: whatever is between it and the
   * viewer (an AHU on the near side) fell behind it and was not drawn. Back it out past
   * everything; in a parallel view the distance changes nothing else.
   */
  private async backOut() {
    const c = this.world.camera.controls
    const target = c.getTarget(new THREE.Vector3())
    const look = target.clone().sub(c.getPosition(new THREE.Vector3())).normalize()
    if (!this.model || this.model.box.isEmpty()) return
    const { center, radius } = this.model.box.getBoundingSphere(new THREE.Sphere())
    // Just outside the model's near side: the far plane (1 km) must still reach its far side.
    const back = target.clone().sub(center).dot(look) + radius + 5
    const from = target.clone().addScaledVector(look, -back)
    await c.setLookAt(from.x, from.y, from.z, target.x, target.y, target.z, false)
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

  /** Colours the model's HVAC parts light blue: once per model (and theme), so it costs
   *  nothing while moving round. */
  private async paintHvac() {
    if (!this.model || !this.hvacIds.size) return
    await this.fragments.highlight(this.fill(hvacTint()), { [this.model.modelId]: this.hvacIds })
    await this.fragments.core.update(true)
  }

  private fill(color: THREE.Color): FRAGS.MaterialDefinition {
    return { color, opacity: 1, transparent: false, renderedFaces: FRAGS.RenderedFaces.TWO }
  }

  // ── Selection ────────────────────────────────────────────────────────────────
  async highlight(sel: Selection) {
    this.lastSel = sel
    if (!this.model) return
    const modelId = this.model.modelId
    // Put the last selected elements back: blue if HVAC, else their own colours.
    const prev = this.selectedLocal
    this.selectedLocal = []
    const prevHvac = prev.filter((id) => this.hvacIds.has(id))
    const prevPlain = prev.filter((id) => !this.hvacIds.has(id))
    if (prevHvac.length) await this.fragments.highlight(this.fill(hvacTint()), { [modelId]: new Set(prevHvac) })
    if (prevPlain.length) await this.fragments.resetHighlight({ [modelId]: new Set(prevPlain) })
    this.selectEdges.removeFromParent()
    this.grownEdges.removeFromParent()
    this.equipment.select(sel?.kind === 'equipment' ? sel.ids : [])
    this.equipment.selectDucts(sel?.kind === 'duct' ? sel.ids : [])
    this.equipment.selectFlex(sel?.kind === 'flex' ? sel.ids : [])
    this.selectedGuids = new Set(sel?.kind === 'ifc' ? sel.guids : [])
    for (const [guid, { mesh }] of this.grown) mesh.material = this.selectedGuids.has(guid) ? this.grownSelected : this.grownMaterial
    if (sel?.kind === 'ifc') {
      const ids = (await this.model.getLocalIdsByGuids(sel.guids)).filter((id): id is number => id !== null && id !== undefined)
      if (ids.length) {
        this.selectedLocal = ids
        await this.fragments.highlight(this.fill(selectTint()), { [modelId]: new Set(ids) })
        await this.outline(sel.guids)
      }
    }
    await this.fragments.core.update(true)
  }

  /** Draws green edges round the selected model elements (a grown duct's own mesh if it has
   *  one). Grown meshes are in our own scene space, the model's pieces in the model's, so each
   *  set gets its own lines. */
  private async outline(guids: string[]) {
    const model = this.model
    if (!model) return
    const grownParts: THREE.BufferGeometry[] = []
    const modelParts: THREE.BufferGeometry[] = []
    const plain: string[] = []
    for (const guid of guids) {
      const grown = this.grown.get(guid)
      if (grown) grownParts.push(new THREE.EdgesGeometry(grown.mesh.geometry, 30))
      else plain.push(guid)
    }
    const ids = (await model.getLocalIdsByGuids(plain)).filter((id): id is number => id !== null && id !== undefined)
    for (const meshes of ids.length ? await model.getItemsGeometry(ids) : []) {
      for (const m of meshes) {
        if (!m.positions || !m.indices) continue
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(m.positions), 3))
        g.setIndex(new THREE.BufferAttribute(m.indices, 1))
        modelParts.push(new THREE.EdgesGeometry(g, 30).applyMatrix4(m.transform))
        g.dispose()
      }
    }
    // The selection moved on while we read the geometry.
    const stale = guids.length !== this.selectedGuids.size || guids.some((g) => !this.selectedGuids.has(g))
    const merged = (parts: THREE.BufferGeometry[]) => {
      const arrays = parts.map((p) => p.getAttribute('position').array as Float32Array)
      parts.forEach((p) => p.dispose())
      const pos = new Float32Array(arrays.reduce((n, a) => n + a.length, 0))
      arrays.reduce((at, a) => (pos.set(a, at), at + a.length), 0)
      return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3))
    }
    const forModel = merged(modelParts)
    const forGrown = merged(grownParts)
    if (stale) return void (forModel.dispose(), forGrown.dispose())
    this.selectEdges.geometry.dispose()
    this.selectEdges.geometry = forModel
    this.grownEdges.geometry.dispose()
    this.grownEdges.geometry = forGrown
    model.object.add(this.selectEdges)
    this.grownGroup.add(this.grownEdges)
  }

  /** Selects what is under the cursor: placed equipment or an IFC element, the nearer. */
  private async pick(ev: PointerEvent) {
    // Equipment: our own ray. The model: That Open's GPU picker,
    // which sees only what is on screen (hidden layers are skipped).
    const add = ev.shiftKey || ev.ctrlKey || ev.metaKey
    const ray = this.rayAt(ev)
    // Placed items, duct runs and flex are ours: the nearest of them is the one picked.
    const placed = this.equipment.hit(ray)
    const run = this.equipment.hitDuct(ray)
    const flex = this.equipment.hitFlex(ray)
    const ours = [
      placed && { ...placed, kind: 'equipment' as const },
      run && { ...run, kind: 'duct' as const },
      flex && { ...flex, kind: 'flex' as const },
    ].filter((h) => h !== null).sort((a, b) => a.distance - b.distance)[0]
    const equipment = ours?.kind === 'equipment' ? ours : null
    const duct = ours && ours.kind !== 'equipment' ? ours : null
    const caster = this.components.get(OBC.Raycasters).get(this.world)
    const hit = (await caster.castRay({ items: [] })) as unknown as FRAGS.RaycastResult | null
    // Grown ducts are ours too (the picker does not see them).
    const grown = ray.intersectObjects(this.grownGroup.children.filter((m) => m.visible), false)[0]
    if (equipment && (!hit || equipment.distance <= hit.distance) && (!grown || equipment.distance <= grown.distance)) {
      return this.cb.onSelect({ kind: 'equipment', ids: [equipment.id] }, add)
    }
    if (duct && !equipment && (!hit || duct.distance <= hit.distance) && (!grown || duct.distance <= grown.distance)) {
      return this.cb.onSelect({ kind: duct.kind, ids: [duct.id] }, add)
    }
    if (grown && (!hit || grown.distance <= hit.distance)) {
      const { guid } = grown.object.userData as { guid: string }
      return this.cb.onSelect({ kind: 'ifc', guids: [guid] }, add)
    }
    if (!hit?.fragments) return this.cb.onSelect(null, add)
    const [guid] = await hit.fragments.getGuidsByLocalIds([hit.localId])
    this.cb.onSelect(guid ? { kind: 'ifc', guids: [guid] } : null, add)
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
    const y = storey.level + this.placing.aboveFloor
    const plane = this.workPlane(y)
    const at = this.rayAt(ev).ray.intersectPlane(plane, new THREE.Vector3())
    if (!at) return null
    at.y = y
    this.snapAt(at, ev, plane)
    const obstacles = [...(await this.getObstacles()), ...this.equipment.boxes()]
    return { at, storey, clear: isClear(at, this.placing.size, obstacles) }
  }

  // ── Ducting ──────────────────────────────────────────────────────────────────
  /** Starts or stops the duct tool; stopping keeps a run of two points or more. */
  setDucting(on: boolean) {
    this.finishDuct()
    this.ductTool = on
  }

  /** Ends the run being drawn: kept if it has a straight. */
  finishDuct() {
    const d = this.ducting
    this.ducting = null
    this.equipment.showDraft([])
    this.equipment.showSnap(null)
    this.cb.onDuctState(false, null)
    if (d && d.points.length > 1 && d.storey) this.cb.onDuct(d.points, d.storey.guid)
  }

  /** Takes back the last point of the run being drawn; false: no run to take from. */
  undoDuctPoint() {
    const d = this.ducting
    if (!d) return false
    d.points.pop()
    if (d.points.length < 2) this.ducting = null
    this.equipment.showDraft(d.points.length > 1 ? d.points : [])
    return true
  }

  private toScreen(p: THREE.Vector3) {
    const v = p.clone().project(this.world.camera.three)
    const r = this.world.renderer!.three.domElement.getBoundingClientRect()
    return new THREE.Vector2(r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height)
  }

  /** The storey a point at height `y` (viewer) is in: the open one, else the one its band holds. */
  private storeyAt(y: number) {
    const open = this.view === '3d' ? undefined : this.storeyOf(this.view)
    return open ?? this.focus ?? this.storeys.find((s) => y >= s.level - 0.01 && y < s.top) ?? this.storeys.at(-1) ?? null
  }

  /**
   * What a click with the duct tool would add, in any 2D view. Before a run: a start on an AHU
   * spigot or on any duct (a branch), else nothing. During one: the cursor on the view's plane
   * through the last point (squared to an axis with ortho), or, near a duct, a connection to it
   * (with a drop or rise first if it is at another height), which ends the run.
   */
  private ductPoint(ev: PointerEvent): { points: THREE.Vector3[]; snap: 'start' | 'connect' | null } | null {
    if (this.view === '3d') return null
    const ray = this.rayAt(ev).ray
    const pts = this.ducting?.points
    const last = pts?.at(-1)
    let free: THREE.Vector3 | null = null
    if (last) {
      const look = this.world.camera.three.getWorldDirection(new THREE.Vector3())
      free = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(look, last), new THREE.Vector3())
      if (!free) return null
      if (this.ortho) {
        const d = free.clone().sub(last)
        const axis = (['x', 'y', 'z'] as const).reduce((a, b) => (Math.abs(d[b]) > Math.abs(d[a]) ? b : a))
        for (const k of ['x', 'y', 'z'] as const) if (k !== axis) free[k] = last[k]
      }
    }
    const targets = last ? [] : [...this.equipment.spigots()]
    for (const [a, b] of this.equipment.ductSegments()) {
      const at = new THREE.Vector3()
      if (free) new THREE.Line3(a, b).closestPointToPoint(free, true, at)
      else ray.distanceSqToSegment(a, b, undefined, at)
      if (pts && at.distanceTo(pts[0]) < 0.3) continue // the duct this run starts from
      targets.push(at)
    }
    const from = free ? this.toScreen(free) : new THREE.Vector2(ev.clientX, ev.clientY)
    const near = targets
      .map((at) => ({ at, px: this.toScreen(at).distanceTo(from) }))
      .filter((c) => c.px <= PICK_PX)
      .sort((a, b) => a.px - b.px)[0]?.at
    if (!last) return near ? { points: [near], snap: 'start' } : null
    if (!near) return { points: [free!], snap: null }
    // At another height: across at the run's height first, then down (or up) into the duct.
    const elbow = new THREE.Vector3(near.x, last.y, near.z)
    return { points: Math.abs(near.y - last.y) > 0.01 && elbow.distanceTo(last) > 0.01 ? [elbow, near] : [near], snap: 'connect' }
  }

  /** Keeps the rotate buttons on the hovered item's middle (after every render). */
  private placeRotateButtons() {
    const b = this.rotateButtons
    const it = this.hoverId && this.view !== '3d' && !this.placing && !this.measuring && !this.ductTool ? this.equipment.get(this.hoverId) : null
    if (!it || it.kind === 'diffuser') return void (b.hidden = true) // a square diffuser looks the same turned
    b.hidden = false
    if (!it) return
    const p = this.toScreen(it.at.setY(it.at.y + it.size.h / 2))
    const rect = this.world.renderer!.three.domElement.getBoundingClientRect()
    b.style.left = `${p.x - rect.left}px`
    b.style.top = `${p.y - rect.top}px`
  }

  /** Warning triangles: about 32 px in 2D (the orthographic camera draws sprites in metres). */
  private sizeWarnings() {
    const cam = this.world.camera.three
    if (!(cam instanceof THREE.OrthographicCamera)) return this.equipment.setWarningSize(0.05)
    const mPerPx = (cam.top - cam.bottom) / cam.zoom / this.world.renderer!.three.domElement.clientHeight
    this.equipment.setWarningSize(32 * mPerPx)
  }

  /** The plane the cursor works on in a 2D view: level `y` from above or below. */
  private workPlane(y: number) {
    const look = this.world.camera.three.getWorldDirection(new THREE.Vector3())
    // shortcut: from a side the depth is the model's middle, until ducts take depth from a pick.
    return Math.abs(look.y) > 0.9
      ? new THREE.Plane(new THREE.Vector3(0, 1, 0), -y)
      : new THREE.Plane().setFromNormalAndCoplanarPoint(look, this.model?.box.getCenter(new THREE.Vector3()) ?? new THREE.Vector3())
  }

  /** With snapping on, lines `at` (on `plane`, under the cursor) up with the items on show but
   *  `skip`. */
  private snapAt(at: THREE.Vector3, ev: PointerEvent, plane: THREE.Plane, skip: string[] = [], axes?: ('x' | 'y' | 'z')[]) {
    if (!this.snap) return
    const a = this.rayAt(ev).ray.intersectPlane(plane, new THREE.Vector3())
    const b = this.rayAt({ clientX: ev.clientX + SNAP_PX, clientY: ev.clientY }).ray.intersectPlane(plane, new THREE.Vector3())
    if (!a || !b) return
    snapAlign(at, this.equipment.centres(skip), plane.normal, a.distanceTo(b), axes)
  }

  // ── Measuring ────────────────────────────────────────────────────────────────
  /** Starts or stops the measure tool; either way clears the last reading. */
  setMeasuring(on: boolean) {
    this.measuring = on
    this.measureFrom = null
    this.showMeasure(null)
    this.cb.onMeasure(null)
  }

  /** The point under the cursor at floor level (from above or below) of the open storey. */
  private measurePoint(ev: PointerEvent) {
    const storey = this.view === '3d' ? undefined : (this.storeyOf(this.view) ?? this.focus)
    if (!storey) return null
    const plane = this.workPlane(storey.level)
    const at = this.rayAt(ev).ray.intersectPlane(plane, new THREE.Vector3())
    if (at) this.snapAt(at, ev, plane, [], ['x', 'y', 'z'])
    return at && { at }
  }

  /** The measure line from `a` to `b`, labelled with its length; null: none. */
  private showMeasure(a: THREE.Vector3 | null, b?: THREE.Vector3) {
    this.equipment.showMeasure(a, b)
    this.measureMid = a && b ? a.clone().add(b).multiplyScalar(0.5) : null
    if (a && b) this.measureLabel.textContent = `${a.distanceTo(b).toFixed(3)} m`
    this.placeMeasureLabel()
  }

  /** Keeps the label on the line's middle as the camera moves (after every render). */
  private placeMeasureLabel() {
    const label = this.measureLabel
    label.hidden = !this.measureMid
    if (!this.measureMid) return
    const p = this.measureMid.clone().project(this.world.camera.three)
    const canvas = this.world.renderer!.three.domElement
    label.style.left = `${((p.x + 1) / 2) * canvas.clientWidth}px`
    label.style.top = `${((1 - p.y) / 2) * canvas.clientHeight}px`
  }

  private reading(a: THREE.Vector3, b: THREE.Vector3, live: boolean): Measure {
    return { d: a.distanceTo(b), dx: b.x - a.x, dy: -(b.z - a.z), dz: b.y - a.y, live }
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
  private rayAt(ev: { clientX: number; clientY: number }) {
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
    // Dragging placed items in a 2D view: the one pressed, or the whole selection if it is in it.
    // Caught on the parent in the capture phase so the camera never sees the press and does not pan.
    type Drag = { id: string; from: Map<string, THREE.Vector3>; sizes: Map<string, Equipment['size']>; plane: THREE.Plane; start: THREE.Vector3; x: number; y: number; delta: THREE.Vector3 | null }
    let drag: Drag | null = null
    canvas.parentElement!.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0 || e.target !== canvas || this.view === '3d' || this.placing || this.measuring || this.ductTool) return
        const hit = this.equipment.hit(this.rayAt(e))
        const item = hit && this.equipment.get(hit.id)
        if (!item) return
        e.stopPropagation()
        const look = this.world.camera.three.getWorldDirection(new THREE.Vector3())
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(look, item.at)
        const start = this.rayAt(e).ray.intersectPlane(plane, new THREE.Vector3())
        if (!start) return
        const ids = this.equipment.selected.has(hit.id) ? [...this.equipment.selected] : [hit.id]
        const from = new Map<string, THREE.Vector3>()
        const sizes = new Map<string, Equipment['size']>()
        for (const id of ids) {
          const it = this.equipment.get(id)
          if (it) from.set(id, it.at), sizes.set(id, it.size)
        }
        drag = { id: hit.id, from, sizes, plane, start, x: e.clientX, y: e.clientY, delta: null }
        canvas.setPointerCapture(e.pointerId)
      },
      { capture: true },
    )
    canvas.addEventListener('pointermove', async (e) => {
      const d = drag
      if (d) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= CLICK_SLOP && !d.delta) return // a click, not a drag
        const at = this.rayAt(e).ray.intersectPlane(d.plane, new THREE.Vector3())
        if (!at) return
        // Snap the pressed item; the rest follow it. From a side it moves up and down too, its
        // underside lining up with others'; from above or below its height stays.
        const grabbed = d.from.get(d.id)!
        const moved = at.sub(d.start).add(grabbed)
        if (Math.abs(d.plane.normal.y) > 0.9) moved.y = grabbed.y
        this.snapAt(moved, e, d.plane, [...d.from.keys()], ['x', 'y', 'z'])
        const delta = moved.sub(grabbed)
        const obstacles = [...(await this.getObstacles()), ...this.equipment.boxes([...d.from.keys()])]
        if (drag !== d) return // released while the obstacles loaded
        const clear = [...d.from].every(([id, a]) => isClear(a.clone().add(delta), d.sizes.get(id)!, obstacles))
        d.delta = delta // dropped on a clash it still moves, and stays red
        this.equipment.dragTo(d.from, delta, clear)
        this.cb.onPreview(clear ? 'clear' : 'clash')
        return
      }
      if (this.measuring) {
        const p = this.measurePoint(e)
        if (p && this.measureFrom) {
          this.showMeasure(this.measureFrom, p.at)
          this.cb.onMeasure(this.reading(this.measureFrom, p.at, true))
        }
        return
      }
      if (this.ductTool) {
        const p = this.ductPoint(e)
        this.equipment.showSnap(p?.snap ? p.points.at(-1)! : null)
        if (this.ducting && p) this.equipment.showDraft([...this.ducting.points, ...p.points])
        this.cb.onDuctState(!!this.ducting, p?.snap ?? null)
        return
      }
      if (!this.placing) {
        if (this.view === '3d') return
        this.hoverId = this.equipment.hit(this.rayAt(e))?.id ?? null
        return
      }
      const mine = ++moveToken
      const p = await this.previewAt(e)
      if (mine !== moveToken) return // a newer move already answered
      if (!p || !this.placing) {
        this.equipment.hidePreview()
        this.cb.onPreview(null)
        return
      }
      this.equipment.showPreview(p.at, this.placing.size, p.clear, this.placing.kind)
      this.cb.onPreview(p.clear ? 'clear' : 'clash')
    })
    canvas.addEventListener('pointerleave', (e) => {
      if (!this.rotateButtons.contains(e.relatedTarget as Node)) this.hoverId = null
      moveToken++
      this.equipment.hidePreview()
      this.cb.onPreview(null)
    })
    canvas.addEventListener('pointerup', async (e) => {
      if (drag && e.button === 0) {
        const { from, delta } = drag
        drag = null
        this.equipment.dragTo(from, null)
        this.cb.onPreview(null)
        if (delta) this.cb.onMove([...from].map(([id, at]) => ({ id, at: at.clone().add(delta) })))
        else this.pick(e) // a click: select as before, Shift adds
        return
      }
      if (!down || e.button !== 0) return
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
      down = null
      if (moved > CLICK_SLOP) return
      if (this.measuring) {
        const p = this.measurePoint(e)
        if (!p) return
        if (!this.measureFrom) {
          this.measureFrom = p.at
          this.showMeasure(null)
          return
        }
        this.showMeasure(this.measureFrom, p.at)
        this.cb.onMeasure(this.reading(this.measureFrom, p.at, false))
        this.measureFrom = null
        return
      }
      if (this.ductTool) {
        const p = this.ductPoint(e)
        if (!p) return
        const pts = this.ducting?.points
        if (!pts) this.ducting = { points: p.points, storey: this.storeyAt(p.points[0].y) }
        // A double-click's second press adds nothing.
        else for (const at of p.points) if (pts.at(-1)!.distanceTo(at) > 0.01) pts.push(at)
        if (pts && p.snap === 'connect') this.finishDuct()
        else this.cb.onDuctState(true, null)
        return
      }
      if (!this.placing) return void this.pick(e)
      const p = await this.previewAt(e)
      // Placed even where it clashes: it stays red until moved clear.
      if (p && this.placing) this.cb.onPlace(this.placing.kind, p.at, p.storey.guid)
    })
    canvas.addEventListener('dblclick', () => this.ductTool && this.finishDuct())
  }

  dispose() {
    this.measureLabel.remove()
    this.rotateButtons.remove()
    this.stopTheme()
    this.resizeWatch.disconnect()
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
