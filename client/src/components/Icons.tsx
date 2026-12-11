// Line icons on a 16px grid, drawn like plan symbols: 1.5px stroke, currentColor.
import type { ReactNode } from 'react'

const Svg = ({ children }: { children: ReactNode }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {children}
  </svg>
)

/** Down arrow: bring a model in. */
export const ImportIcon = () => (
  <Svg>
    <path d="M8 2.5v11M3.5 9L8 13.5 12.5 9" />
  </Svg>
)

/** Up arrow: send the model out. */
export const ExportIcon = () => (
  <Svg>
    <path d="M8 13.5v-11M3.5 7L8 2.5 12.5 7" />
  </Svg>
)

/** Ceiling diffuser as on a plan: square with its diagonals. */
export const DiffuserIcon = () => (
  <Svg>
    <rect x="2.5" y="2.5" width="11" height="11" />
    <path d="M2.5 2.5l11 11M13.5 2.5l-11 11" />
  </Svg>
)

/** AHU: square casing with a fan wheel (hub, rim and blades). */
export const AhuIcon = () => (
  <Svg>
    <rect x="1.5" y="1.5" width="13" height="13" rx="1.5" />
    <circle cx="8" cy="8" r="4.5" />
    <circle cx="8" cy="8" r="1.2" />
    <path d="M8 3.5v3.3M8 9.2v3.3M3.5 8h3.3M9.2 8h3.3M4.8 4.8l2.35 2.35M8.85 8.85l2.35 2.35M11.2 4.8L8.85 7.15M7.15 8.85L4.8 11.2" strokeWidth="1" />
  </Svg>
)

/** Ducting: a segmented elbow with a flange at each end. */
export const DuctIcon = () => (
  <Svg>
    <path d="M3 13V9a6 6 0 0 1 6-6h4" />
    <path d="M7 13v-3.5A2.5 2.5 0 0 1 9.5 7H13" />
    <path d="M2 13.5h6M13.5 2v6" />
    <path d="M3.9 6.1L7.4 8.3M6.1 3.9l2.2 3.5" strokeWidth="1" />
  </Svg>
)

/** Measure: a tape rule with ticks. */
export const MeasureIcon = () => (
  <Svg>
    <path d="M1.5 6h13v4h-13z" />
    <path d="M4.5 6v2M8 6v2.5M11.5 6v2" strokeWidth="1" />
  </Svg>
)

/** Snap: a right angle with its arc, like a drafting square. */
export const SnapIcon = () => (
  <Svg>
    <path d="M3 2v6.5a5 5 0 0 0 10 0V2h-3v6.5a2 2 0 0 1-4 0V2z" />
    <path d="M3 5h3M10 5h3" />
  </Svg>
)

/** Ortho: a right angle with its square mark. */
export const OrthoIcon = () => (
  <Svg>
    <path d="M3 2.5v11h11" />
    <path d="M3 9.5h4v4" />
  </Svg>
)

/** Select: an arrow pointer. */
export const SelectIcon = () => (
  <Svg>
    <path d="M3.5 2l9 5.2-4 1-2 3.8z" />
  </Svg>
)

/** User inputs: sliders. */
export const SlidersIcon = () => (
  <Svg>
    <path d="M2 4.5h7M12 4.5h2M2 11.5h2M7 11.5h7" />
    <circle cx="10.5" cy="4.5" r="1.5" />
    <circle cx="5.5" cy="11.5" r="1.5" />
  </Svg>
)

/** Controls: a keyboard. */
export const KeyboardIcon = () => (
  <Svg>
    <rect x="1.5" y="4" width="13" height="8.5" rx="1.5" />
    <path d="M4.5 7h.01M7 7h.01M9.5 7h.01M12 7h.01M5 10h6" />
  </Svg>
)

/** Chevron; points up, rotate with CSS for down. */
export const ChevronIcon = () => (
  <Svg>
    <path d="M4.5 10l3.5-3.5 3.5 3.5" />
  </Svg>
)

/** Drag grip: six dots. */
export const GripIcon = () => (
  <Svg>
    <path d="M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01" strokeWidth="2" />
  </Svg>
)

/** Design: a route sized end to end. */
export const DesignIcon = () => (
  <Svg>
    <circle cx="3.5" cy="12.5" r="1.5" />
    <circle cx="12.5" cy="3.5" r="1.5" />
    <path d="M5 12.5h3.5V3.5H11" />
  </Svg>
)

export const SunIcon = () => (
  <Svg>
    <circle cx="8" cy="8" r="3" />
    <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1" />
  </Svg>
)

export const MoonIcon = () => (
  <Svg>
    <path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z" />
  </Svg>
)

/** Zoom to fit: four corners. */
export const FitIcon = () => (
  <Svg>
    <path d="M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5" />
  </Svg>
)

/** 3D: isometric box. */
export const CubeIcon = () => (
  <Svg>
    <path d="M8 1.5l5.5 3v7L8 14.5l-5.5-3v-7zM2.5 4.5L8 7.5l5.5-3M8 7.5v7" />
  </Svg>
)

export type Face = 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right'

