// Shapes shared by the app, the viewer and the server API.

/** What the server read from the IFC with IfcOpenShell (server/app/ifc.py). */
export interface ModelInfo {
  id: string
  name: string
  schema: string
  project: string | null
  application: string | null
  storeys: StoreyInfo[]
  layers: { ifcClass: string; count: number }[]
  /** Air terminals (diffusers, grilles) already in the model. */
  terminals: TerminalInfo[]
}

/** An air terminal the IFC already has, with its airflow if the file gives one. */
export interface TerminalInfo {
  guid: string
  name: string | null
  type: string | null
  storeyGuid: string | null
  airflow: {
    /** The property it came from, e.g. "Flow". */
    property: string
    /** As written in the file, in `unit`. */
    value: number
    /** null: the file gives a plain number with no unit (Revit often does). */
    unit: string | null
    /** Litres per second, when the unit is known. */
    lps: number | null
  } | null
}

/** A duct's cross-section, in millimetres. */
export type DuctSize = { shape: 'rectangular'; widthMm: number; heightMm: number } | { shape: 'round'; diameterMm: number }

/** A duct made bigger by "Increase size" (server/app/resize.py). Never saved. */
export interface GrowResult {
  guid: string
  /** How many times it was pressed. */
  steps: number
  before: DuctSize
  after: DuctSize
  /** The new shape: IFC world coordinates (metres, Z up), three per vertex; three vertex indices per triangle. */
  verts: number[]
  faces: number[]
}

export interface StoreyInfo {
  id: number
  guid: string
  name: string
  /** Floor level, metres, IFC world Z; null when the file does not say. */
  elevation: number | null
}

/** One element's data for the properties panel (server/app/ifc.py `element`). */
export interface ElementData {
  id: number
  guid: string
  ifcClass: string
  name: string | null
  predefinedType: string | null
  type: string | null
  storey: string | null
  material: string | null
  attributes: Record<string, unknown>
  sets: Record<string, Record<string, unknown>>
}

/** Obstacles are for the dev canvas: plain boxes to design around, never exported. */
export type EquipmentKind = 'diffuser' | 'ahu' | 'obstacle'

/** A diffuser or AHU the user placed. Kept apart from the IFC: it survives a model swap. */
export interface Equipment {
  id: string
  kind: EquipmentKind
  name: string
  storeyGuid: string
  /** Centre of the underside, metres, IFC world coordinates (Z up): the same in any
   * revision of the model, and what the export writes. */
  at: { x: number; y: number; z: number }
  /** Metres: width (along X), depth (along Y), height. */
  size: { w: number; d: number; h: number }
  airflowLps: number | null
  /** Turned about the vertical, degrees (90° steps); missing: 0. An AHU's supply spigot is on its +X face. */
  rot?: number
}

/** A duct run (a branch) drawn by the user: a centreline, IFC world coordinates (Z up), metres.
 *  Kept on the client only until Design sizes it. */
export interface Duct {
  id: string
  storeyGuid: string
  points: { x: number; y: number; z: number }[]
  /** The branch's number (see branches.ts); each straight is a section of it. */
  branch: number
}

/** The collapsible "User inputs" panel. */
export interface Inputs {
  /** Airflow of each new diffuser (L/s). */
  diffuserAirflow: number
  /** Square diffuser face (mm). */
  diffuserSize: number
  /** Underside of new diffusers above the storey floor (m): the ceiling. */
  ceilingHeight: number
  /** New AHUs, plan size and height (mm). */
  ahuWidth: number
  ahuDepth: number
  ahuHeight: number
  /** New obstacles on the dev canvas (mm): length along X, width along Y, height. */
  obstacleLength: number
  obstacleWidth: number
  obstacleHeight: number
}

export const DEFAULT_INPUTS: Inputs = {
  diffuserAirflow: 100,
  diffuserSize: 600,
  ceilingHeight: 2.7,
  ahuWidth: 2000,
  ahuDepth: 1000,
  ahuHeight: 1200,
  obstacleLength: 2000,
  obstacleWidth: 1000,
  obstacleHeight: 1000,
}

/** Plenum box above a diffuser face (m): the diffuser's height in the model. */
export const DIFFUSER_DEPTH = 0.3

/** What is picked: an IFC element (by GlobalId), placed items, duct runs, or flex (by its diffuser's id). */
/** Model elements: every selected guid, the last clicked last (its properties show). */
export type Selection = { kind: 'ifc'; guids: string[] } | { kind: 'equipment'; ids: string[] } | { kind: 'duct'; ids: string[] } | { kind: 'flex'; ids: string[] } | null

/** The open view: 3D, a storey plan (storey guid) or a side. */
export type ViewId = '3d' | `plan:${string}` | `bottom:${string}` | 'front' | 'back' | 'left' | 'right'
