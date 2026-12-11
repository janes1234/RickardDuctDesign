"""Writes the placed equipment into a copy of the model, with IfcOpenShell.

    diffuser   IfcAirTerminal (DIFFUSER)         IFC2X3: IfcFlowTerminal
    AHU        IfcUnitaryEquipment (AIRHANDLER)  IFC2X3: IfcEnergyConversionDevice

Each is a box (its size from the user inputs), contained in its storey, with a
DuctDesign property set (airflow, size). Ducts come later, from Design duct.

Positions arrive in metres, world coordinates, IFC axes (Z up): the client converts
from the viewer's coordinates before sending.
"""

from __future__ import annotations

import threading

import ifcopenshell
import ifcopenshell.api.context
import ifcopenshell.api.geometry
import ifcopenshell.api.owner.settings
import ifcopenshell.api.pset
import ifcopenshell.api.root
import ifcopenshell.api.spatial
import ifcopenshell.api.style
import ifcopenshell.util.representation as ur
import numpy as np

from .ifc import unit_scale

CLASSES = {
    "IFC4": {"diffuser": ("IfcAirTerminal", "DIFFUSER"), "ahu": ("IfcUnitaryEquipment", "AIRHANDLER")},
    "IFC2X3": {"diffuser": ("IfcFlowTerminal", None), "ahu": ("IfcEnergyConversionDevice", None)},
}
COLOURS = {"diffuser": (0.96, 0.96, 0.94), "ahu": (0.45, 0.50, 0.56)}
#: The owner settings are global to ifcopenshell: one export at a time, put back after.
_owner_lock = threading.Lock()


def _owner_history_for_ifc2x3(f: ifcopenshell.file) -> None:
    """IFC2X3 needs an owner history on every rooted entity: reuse the file's people."""
    person_org = next(iter(f.by_type("IfcPersonAndOrganization")), None)
    app = next(iter(f.by_type("IfcApplication")), None)
    if person_org is None:
        person_org = f.createIfcPersonAndOrganization(
            f.createIfcPerson(None, None, "Duct Design"), f.createIfcOrganization(None, "Duct Design")
        )
    if app is None:
        app = f.createIfcApplication(person_org.TheOrganization, "1", "Duct Design", "DuctDesign")
    ifcopenshell.api.owner.settings.get_user = lambda _f: person_org
    ifcopenshell.api.owner.settings.get_application = lambda _f: app


def _body_context(f: ifcopenshell.file):
    body = ur.get_context(f, "Model", "Body", "MODEL_VIEW")
    if body is None:
        model = ur.get_context(f, "Model") or ifcopenshell.api.context.add_context(f, context_type="Model")
        body = ifcopenshell.api.context.add_context(
            f, context_type="Model", context_identifier="Body", target_view="MODEL_VIEW", parent=model
        )
    return body


def _style(f: ifcopenshell.file, rgb: tuple):
    try:
        st = ifcopenshell.api.style.add_style(f, name="Duct Design %.2f %.2f %.2f" % rgb)
        ifcopenshell.api.style.add_surface_style(
            f,
            style=st,
            ifc_class="IfcSurfaceStyleShading",
            attributes={"SurfaceColour": {"Name": None, "Red": rgb[0], "Green": rgb[1], "Blue": rgb[2]}},
        )
        return st
    except Exception:
        return None  # colour is nice to have, never fatal


def add_equipment(f: ifcopenshell.file, items: list[dict]) -> list:
    """Adds each item (kind, name, storeyGuid, x, y, z = centre of its underside,
    width, depth, height, airflowLps; metres) to `f`. Returns the new elements."""
    settings = ifcopenshell.api.owner.settings
    with _owner_lock:
        saved = settings.get_user, settings.get_application
        try:
            return _add_equipment(f, items)
        finally:
            settings.get_user, settings.get_application = saved


def _add_equipment(f: ifcopenshell.file, items: list[dict]) -> list:
    schema = "IFC2X3" if f.schema == "IFC2X3" else "IFC4"
    if schema == "IFC2X3":
        _owner_history_for_ifc2x3(f)
    u = 1.0 / unit_scale(f)  # metres → model units
    body = _body_context(f)
    styles = {k: _style(f, rgb) for k, rgb in COLOURS.items()}
    created = []
    for it in items:
        cls, predefined = CLASSES[schema][it["kind"]]
        e = ifcopenshell.api.root.create_entity(f, ifc_class=cls, predefined_type=predefined, name=it["name"])
        m = np.eye(4)
        a = np.radians(it.get("rot", 0))
        m[:2, :2] = ((np.cos(a), -np.sin(a)), (np.sin(a), np.cos(a)))
        m[:3, 3] = (it["x"], it["y"], it["z"])
        ifcopenshell.api.geometry.edit_object_placement(f, product=e, matrix=m, is_si=True)

        profile = f.createIfcRectangleProfileDef("AREA", None, None, it["width"] * u, it["depth"] * u)
        if schema == "IFC2X3":  # Position is required in IFC2X3
            profile.Position = f.createIfcAxis2Placement2D(f.createIfcCartesianPoint((0.0, 0.0)), None)
        solid = f.createIfcExtrudedAreaSolid(
            profile,
            f.createIfcAxis2Placement3D(f.createIfcCartesianPoint((0.0, 0.0, 0.0)), None, None),
            f.createIfcDirection((0.0, 0.0, 1.0)),
            it["height"] * u,
        )
        rep = f.createIfcShapeRepresentation(body, "Body", "SweptSolid", [solid])
        ifcopenshell.api.geometry.assign_representation(f, product=e, representation=rep)
        if styles[it["kind"]] is not None:
            ifcopenshell.api.style.assign_representation_styles(f, shape_representation=rep, styles=[styles[it["kind"]]])

        storey = f.by_guid(it["storeyGuid"])
        ifcopenshell.api.spatial.assign_container(f, products=[e], relating_structure=storey)

        pset = ifcopenshell.api.pset.add_pset(f, product=e, name="DuctDesign")
        props = {
            "WidthMm": round(it["width"] * 1000),
            "DepthMm": round(it["depth"] * 1000),
            "HeightMm": round(it["height"] * 1000),
        }
        if it.get("airflowLps") is not None:
            props["AirflowLps"] = float(it["airflowLps"])
        ifcopenshell.api.pset.edit_pset(f, pset=pset, properties=props)
        created.append(e)
    return created
