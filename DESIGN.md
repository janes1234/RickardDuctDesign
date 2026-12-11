---
version: alpha
name: Drafting Table
description: >-
  Design system for the even-pressure duct design app. A technical-drawing register:
  drafting-film paper, graphite ink, one blueprint-blue accent for whatever the engineer
  is acting on right now. Built for speed and for long sessions of precise numeric work.
colors:
  # Light: drafting film and graphite
  primary: "#1A5BB0"
  primary-hover: "#164E98"
  primary-tint: "#DFE8F5"
  on-primary: "#FFFFFF"
  paper: "#F4F2EC"
  canvas: "#CDD0D3"
  surface: "#FBFAF7"
  sunk: "#ECE9E1"
  hairline: "#D9D5CA"
  rule: "#ABA698"
  ink: "#1E2226"
  ink-muted: "#5F6468"
  icon: "#5F6468"
  redline: "#B4231C"
  redline-tint: "#F8E1DE"
  stamp: "#2E6B3B"
  stamp-tint: "#DEEBDF"
  ochre: "#7A5400"
  ochre-tint: "#F3E8CC"
  badge: "#D4A20A"
  on-badge: "#1E2226"
  # Dark: graphite model space
  dark-primary: "#64A2F2"
  dark-primary-hover: "#86B7F5"
  dark-paper: "#1C1F22"
  dark-surface: "#24282C"
  dark-sunk: "#181A1D"
  dark-hairline: "#353A40"
  dark-ink: "#E8E5DD"
  dark-ink-muted: "#9EA2A5"
  dark-redline: "#F07468"
  dark-stamp: "#7CC58A"
  dark-ochre: "#E2B954"
typography:
  display:
    fontFamily: IBM Plex Sans
    fontSize: 23px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.01em
  heading:
    fontFamily: IBM Plex Sans
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: IBM Plex Sans
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: IBM Plex Sans
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.3
  label-caps:
    fontFamily: IBM Plex Sans
    fontSize: 11px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: 0.06em
  unit:
    fontFamily: IBM Plex Sans
    fontSize: 11px
    fontWeight: 400
    lineHeight: 1.2
  numeric:
    fontFamily: IBM Plex Mono
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: '"zero" 1'
  numeric-strong:
    fontFamily: IBM Plex Mono
    fontSize: 13px
    fontWeight: 600
    lineHeight: 1.45
    fontFeature: '"zero" 1'
  numeric-sm:
    fontFamily: IBM Plex Mono
    fontSize: 11px
    fontWeight: 400
    lineHeight: 1.2
rounded:
  none: 0px
  sm: 2px
  md: 4px
  lg: 10px
  full: 9999px
spacing:
  base: 4px
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  row: 28px
  toolbar: 40px
