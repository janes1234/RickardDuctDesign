"""Reading an IFC model with IfcOpenShell: its storeys, its layers and one element's data.

All lengths returned are metres, in the model's world coordinates (IFC: Z up).
"""

from __future__ import annotations

from collections import Counter

import ifcopenshell
import ifcopenshell.util.element as ue
import ifcopenshell.util.placement as up
import ifcopenshell.util.unit as uu

#: Not a layer: voids, connection points and other things that are never drawn.
NOT_LAYERS = ("IfcOpeningElement", "IfcDistributionPort", "IfcVirtualElement", "IfcFeatureElement")


def unit_scale(f: ifcopenshell.file) -> float:
    """Metres per model length unit (0.001 for a model in millimetres)."""
    return uu.calculate_unit_scale(f)


def _z(product) -> float | None:
    """World Z of a product's placement, in model units, or None without one."""
    if getattr(product, "ObjectPlacement", None) is None:
        return None
    return float(up.get_local_placement(product.ObjectPlacement)[2][3])


def storeys(f: ifcopenshell.file) -> list[dict]:
    """Building storeys, lowest first, with their floor level in metres.

    The level is the storey's placement if it has one, else its Elevation attribute
    (relative to the building), else None: some exporters (FreeCAD) leave both out.
    """
    s = unit_scale(f)
    out = []
    for st in f.by_type("IfcBuildingStorey"):
        z = _z(st)
        if z is None and st.Elevation is not None:
            z = float(st.Elevation) + (_z(ue.get_aggregate(st)) or 0.0)
        out.append(
            {
                "id": st.id(),
                "guid": st.GlobalId,
                "name": st.Name or f"Storey {st.id()}",
                "elevation": None if z is None else round(z * s, 4),
            }
        )
    # Unknown levels last, keeping file order among them.
    out.sort(key=lambda d: (d["elevation"] is None, d["elevation"] or 0.0))
    return out


def layers(f: ifcopenshell.file) -> list[dict]:
    """One layer per IFC class that has drawn elements, with how many."""
    counts = Counter(
        e.is_a()
        for e in f.by_type("IfcProduct")
        if e.Representation is not None
        and not e.is_a("IfcSpatialStructureElement")
        and not any(e.is_a(c) for c in NOT_LAYERS)
    )
    return [{"ifcClass": c, "count": n} for c, n in sorted(counts.items())]


#: Where airflow is kept, most specific first: our own export (L/s), the IFC4 standard
#: property, then the names Revit exports its parameters under.
AIRFLOW_PROPS = (
    "AirflowLps",
    "AirFlowRate",
    "Flow",
    "Air Flow",
    "Actual Supply Airflow",
    "Supply Airflow",
    "Actual Return Airflow",
    "Return Airflow",
    "Actual Exhaust Airflow",
    "Exhaust Airflow",
)


def _si_factor(unit) -> float | None:
    """SI units (m³/s) per one of `unit`, for a volumetric flow rate unit; None if unknown."""
    if unit is None:
        return None
    if unit.is_a("IfcSIUnit"):
        return uu.get_prefix_multiplier(unit.Prefix) if unit.Prefix else 1.0
    if unit.is_a("IfcConversionBasedUnit"):  # litre per second, cubic foot per minute, …
        base = _si_factor(unit.ConversionFactor.UnitComponent)
        return None if base is None else float(unit.ConversionFactor.ValueComponent.wrappedValue) * base
    if unit.is_a("IfcDerivedUnit"):  # e.g. m³ · s⁻¹
        factor = 1.0
        for el in unit.Elements:
            u = el.Unit
            m = uu.get_prefix_multiplier(u.Prefix) if u.is_a("IfcSIUnit") and u.Prefix else _si_factor(u)
            if m is None:
                return None
            factor *= m ** el.Exponent
        return factor
    return None


def _property_sets(e) -> list:
    """The element's own property sets, then its type's."""
    own = [
        r.RelatingPropertyDefinition
        for r in getattr(e, "IsDefinedBy", None) or []
        if r.is_a("IfcRelDefinesByProperties") and r.RelatingPropertyDefinition.is_a("IfcPropertySet")
    ]
    t = ue.get_type(e)
    of_type = [ps for ps in (getattr(t, "HasPropertySets", None) or []) if ps.is_a("IfcPropertySet")] if t else []
    return own + of_type


