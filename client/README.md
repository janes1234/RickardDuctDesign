# DuctDesign client

The browser app: React + TypeScript + Vite, with the BIM model drawn by
[That Open Engine](https://docs.thatopen.com) (three.js + fragments). UI follows
[`../DESIGN.md`](../DESIGN.md); the product idea is in [`../docs/README.md`](../docs/README.md).
Import, properties and export need the IfcOpenShell server ([`../server`](../server/README.md)).

## Where things are

| File | What |
|---|---|
| `src/App.tsx` | The shell and all app state: model info, placed equipment, inputs, selection, view, layers. Keyboard shortcuts. |
| `src/viewer/Viewer.ts` | The workspace: loads the IFC, storey plans and side views (That Open `Views`), layers (`Hider`), picking (`Raycasters`), placing with the blue/red preview, viewer ↔ IFC coordinates. |
| `src/viewer/equipment.ts` | Diffuser/AHU boxes and the preview (plain three.js, drawn over the section cut), and the clash test. |
| `src/viewer/theme.ts` | Scene colours from the CSS tokens, light/dark. |
| `src/api.ts` | Calls to the server. |
| `src/types.ts` | Shared types and the default user inputs. |
| `src/components/` | Toolbar, SystemStats, LayersPanel, ViewButtons, PropertiesPanel, UserInputs, ControlsHelp. |

## Commands

```sh
npm install
npm run dev      # http://localhost:5173 (start the server too)
npm test
npm run lint
npm run build
```