components:
  app:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
  page-title:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.display}"
  section-heading:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.heading}"
  column-header:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
  group-label:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-caps}"
  unit-label:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.unit}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    height: 28px
    padding: 12px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.on-primary}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    height: 28px
    padding: 12px
  button-secondary-hover:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.ink}"
  tool-button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.icon}"
    rounded: "{rounded.sm}"
    size: 32px
  tool-button-active:
    backgroundColor: "{colors.primary-tint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    size: 32px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.numeric}"
    rounded: "{rounded.sm}"
    height: 24px
    padding: 4px
  input-error:
    backgroundColor: "{colors.redline-tint}"
    textColor: "{colors.redline}"
    typography: "{typography.numeric}"
    rounded: "{rounded.sm}"
  cell-calculated:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.ink}"
    typography: "{typography.numeric}"
    height: "{spacing.row}"
  cell-flagged:
    backgroundColor: "{colors.redline-tint}"
    textColor: "{colors.redline}"
    typography: "{typography.numeric-strong}"
  cell-in-band:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.stamp}"
    typography: "{typography.numeric}"
  row-selected:
    backgroundColor: "{colors.primary-tint}"
    textColor: "{colors.ink}"
  link-accent:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    typography: "{typography.label}"
  banner-error:
    backgroundColor: "{colors.redline-tint}"
    textColor: "{colors.redline}"
    rounded: "{rounded.md}"
    padding: "{spacing.sm}"
  banner-ok:
    backgroundColor: "{colors.stamp-tint}"
    textColor: "{colors.stamp}"
    rounded: "{rounded.md}"
    padding: "{spacing.sm}"
  banner-warning:
    backgroundColor: "{colors.ochre-tint}"
    textColor: "{colors.ochre}"
    rounded: "{rounded.md}"
    padding: "{spacing.sm}"
  chip:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.ink}"
    typography: "{typography.numeric-sm}"
    rounded: "{rounded.full}"
    padding: 4px
  tooltip:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "{spacing.xs}"
  dialog:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "{spacing.lg}"
  divider:
    backgroundColor: "{colors.hairline}"
    textColor: "{colors.ink}"
    height: 1px
  rule-strong:
    backgroundColor: "{colors.rule}"
    textColor: "{colors.ink}"
    height: 1px
  canvas:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.none}"
  duct-line:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    width: 3px
  dynamic-input:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.numeric}"
    rounded: "{rounded.sm}"
    padding: "{spacing.xs}"
  toolbar:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    height: "{spacing.toolbar}"
    padding: "{spacing.xs}"
  viewport:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
  count-badge:
    backgroundColor: "{colors.badge}"
    textColor: "{colors.on-badge}"
    typography: "{typography.numeric-sm}"
    rounded: "{rounded.full}"
  # Launcher (start screen)
  drop-zone:
    backgroundColor: "{colors.primary-tint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: 28px
  action-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "{spacing.xl}"
  project-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    padding: "{spacing.lg}"
  status-pill-done:
    backgroundColor: "{colors.stamp-tint}"
    textColor: "{colors.stamp}"
    typography: "{typography.body}"
    rounded: "{rounded.full}"
    padding: 4px
  status-pill-todo:
    backgroundColor: "{colors.ochre-tint}"
    textColor: "{colors.ochre}"
    typography: "{typography.body}"
    rounded: "{rounded.full}"
    padding: 4px
  search-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    height: 44px
    padding: "{spacing.md}"
  # Dark theme
  dark-app:
    backgroundColor: "{colors.dark-paper}"
    textColor: "{colors.dark-ink}"
    typography: "{typography.body}"
  dark-panel:
    backgroundColor: "{colors.dark-surface}"
    textColor: "{colors.dark-ink}"
    rounded: "{rounded.md}"
  dark-unit-label:
    backgroundColor: "{colors.dark-surface}"
    textColor: "{colors.dark-ink-muted}"
    typography: "{typography.unit}"
  dark-button-primary:
    backgroundColor: "{colors.dark-primary}"
    textColor: "{colors.dark-paper}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
  dark-button-primary-hover:
    backgroundColor: "{colors.dark-primary-hover}"
    textColor: "{colors.dark-paper}"
  dark-cell-calculated:
    backgroundColor: "{colors.dark-sunk}"
    textColor: "{colors.dark-ink}"
    typography: "{typography.numeric}"
  dark-cell-flagged:
    backgroundColor: "{colors.dark-surface}"
    textColor: "{colors.dark-redline}"
    typography: "{typography.numeric-strong}"
  dark-cell-in-band:
    backgroundColor: "{colors.dark-surface}"
    textColor: "{colors.dark-stamp}"
    typography: "{typography.numeric}"
  dark-banner-warning:
    backgroundColor: "{colors.dark-surface}"
    textColor: "{colors.dark-ochre}"
    rounded: "{rounded.md}"
  dark-divider:
    backgroundColor: "{colors.dark-hairline}"
    textColor: "{colors.dark-ink}"
    height: 1px
  dark-link-accent:
    backgroundColor: "{colors.dark-surface}"
    textColor: "{colors.dark-primary}"
    typography: "{typography.label}"
  dark-tooltip:
    backgroundColor: "{colors.dark-ink}"
    textColor: "{colors.dark-paper}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