// Front square (2,5.5)-(10.5,14); the back square sits 3.5 up and right of it.
const FACES: Record<Face, string> = {
  top: 'M2 5.5L5.5 2H14l-3.5 3.5z',
  bottom: 'M2 14l3.5-3.5H14L10.5 14z',
  front: 'M2 5.5h8.5V14H2z',
  back: 'M5.5 2H14v8.5H5.5z',
  left: 'M2 5.5L5.5 2v8.5L2 14z',
  right: 'M10.5 5.5L14 2v8.5L10.5 14z',
}
const HIDDEN: Face[] = ['bottom', 'back', 'left']

/** A side view: a see-through cube with the face you look at filled blue; hidden edges dotted. */
export const ViewCubeIcon = ({ face }: { face: Face }) => (
  <Svg>
    <path d={FACES[face]} fill="var(--accent)" fillOpacity={HIDDEN.includes(face) ? 0.35 : 0.75} stroke="none" />
    <path d="M5.5 10.5V2M5.5 10.5H14M5.5 10.5L2 14" strokeWidth="1" strokeDasharray="0.1 2" />
    <path d="M2 5.5h8.5V14H2zM2 5.5L5.5 2H14l-3.5 3.5M14 2v8.5L10.5 14" />
  </Svg>
)

/** Show or hide a side panel: a window with that side's column marked. */
export const PanelIcon = ({ side }: { side: 'left' | 'right' }) => (
  <Svg>
    <rect x="2" y="3" width="12" height="10" rx="1" />
    <path d={side === 'left' ? 'M6 3v10' : 'M10 3v10'} />
  </Svg>
)

/** System stats: bars. */
export const StatsIcon = () => (
  <Svg>
    <path d="M3 13.5V9M8 13.5V3M13 13.5V6.5" />
  </Svg>
)

/** Layers: three stacked sheets. */
export const LayersIcon = () => (
  <Svg>
    <path d="M8 2.5l6 3-6 3-6-3zM2 8.5l6 3 6-3M2 11l6 3 6-3" />
  </Svg>
)

/** Obstacle: a hatched block. */
export const ObstacleIcon = () => (
  <Svg>
    <rect x="2.5" y="4.5" width="11" height="7" />
    <path d="M2.5 9.5l5-5M6.5 11.5l7-7M10.5 11.5l3-3" />
  </Svg>
)

/** Warnings: a triangle with a mark. */
export const WarningIcon = () => (
  <Svg>
    <path d="M8 2L14.5 13.5h-13z" />
    <path d="M8 6.5v3.5M8 12h.01" />
  </Svg>
)

/** Properties: an info mark. */
export const InfoIcon = () => (
  <Svg>
    <circle cx="8" cy="8" r="6" />
    <path d="M8 7.5v3.5M8 5h.01" />
  </Svg>
)

/** Visibility: open eye (shown), struck through (hidden), half-lidded (some hidden). */
export const EyeIcon = ({ state }: { state: 'on' | 'off' | 'some' }) => (
  <Svg>
    {state === 'some' ? (
      <path d="M1.5 8.5c2 2.7 4.2 4 6.5 4s4.5-1.3 6.5-4M1.5 8.5h13M8 8.5v2" />
    ) : (
      <>
        <path d="M1.5 8C3.5 5 5.7 3.5 8 3.5S12.5 5 14.5 8c-2 3-4.2 4.5-6.5 4.5S3.5 11 1.5 8z" />
        <circle cx="8" cy="8" r="2" />
        {state === 'off' && <path d="M2.5 13.5l11-11" />}
      </>
    )}
  </Svg>
)

/** Model tree: a parent node branching down to two children. */
export const TreeIcon = () => (
  <Svg>
    <rect x="2" y="1.5" width="5" height="4" rx="1" />
    <rect x="9" y="6.5" width="5" height="3.5" rx="1" />
    <rect x="9" y="11" width="5" height="3.5" rx="1" />
    <path d="M4.5 5.5v7.25H9M4.5 8.25H9" />
  </Svg>
)

/** Expand all: two chevrons opening down. */
export const ExpandAllIcon = () => (
  <Svg>
    <path d="M4.5 4l3.5 3.5L11.5 4M4.5 8.5L8 12l3.5-3.5" />
  </Svg>
)

/** Collapse all: two chevrons closing up. */
export const CollapseAllIcon = () => (
  <Svg>
    <path d="M4.5 7.5L8 4l3.5 3.5M4.5 12L8 8.5l3.5 3.5" />
  </Svg>
)

/** Tray with an arrow out: start from a file. */
export const UploadIcon = () => (
  <Svg>
    <path d="M8 10.5v-8M4.5 6L8 2.5 11.5 6M2.5 10v3.5h11V10" />
  </Svg>
)

/** Folder: open a saved project. */
export const FolderIcon = () => (
  <Svg>
    <path d="M1.5 4v9.5h13v-8H7.5L6 4zM1.5 7h13" />
  </Svg>
)

/** Four tiles: start from a template. */
export const TemplateIcon = () => (
  <Svg>
    <path d="M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z" />
  </Svg>
)

export const SearchIcon = () => (
  <Svg>
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.3 10.3l3.2 3.2" />
  </Svg>
)

/** Three dots: more actions. */
export const MoreIcon = () => (
  <Svg>
    <path d="M3.5 8h.01M8 8h.01M12.5 8h.01" strokeWidth="2.5" />
  </Svg>
)

/** Left arrow: back. */
export const BackIcon = () => (
  <Svg>
    <path d="M13.5 8h-11M6.5 4L2.5 8l4 4" />
  </Svg>
)
