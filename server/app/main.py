"""Duct Design server: the IFC model, read and written with IfcOpenShell.

    POST /api/models                          upload an IFC → id, schema, storeys, layers
    GET  /api/dev-canvas.ifc                  an empty two-storey building to try things on
    GET  /api/models/{id}/model.ifc           the uploaded model
    GET  /api/models/{id}/elements/{guid}     one element's attributes and property sets
    POST /api/models/{id}/elements/{guid}/grow   a duct made bigger, in memory only (POC)
    POST /api/models/{id}/export              the model with the placed equipment, as IFC

Run: see server/README.md. In development the client's Vite server forwards /api here.
"""

from __future__ import annotations

from typing import Literal, Optional

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from . import blank, ifc, resize, store

#: Uploads larger than this are refused (whole buildings are usually 10–200 MB).
MAX_UPLOAD_BYTES = 500 * 1024 * 1024
NO_MODEL = "No such model on the server. Import it again."

app = FastAPI(title="Duct Design server")


class Equipment(BaseModel):
    kind: Literal["diffuser", "ahu"]
    name: str
    storeyGuid: str
    #: Centre of the underside, metres, world, IFC axes (Z up).
    x: float
    y: float
    z: float
    width: float = Field(gt=0)
    depth: float = Field(gt=0)
    height: float = Field(gt=0)
    #: Turned about Z, degrees counter-clockwise from above.
    rot: float = 0
    airflowLps: Optional[float] = None


class GrowIn(BaseModel):
    #: How many times "Increase size" was pressed: each adds resize.STEP_M.
    steps: int = Field(ge=1, le=100)


class ExportIn(BaseModel):
    equipment: list[Equipment] = []


@app.get("/api/health")
def health():
    return {"ok": True}


@app.post("/api/models")
async def upload(file: UploadFile = File(...)):
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "The model is larger than 500 MB.")
    if not data.lstrip()[:20].startswith(b"ISO-10303-21"):
        raise HTTPException(422, f"{file.filename} is not an IFC file (IFC-SPF).")
    try:
        return await run_in_threadpool(store.add_model, file.filename or "model.ifc", data)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e


@app.get("/api/dev-canvas.ifc")
def dev_canvas():
    return Response(blank.dev_canvas(), media_type="application/x-step")


@app.get("/api/models/{model_id}/model.ifc")
def model_file(model_id: str):
    try:
        return FileResponse(store.model_path(model_id), media_type="application/x-step", filename="model.ifc")
    except store.NotFound:
        raise HTTPException(404, NO_MODEL)


@app.get("/api/models/{model_id}/elements/{guid}")
async def element(model_id: str, guid: str):
    try:
        f = await run_in_threadpool(store.opened, model_id)
    except store.NotFound:
        raise HTTPException(404, NO_MODEL)
    data = ifc.element(f, guid)
    if data is None:
        raise HTTPException(404, f"No element {guid} in the model.")
    return data


@app.post("/api/models/{model_id}/elements/{guid}/grow")
async def grow(model_id: str, guid: str, body: GrowIn):
    """The duct `guid`, `steps` × 1 m bigger: its sizes and new shape. Nothing is saved."""
    try:
        f = await run_in_threadpool(store.opened, model_id)
    except store.NotFound:
        raise HTTPException(404, NO_MODEL)
    try:
        data = await run_in_threadpool(resize.grow, f, guid, body.steps)
    except resize.NotADuct as e:
        raise HTTPException(422, str(e)) from e
    if data is None:
        raise HTTPException(404, f"No element {guid} in the model.")
    return data


@app.post("/api/models/{model_id}/export")
async def export(model_id: str, body: ExportIn):
    try:
        data = await run_in_threadpool(store.export, model_id, [e.model_dump() for e in body.equipment])
    except store.NotFound:
        raise HTTPException(404, NO_MODEL)
    except RuntimeError as e:  # e.g. a storey guid not in the model
        raise HTTPException(422, str(e)) from e
    return Response(data, media_type="application/x-step")