---

## Overview

This is a tool for HVAC engineers sizing supply ducts so every diffuser sees the same static
pressure. They use it at a desk, for hours, entering and checking numbers to one decimal place,
and tracing duct runs over architects' floor plans. The reference they already trust is AutoCAD
and DraftSight: keyboard-first, crosshair cursor, snap markers, typed lengths. The app should
feel like a well-kept drafting table, not like a SaaS dashboard.

**The direction is Drafting Table.** Drafting-film paper, graphite ink, hairline rules, square
corners, monospace figures, and one blueprint-blue accent. It is deliberately quiet so the
drawing and the numbers are the loudest things on screen.

**What it gives up:** softness and first-glance friendliness. There are no illustrations, no
rounded cards, no gradients, no celebratory motion. The one exception is the launcher (start screen), which is
a doorway rather than a workspace: it may use larger type, 10px cards and 44px targets. A casual visitor may find it austere; an
engineer on their fourth hour should find it calm and fast.

**Speed is a design value, not just an engineering one.** Every rule below is checked against
"does this make the tool feel or be slower?". Results recalculate on every keystroke and
appear instantly; the interface never waits on itself, never animates numbers, and never puts
a transition between the user and the thing they asked for.

## Colors

Two families: **paper and graphite** for everything, and **one accent** for the act of drafting.

