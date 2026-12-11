"""The dev canvas: an empty building to try things on without a real model.

Two storeys, 3.5 m apart, each a 30 × 30 m floor slab and nothing else. GlobalIds are fixed,
so parts placed on it last across server restarts.
"""

from __future__ import annotations

import uuid
from functools import lru_cache

import ifcopenshell
import ifcopenshell.api.aggregate
import ifcopenshell.api.context
import ifcopenshell.api.geometry
import ifcopenshell.api.root
import ifcopenshell.api.spatial
import ifcopenshell.api.unit
import ifcopenshell.guid
import numpy as np

NAME = "Dev canvas.ifc"
SIZE = 30.0  # m, each slab's side, centred on the origin
LEVEL = 3.5  # m between storeys


def _fix_guid(e, key: str):
    e.GlobalId = ifcopenshell.guid.compress(uuid.uuid5(uuid.NAMESPACE_URL, f"duct-design:dev-canvas:{key}").hex)


@lru_cache(maxsize=1)
def dev_canvas() -> bytes:
    f = ifcopenshell.file(schema="IFC4")
    project = ifcopenshell.api.root.create_entity(f, ifc_class="IfcProject", name="Dev canvas")
    ifcopenshell.api.unit.assign_unit(f)  # millimetres; the api calls below take metres
    model = ifcopenshell.api.context.add_context(f, context_type="Model")
    body = ifcopenshell.api.context.add_context(
        f, context_type="Model", context_identifier="Body", target_view="MODEL_VIEW", parent=model
    )
    site = ifcopenshell.api.root.create_entity(f, ifc_class="IfcSite", name="Site")
    bldg = ifcopenshell.api.root.create_entity(f, ifc_class="IfcBuilding", name="Dev building")
    ifcopenshell.api.aggregate.assign_object(f, products=[site], relating_object=project)
    ifcopenshell.api.aggregate.assign_object(f, products=[bldg], relating_object=site)
    for e, key in ((project, "project"), (site, "site"), (bldg, "building")):
        _fix_guid(e, key)
    h = SIZE / 2
    for i, name in enumerate(["Ground", "Level 1"]):
        st = ifcopenshell.api.root.create_entity(f, ifc_class="IfcBuildingStorey", name=name)
        st.Elevation = i * LEVEL * 1000
        _fix_guid(st, f"storey-{i}")
        ifcopenshell.api.aggregate.assign_object(f, products=[st], relating_object=bldg)
        slab = ifcopenshell.api.root.create_entity(f, ifc_class="IfcSlab", name=f"Floor {name}", predefined_type="FLOOR")
        _fix_guid(slab, f"slab-{i}")
        m = np.eye(4)
        m[2, 3] = i * LEVEL - 0.2  # top of slab at the storey level
        ifcopenshell.api.geometry.edit_object_placement(f, product=slab, matrix=m, is_si=True)
        rep = ifcopenshell.api.geometry.add_slab_representation(f, context=body, depth=0.2, polyline=[(-h, -h), (h, -h), (h, h), (-h, h)])
        ifcopenshell.api.geometry.assign_representation(f, product=slab, representation=rep)
        ifcopenshell.api.spatial.assign_container(f, products=[slab], relating_structure=st)
    return f.to_string().encode()
