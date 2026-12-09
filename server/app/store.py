"""Uploaded models on disk, and the last few opened in memory.

    data/models/<model id>/model.ifc    the upload, as sent
    data/models/<model id>/info.json    schema, storeys, layers, air terminals (see ifc.info)

The model id is a hash of the file, so uploading the same file again is instant.
Opening a big IFC takes seconds, so the most recent models stay open for the
properties panel; exports always start from the file on disk.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import time
from functools import lru_cache
from pathlib import Path

import ifcopenshell

from . import ifc

DATA = Path(os.environ.get("DUCT_DATA", Path(__file__).resolve().parent.parent / "data"))
MODEL_ID = re.compile(r"^[0-9a-f]{16}$")
#: Bump when info.json changes shape: older ones are read again from the IFC.
INFO_VERSION = 3


class NotFound(Exception):
    pass


def _dir(model_id: str) -> Path:
    if not MODEL_ID.match(model_id):
        raise NotFound(model_id)
    d = DATA / "models" / model_id
    if not (d / "info.json").exists():
        raise NotFound(model_id)
    return d


def add_model(name: str, data: bytes) -> dict:
    """Stores an upload and reads its storeys and layers. Same file → same id."""
    model_id = hashlib.sha256(data).hexdigest()[:16]
    d = DATA / "models" / model_id
    if (d / "info.json").exists():
        cached = json.loads((d / "info.json").read_text())
        if cached.get("version") == INFO_VERSION:
            return {**cached, "name": name}

    d.mkdir(parents=True, exist_ok=True)
    (d / "model.ifc").write_bytes(data)
    t0 = time.perf_counter()
    try:
        f = opened(model_id, force_path=d / "model.ifc")
    except Exception as e:
        raise ValueError(f"IfcOpenShell could not read {name}: {e}") from e
    result = {"version": INFO_VERSION, "id": model_id, "name": name, **ifc.info(f), "readSeconds": round(time.perf_counter() - t0, 2)}
    tmp = d / "info.tmp"
    tmp.write_text(json.dumps(result, separators=(",", ":")))
    tmp.replace(d / "info.json")  # atomic: a reader never sees half a file
    return result


def model_path(model_id: str) -> Path:
    return _dir(model_id) / "model.ifc"


@lru_cache(maxsize=2)
def _open(path: str) -> ifcopenshell.file:
    return ifcopenshell.open(path)


def opened(model_id: str, force_path: Path | None = None) -> ifcopenshell.file:
    """The model, opened once and kept (read only: never edit what this returns)."""
    return _open(str(force_path or model_path(model_id)))


def export(model_id: str, items: list[dict]) -> bytes:
    from .export import add_equipment

    f = ifcopenshell.open(str(model_path(model_id)))  # a fresh copy to write into
    add_equipment(f, items)
    return f.to_string().encode()