def _airflow(f: ifcopenshell.file, e) -> dict | None:
    """The terminal's airflow, from its own property sets first, then its type's.

    `value` and `unit` are as written in the file. `lps` is litres per second when the file
    says the unit: a flow rate measure (in the property's or the project's unit; SI m³/s if
    neither says). Revit often writes its parameters as plain numbers (IfcReal) with no
    unit at all; then `lps` is None, as guessing m³/s against ft³/s is off by 35 times."""
    # The raw sets, not ue.get_psets: that merges sets of the same name, and Revit writes
    # several "Mechanical - Flow" sets on one element.
    props = [p for ps in _property_sets(e) for p in ps.HasProperties if p.is_a("IfcPropertySingleValue")]
    for name in AIRFLOW_PROPS:
        for prop in props:
            if prop.Name != name or prop.NominalValue is None:
                continue
            v = prop.NominalValue
            value = float(v.wrappedValue)
            if name == "AirflowLps":  # written by this app's export (export.py)
                return {"property": name, "value": value, "unit": "L/s", "lps": value}
            if not v.is_a("IfcVolumetricFlowRateMeasure"):
                return {"property": name, "value": value, "unit": None, "lps": None}
            unit = prop.Unit or uu.get_project_unit(f, "VOLUMETRICFLOWRATEUNIT")
            factor = _si_factor(unit) if unit is not None else 1.0
            label = (uu.get_unit_symbol(unit) or uu.get_full_unit_name(unit)) if unit is not None else "m³/s"
            lps = None if factor is None else round(value * factor * 1000, 3)
            return {"property": name, "value": value, "unit": label, "lps": lps}
    return None


def _storey_guid(e) -> str | None:
    c = ue.get_container(e)
    while c is not None and not c.is_a("IfcBuildingStorey"):
        c = ue.get_aggregate(c)  # a space sits in a storey
    return c.GlobalId if c else None


def terminals(f: ifcopenshell.file) -> list[dict]:
    """The air terminals already in the model (diffusers, grilles, registers), with their
    airflow where the file has one."""
    found = list(f.by_type("IfcAirTerminal")) if f.schema != "IFC2X3" else []
    for e in f.by_type("IfcFlowTerminal"):
        if e.is_a("IfcAirTerminal"):
            continue
        t = ue.get_type(e)
        # IFC2X3 has no IfcAirTerminal: its type says so, or (our own export) it has no type
        # but carries our property set.
        if (t and t.is_a("IfcAirTerminalType")) or (t is None and "DuctDesign" in ue.get_psets(e)):
            found.append(e)
    out = []
    for e in found:
        t = ue.get_type(e)
        out.append(
            {
                "guid": e.GlobalId,
                "name": e.Name,
                "type": (t.Name if t else None) or e.ObjectType,
                "storeyGuid": _storey_guid(e),
                "airflow": _airflow(f, e),
            }
        )
    return out


def info(f: ifcopenshell.file) -> dict:
    project = next(iter(f.by_type("IfcProject")), None)
    app = next(iter(f.by_type("IfcApplication")), None)
    return {
        "schema": f.schema,
        "project": project.Name if project else None,
        "application": app.ApplicationFullName if app else None,
        "unitScale": unit_scale(f),
        "storeys": storeys(f),
        "layers": layers(f),
        "terminals": terminals(f),
    }


def _plain(v):
    """An attribute value as JSON: entities by their class and name, lists shortened."""
    if isinstance(v, ifcopenshell.entity_instance):
        name = getattr(v, "Name", None) if v.is_entity() else None
        return f"{v.is_a()} {name}" if name else (v.wrappedValue if not v.is_entity() else v.is_a())
    if isinstance(v, (tuple, list)):
        return ", ".join(str(_plain(x)) for x in v[:6]) + (" …" if len(v) > 6 else "")
    if isinstance(v, float):
        return round(v, 6)
    return v


def element(f: ifcopenshell.file, guid: str) -> dict | None:
    """What the properties panel shows for one element: attributes, type, storey,
    material and every property and quantity set (the type's included)."""
    try:
        e = f.by_guid(guid)
    except RuntimeError:
        return None
    attributes = {}
    for k, v in e.get_info(recursive=False).items():
        if k in ("id", "type", "GlobalId", "Name", "OwnerHistory", "ObjectPlacement", "Representation"):
            continue
        if v is None or isinstance(v, ifcopenshell.entity_instance) and v.is_entity():
            continue
        attributes[k] = _plain(v)

    sets = {}
    for name, props in ue.get_psets(e).items():
        sets[name] = {k: _plain(v) for k, v in props.items() if k != "id" and v is not None}

    t = ue.get_type(e)
    container = ue.get_container(e)
    materials = ue.get_materials(e)
    return {
        "id": e.id(),
        "guid": e.GlobalId,
        "ifcClass": e.is_a(),
        "name": getattr(e, "Name", None),
        "predefinedType": ue.get_predefined_type(e),
        "type": f"{t.is_a()} {t.Name}" if t else None,
        "storey": container.Name if container else None,
        "material": ", ".join(m.Name for m in materials if getattr(m, "Name", None)) or None,
        "attributes": attributes,
        "sets": sets,
    }
