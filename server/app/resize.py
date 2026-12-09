"""Proof of concept: change a duct's size through IfcOpenShell, in memory only.

The duct (with the project, for its units) is copied out of the uploaded model into a new,
empty IFC file in memory. The copy's profile and extrusion are edited with
ifcopenshell.api, and its new shape is tessellated and returned. Nothing is written
anywhere: the uploaded model is never touched, and each call starts again from it, so
`steps` is how many times the user has pressed "Increase size".
"""

from __future__ import annotations

import ifcopenshell
import ifcopenshell.api.attribute
import ifcopenshell.geom
import ifcopenshell.util.element as ue
import ifcopenshell.util.placement as up
import numpy as np

from .ifc import unit_scale

#: Each press adds this much (m) to the duct's width and height, or to its diameter.
STEP_M = 1.0


class NotADuct(Exception):
    """The element is not a duct segment, or its shape has no size to change."""


def is_duct(e) -> bool:
    """IFC4 IfcDuctSegment, or (IFC2X3) an IfcFlowSegment whose type is a duct segment."""
    if e.is_a("IfcDuctSegment"):
        return True
    t = ue.get_type(e) if e.is_a("IfcFlowSegment") else None
    return bool(t and t.is_a("IfcDuctSegmentType"))


def _solid(e):
    """The extruded solid of the duct's Body, following a mapped (shared) shape."""
    if not e.Representation:
        return None
    for rep in e.Representation.Representations:
        if rep.RepresentationIdentifier not in (None, "Body"):
            continue
        items = list(rep.Items)
        while items:
            it = items.pop(0)
            if it.is_a("IfcMappedItem"):
                items.extend(it.MappingSource.MappedRepresentation.Items)
            elif it.is_a("IfcExtrudedAreaSolid"):
                return it
    return None


def _length(src) -> float | None:
    """The duct's length from its property sets (model units), if the file states it."""
    for props in ue.get_psets(src).values():
        v = props.get("Length")
        if isinstance(v, (int, float)) and v > 0:
            return float(v)
    return None


def _cross_section(solid, length: float | None) -> tuple[str, str]:
    """Which two of the profile's XDim, YDim and the extrusion Depth are the width and the
    height. Usually the profile is the section and the extrusion runs along the duct, but
    Revit draws rectangular ducts as a plan rectangle (length × width) extruded up by the
    height. The dimension nearest the stated length (else the longest) runs along the duct."""
    p = solid.SweptArea
    dims = {"XDim": p.XDim, "YDim": p.YDim, "Depth": solid.Depth}
    along = min(dims, key=lambda k: abs(dims[k] - length)) if length else max(dims, key=dims.get)
    width, height = [k for k in dims if k != along]
    return width, height


def _size_mm(solid, dims: tuple[str, str] | None, scale: float) -> dict:
    p = solid.SweptArea
    if dims is None:
        return {"shape": "round", "diameterMm": round(2 * p.Radius * scale * 1000)}
    get = lambda k: solid.Depth if k == "Depth" else getattr(p, k)  # noqa: E731
    return {"shape": "rectangular", "widthMm": round(get(dims[0]) * scale * 1000), "heightMm": round(get(dims[1]) * scale * 1000)}


def _shift_along_extrusion(g: ifcopenshell.file, solid, by: float) -> None:
    """Moves the solid's start by `by` (model units) along its extrusion, in its parent's axes."""
    m = up.get_axis2placement(solid.Position) if solid.Position else np.eye(4)
    d = np.array(solid.ExtrudedDirection.DirectionRatios, dtype=float)
    d = m[:3, :3] @ (d / np.linalg.norm(d))
    at = m[:3, 3] + by * d
    point = g.createIfcCartesianPoint([float(x) for x in at])
    if solid.Position:
        ifcopenshell.api.attribute.edit_attributes(g, product=solid.Position, attributes={"Location": point})
    else:  # IFC4 allows no position: the identity
        ifcopenshell.api.attribute.edit_attributes(
            g, product=solid, attributes={"Position": g.createIfcAxis2Placement3D(point, None, None)}
        )


def grow(f: ifcopenshell.file, guid: str, steps: int) -> dict | None:
    """The duct `guid` grown by `steps` × STEP_M: its size before and after, and its new
    shape as a mesh (world coordinates, metres, Z up). None if there is no such element."""
    try:
        src = f.by_guid(guid)
    except RuntimeError:
        return None
    if not is_duct(src):
        raise NotADuct(f"{src.is_a()} is not a duct segment.")
    if _solid(src) is None:
        raise NotADuct("This duct's shape is a mesh, with no width or height to change.")

    # The copy: the duct and everything it refers to (placement, shape), plus the project
    # for the units. Writing to it can never reach the uploaded model.
    g = ifcopenshell.file(schema=f.schema)
    for project in f.by_type("IfcProject"):
        g.add(project)
    e = g.add(src)
    solid = _solid(e)
    profile = solid.SweptArea

    scale = unit_scale(f)
    grow_by = steps * STEP_M / scale  # model units
    if profile.is_a("IfcCircleProfileDef"):
        dims = None
        before = _size_mm(solid, dims, scale)
        ifcopenshell.api.attribute.edit_attributes(g, product=profile, attributes={"Radius": profile.Radius + grow_by / 2})
    elif profile.is_a("IfcRectangleProfileDef"):
        dims = _cross_section(solid, _length(src))
        before = _size_mm(solid, dims, scale)
        for k in dims:
            if k == "Depth":
                # The extrusion is the height: grow it about the duct's centreline.
                ifcopenshell.api.attribute.edit_attributes(g, product=solid, attributes={"Depth": solid.Depth + grow_by})
                _shift_along_extrusion(g, solid, -grow_by / 2)
            else:  # profiles are centred: they grow evenly on both sides
                ifcopenshell.api.attribute.edit_attributes(g, product=profile, attributes={k: getattr(profile, k) + grow_by})
    else:
        raise NotADuct(f"The duct's section is an {profile.is_a()}, which this does not resize yet.")

    settings = ifcopenshell.geom.settings()
    settings.set("use-world-coords", True)
    shape = ifcopenshell.geom.create_shape(settings, e)
    return {
        "guid": guid,
        "steps": steps,
        "stepM": STEP_M,
        "before": before,
        "after": _size_mm(solid, dims, scale),
        "verts": [round(v, 5) for v in shape.geometry.verts],
        "faces": list(shape.geometry.faces),
    }
