# Duct Design server

Reads and writes the IFC model with [IfcOpenShell](https://ifcopenshell.org), behind a
small FastAPI app. The browser draws the model itself (That Open); this server is
where the IFC is understood and where the deliverable IFC is written.

| Route | What |
|---|---|
| `POST /api/models` | Upload an IFC. Returns its id, schema, storeys (with floor levels in metres), layers (IFC classes with counts) and the air terminals already in it, with their airflow (L/s when the file states the unit). |
| `GET /api/models/{id}/model.ifc` | The uploaded file. |
| `GET /api/models/{id}/elements/{guid}` | One element for the properties panel: attributes, type, storey, material, property and quantity sets. |
| `POST /api/models/{id}/elements/{guid}/grow` | Proof of concept: the duct `steps` × 1 m wider and higher (or larger in diameter), edited with IfcOpenShell in an in-memory copy. Returns its size before and after and its new shape as a mesh. Nothing is saved. |
| `POST /api/models/{id}/export` | The model with the placed diffusers (`IfcAirTerminal`) and AHUs (`IfcUnitaryEquipment`) written in, as IFC. IFC2X3 gets `IfcFlowTerminal` / `IfcEnergyConversionDevice`. |

- `app/main.py`: the routes.
- `app/ifc.py`: reading (storeys, layers, air terminals with their airflow, element data).
- `app/resize.py`: the "Increase size" proof of concept.
- `app/export.py`: writing the equipment.
- `app/store.py`: uploads on disk in `data/models/<hash>/` (or `$DUCT_DATA`), keyed
  by a hash of the file, so the same file twice is instant. The last two models stay
  open in memory so the properties panel answers in milliseconds.

## Run

```sh
cd server
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --reload --port 8000
```

The client's dev server (`npm run dev` in `client/`) forwards `/api` to port 8000.

## Test

```sh
.venv/bin/python -m pytest -q
```

The tests build a small two-storey building in code, IFC4 and IFC2X3.