- **Paper (#F4F2EC)** is the background: a warm off-white like drafting film, never pure
  white. White floor plans and printed drawings sit on it without glare, and pure white is
  reserved for nothing.
- **Canvas (#CDD0D3)** is behind the model in the light theme: a cool mid-grey, so white
  walls and slabs read against it. In the dark theme the canvas is dark paper.
- **Surface (#FBFAF7)** lifts panels, the table and dialogs one step above paper. Depth comes
  from this tonal step and a hairline, not from shadow.
- **Sunk (#ECE9E1)** marks calculated, read-only cells: the engineer can see at a glance which
  numbers they own and which the engine owns.
- **Ink (#1E2226)** is graphite with a faint cool cast, like a 2H lead: the colour of text and
  of ducts on the canvas. **Ink-muted (#5F6468)** is for units, labels, and the floor-plan
  linework, which must recede behind the ducts. It is also the **icon** tone in light: a
  symbol in full ink on near-white shouts louder than the text beside it. In dark, icons stay ink.
- **Hairline (#D9D5CA)** and **rule (#ABA698)** are the drafting rules: hairline between rows,
  rule under headers and around the canvas.

**Blueprint blue (#1A5BB0)** is the single accent, after the blue of the blueprint and the
draftsman's blue pencil. Its one job is *what you are acting on now*: the active tool, the line being
drawn, snap markers, the selected duct, and the one primary button per view. It is never used
for status, never as a large fill, and should cover under 5% of any screen. **Primary-tint
(#DFE8F5)** is its selection fill (selected rows, the active tool's background).

Status colours are taken from drawing-office practice, not from a stock palette:

- **Redline (#B4231C)**: the reviewer's red pen. Failed checks, invalid input, errors.
  A redline value is always also **bold** and usually carries a
  message; colour is never the only signal.
- **Stamp green (#2E6B3B)**: the "approved" stamp. Only for values that meet a target
  (Ps within band). Never for decoration.
- **Ochre (#7A5400)**: notes and warnings that are not failures.

**Brand indigo (#4B3FD8; #7D72F0 on dark)** is the company mark's colour: a four-arm swirl
of spiralling strands. It appears only in the logo (top bar, loading screen) and is never used for UI, so
it never competes with blueprint blue, which sits clearly bluer (less violet) than it.

**Dark theme (graphite model space).** AutoCAD users work on a dark model space, so dark is a
first-class theme, not an inversion. Paper becomes **#1C1F22**, surface **#24282C**, sunk
**#181A1D**; ink becomes paper-tinted **#E8E5DD**. The accent brightens to **#64A2F2** with
graphite text on it; redline, stamp and ochre brighten to **#F07468**, **#7CC58A**, **#E2B954**.
Floor plans are shown with their linework inverted to light-on-dark at the muted ink value.
Every `dark-*` token has the same job as its light twin.

## Typography

Two families that differ by classification: **IBM Plex Sans** does the talking (labels,
headings, prose) and **IBM Plex Mono** does the numbers. Plex was drawn for IBM's engineering
heritage and its two families are designed to sit together. It is self-hosted as subset WOFF2
(Latin, 400 and 600 only) with `font-display: swap`, so it costs one cached request, and the
system UI font is shown until it arrives.

- **Every number is monospace**: inputs, calculated cells, section ids (1.04), coordinates,
  dimensions on the canvas, the command line. Columns of figures then align digit by digit and
  a changing value never shifts its neighbours. The slashed zero (`"zero"`) separates 0 from O.
- **Units are smaller and muted** (`unit`, 11px) and sit under or after the value, never
  competing with it.
- The scale is a 1.2 ratio from a 13px body, for density: 11 / 12 / 13 / 16 / 23. Display
  (23px) is used once per screen, for the system name.
- **Two weights only: 400 and 600.** Emphasis is weight or position, never a third weight,
  italics, or colour.
- `label-caps` (11px, +0.06em tracking) is for group headers such as INPUT and CALCULATED.

## Layout

A 4px base grid. Inside dense areas (the table, toolbars) spacing is 4 and 8; between regions
it is 12 to 24. Table rows are 28px tall, enough to target with a mouse and still fit a 12-section
branch without scrolling on a laptop.

The tracing screen is asymmetric and canvas-first: the floor plan takes all available space;
the tool rail is a narrow strip on the left; the properties of the selection sit in a right
panel; the command line and status bar run along the bottom, as in AutoCAD. Panels have fixed
widths so the canvas never reflows while drawing. The sheet editor is full-width and
left-aligned; nothing is centred for effect.

### Launcher

The start screen covers the whole window (no side panels) with a centred column at most
1040px wide. Its hierarchy is strict:

1. **Header:** logo tile, "Duct Design", the one-line subtitle; Docs link and the theme toggle
   on the right.
2. **One primary action:** the IFC `drop-zone`, two thirds wide. Its "Choose IFC file…" is the
   screen's only `button-primary`; "Blank building" beside it is secondary.
3. **Secondary cards:** stacked on the right third, `action-card`: Open project and From a
   template (disabled with a "Coming soon" tooltip until there are templates).
4. **Recent projects:** a list, not a grid of thumbnails. A bar with the caps heading, its
   count `chip`, a `search-field` that filters by name and a sort select (last edited, name),
   then one `project-row` per project.
5. **Footer:** version and units on the left; the dev canvas (an unsaved sandbox) and Keyboard
   shortcuts as links on the right.

Below 820px the drop zone and cards stack into one column.

## Elevation & Depth

Flat. Depth is shown by tone (paper → surface → sunk) and hairlines, never by shadow on
in-page elements. The only things that float are things that are genuinely above the page:
dialogs, menus, tooltips and the dynamic input next to the cursor. They get a single shadow
cast from above, tinted graphite: `0 2px 8px rgb(30 34 38 / 0.18)`. Dialogs also dim the page
behind them with a graphite scrim.

## Shapes

Radius is hierarchical and small, because drafting is square:

- `none` (0) for the canvas, table cells and anything that is part of the drawing.
- `sm` (2px) for controls: buttons, inputs, tool buttons, tooltips.
- `md` (4px) for containers: panels, dialogs, banners.
- `lg` (10px) only for what floats over the canvas: the file bar, tool strip, view cube bar,
  status message and the Controls / User inputs panels (Controls and User inputs `--pill-h`, 32px, thick; the file bar, view bar and tool strip `--bar-h`, 40px; those three are
  full pills). Their buttons take 6px to follow it.
  The launcher's drop zone, cards and recents list take `lg` too, with 6px buttons.
- The file bar and the view bar are `full` pills, both 48px tall, with round buttons. The view
  bar's buttons are 40px with 22px icons; each side view's cube fills the face it shows in
  blueprint blue. The project menu under the file bar is 20px round, its items 12px.
- `full` only for count chips (×2) and the snap marker's point.

Never mix a rounded container with square children of the same size. Only floating things go
above 4px.

## Motion

Motion exists to explain a change of state, never to decorate, and never on the path between
input and result.

- **Never animated:** recalculated numbers, table rows, pan, zoom, drawing, snapping, cursor
  feedback, selection. These must be instant; a 100ms delay here is felt as lag.
- **Hover:** 80ms colour change only. **Press:** `scale(0.97)`, 120ms, on mouse/touch
  presses; tools and tabs switch with no transition at all.
- **Popovers, menus, tooltips:** 120ms enter (fade + 4px rise), 90ms exit (fade). Tooltips
  appear after 400ms, then instantly for neighbours.
- **Dialogs:** 150ms enter (fade + scale from 0.98, centred), 90ms exit.
- **Plan arrival:** the plan fades in over 150ms when it loads while the tab is open; a plan
  already in memory appears with no fade. Import shows a 2px accent bar, only after 150ms.
- **Drop target:** dashed accent outline fades in over 120ms while a file is dragged over.
- **Tool strip docking:** the strip (a full pill) is dragged by its grip, with no preview, and
  docks on the nearest edge, 12px in (in line with the other bars): upright on the sides, flat on top and bottom. Along the edge
  it stays where dropped (centred if within 48px of the middle) and slides clear of the other bars.
  It turns as soon as the nearest edge changes, mid-drag: each tool glides to its place in the new
  line while the pill reshapes, both 320ms (never leaving the pill), on
  `cubic-bezier(0.2, 0.8, 0.2, 1)`. It lifts its shadow while dragged and glides home (380ms) on
  release. Nothing fades or jumps. Arrow keys on the grip dock it, centred, on that edge.
- **Tool names:** shown or hidden by the arrow past the strip's end (the strip keeps room for it
  there, so it never lands on another bar). Upright, the names float beside the strip, away from
  the edge; lying flat, each sits inside its button after the icon and the strip grows to hold
  them. Hidden, a tool's name shows on hover, away from the edge.
- **Easing:** one strong ease-out, `cubic-bezier(0.23, 1, 0.32, 1)`, for enters *and*
  exits; exits are faster, never `ease-in`. `linear` only for the progress bar. No springs
  or bounce.
- Only `opacity` and `transform` are animated. One exception: the floating Controls and User
  inputs panels grow from their pill into the panel (width and height, 200ms open, 120ms close),
  so their text never stretches; they are small and float over the canvas, so this is cheap.
- `prefers-reduced-motion` removes movement (the progress bar stops sweeping) and keeps short
  fades, which aid comprehension.

## Components

- **Buttons.** One `button-primary` per view at most, for the action that moves the work
  forward (Done, Calculate scale). Everything else is `button-secondary`. Icons-only tool
  buttons (`tool-button`) are 32px square, with the shortcut key shown in their tooltip.
- **Tool rail.** The active tool is `tool-button-active`: primary-tint background, ink icon.
  One tool is always active; Esc returns to Select.
  It opens by default to icon, name and key per tool; the ? at the top right of the open panel
  adds what each tool does. The controls (the current tool's steps, then the mouse and keys that
  always work) live in a collapsible **Controls** panel at the canvas's bottom left, the
  counterpart of the System panel; the status bar keeps only messages, coordinates and modes.
- **Inputs.** Monospace, right-aligned, 24px tall. An input that doesn't parse turns
  `input-error` but keeps what was typed; it never resets the user's text.
- **Calculated cells.** `cell-calculated` on sunk. A failed check turns the value
  `cell-flagged` (redline, bold); a take-off within band shows `cell-in-band` (stamp green).
- **Dynamic input.** While drawing, a small ink tooltip follows the cursor with the current
  length and angle, and accepts a typed length (AutoCAD's dynamic input). Enter commits.
- **Canvas.** The plan draws in ink-muted at 1px; ducts draw in ink at 3px; the line being
  drawn, snap markers and the selection are blueprint blue. The selection box is always dashed,
  whichever way it is dragged. Contrast between plan and ducts
  comes from weight, not from a second colour.
- **Banners** sit above the table: `banner-error` for failed checks, `banner-ok` when all
  pass, `banner-warning` for notes.
- **Chips** show counts (×2) in mono on sunk.
- **File bar.** Back arrow (to the projects), the project pill, a hairline, Export (primary)
  and the theme toggle. The pill is fully rounded on sunk: the name, and under it a dot and the
  save state: stamp green "Saved 1 min ago", ochre bold "Unsaved changes" (the last save is in
  its tooltip), grey "Sandbox: not saved" on the dev canvas. It opens the project menu: Rename
  (edits the name in place; Enter keeps, Esc cancels), Save (Ctrl S), Save a copy… (Ctrl ⇧ S),
  then Close project. Shortcuts sit right-aligned in muted mono.
- **Count badge.** On a collapsed panel's icon when something inside needs a look (warnings):
  a small fully rounded `count-badge` on the icon's top left, warning yellow (`badge`, the same
  in both themes and the same as the Warnings panel's triangles) with the count in mono
  graphite, ringed in the page colour. `badge` is for warnings only.
- **Drop zone.** A dashed accent outline on primary tint, with an upload icon and a heading.
  While a file is dragged over, the outline turns solid and the tint deepens. A file of the
  wrong type is refused with an inline redline message naming the file; it never fails silently.
- **Status pill.** A fully rounded pill that says what is done and what is left on a project:
  `status-pill-done` (stamp green, starts with ✓, e.g. "✓ 4 diffusers") or `status-pill-todo`
  (ochre, no ✓, says what to do, e.g. "Place AHU"). The two differ in lightness and by the ✓
  as well as by hue, so they read without colour. Pills come only from the project's own data.
- **Project row.** Plan thumbnail, name with a mono source tag (IFC / Blank), then "Edited
  <relative time> · <file name>" in ink-muted; the status pills; one button, "Continue setup"
  while any pill is to do, else "Open"; and a ⋯ menu ("More actions") for the rest, such as
  Remove from recents. Browsers do not give a file's folder, so the row shows the file name.
- **Search field.** 44px, a search icon inside on the left, hairline border turning accent on
  focus. It filters as you type; with no match it says so in the list's place.
- **Shortcuts.** The launcher listens for Ctrl+N (new project) and Ctrl+O (open a .rdd) only
  while it is shown; Ctrl+S / Ctrl+Shift+S save once a project is open. Browsers keep Ctrl+N for
  a new window except in an installed app window, so New project is always one click as well.

## Do's and Don'ts

- **Do** keep blueprint blue for the one thing being acted on. If something else needs
  emphasis, use weight, position or a hairline.
- **Don't** add a second accent colour, a gradient, or a coloured icon set.
- **Do** set every number in IBM Plex Mono, right-aligned in tables, with its unit beside or
  below it in `unit` style.
- **Don't** use a third font weight, italics for emphasis, or type below 11px.
- **Do** show failures with redline *and* bold *and* a message; never with colour alone.
- **Don't** use stamp green for anything except a value meeting its target (a done status
  pill counts: the step has met its target).
- **Do** give every drawing tool a single-key shortcut and show it in the tooltip; Esc always
  cancels to Select; Enter always commits.
- **Don't** animate anything the user is waiting on: results, pan, zoom, drawing, snapping.
- **Don't** put shadows on in-page elements or round anything beyond 4px, except what floats
  and the launcher's cards (`lg`).
- **Do** keep panels at fixed widths so the canvas never reflows mid-task.
- **Don't** use pure white (#FFFFFF) or pure black (#000000) as a surface or text colour;
  white is reserved for text on the light accent only.
- **Do** check every change against speed: if it adds a request, a re-render of the whole
  table, or a wait, it needs a reason.
