"""End to end through the HTTP API, on a small two-storey IFC4 model built in code."""

import ifcopenshell
import ifcopenshell.geom as geom
import ifcopenshell.api.aggregate
import ifcopenshell.api.context
import ifcopenshell.api.geometry
import ifcopenshell.api.pset
import ifcopenshell.api.root
import ifcopenshell.api.spatial
import ifcopenshell.api.unit
import numpy as np
import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    from app import store

    monkeypatch.setattr(store, "DATA", tmp_path)
    store._open.cache_clear()
    from app.main import app

    return TestClient(app)


def building(schema="IFC4") -> bytes:
    f = ifcopenshell.file(schema=schema)
    if schema == "IFC2X3":
        from app.export import _owner_history_for_ifc2x3

        _owner_history_for_ifc2x3(f)
    project = ifcopenshell.api.root.create_entity(f, ifc_class="IfcProject", name="Test")
    ifcopenshell.api.unit.assign_unit(f)  # millimetres
    model = ifcopenshell.api.context.add_context(f, context_type="Model")
    body = ifcopenshell.api.context.add_context(
        f, context_type="Model", context_identifier="Body", target_view="MODEL_VIEW", parent=model
    )
    site = ifcopenshell.api.root.create_entity(f, ifc_class="IfcSite", name="Site")
    bldg = ifcopenshell.api.root.create_entity(f, ifc_class="IfcBuilding", name="Building")
    ifcopenshell.api.aggregate.assign_object(f, products=[site], relating_object=project)
    ifcopenshell.api.aggregate.assign_object(f, products=[bldg], relating_object=site)
    for i, name in enumerate(["Ground", "First"]):
        st = ifcopenshell.api.root.create_entity(f, ifc_class="IfcBuildingStorey", name=name)
        st.Elevation = i * 3000.0
        ifcopenshell.api.aggregate.assign_object(f, products=[st], relating_object=bldg)
        wall = ifcopenshell.api.root.create_entity(f, ifc_class="IfcWall", name=f"Wall {name}")
        m = np.eye(4)
        m[2, 3] = i * 3.0
        ifcopenshell.api.geometry.edit_object_placement(f, product=wall, matrix=m, is_si=True)
        rep = ifcopenshell.api.geometry.add_wall_representation(f, context=body, length=5, height=3, thickness=0.2)
        ifcopenshell.api.geometry.assign_representation(f, product=wall, representation=rep)
        ifcopenshell.api.spatial.assign_container(f, products=[wall], relating_structure=st)
        pset = ifcopenshell.api.pset.add_pset(f, product=wall, name="Pset_WallCommon")
        ifcopenshell.api.pset.edit_pset(f, pset=pset, properties={"IsExternal": True})
    return f.to_string().encode()


def test_upload_reads_storeys_and_layers(client):
    ifc = building()
    r = client.post("/api/models", files={"file": ("b.ifc", ifc)})
    assert r.status_code == 200, r.text
    info = r.json()
    assert [s["name"] for s in info["storeys"]] == ["Ground", "First"]
    assert [s["elevation"] for s in info["storeys"]] == [0.0, 3.0]  # metres, from mm
    assert info["layers"] == [{"ifcClass": "IfcWall", "count": 2}]
    # Same file again: same id, from disk.
    assert client.post("/api/models", files={"file": ("c.ifc", ifc)}).json()["id"] == info["id"]


def test_element_properties(client):
    info = client.post("/api/models", files={"file": ("b.ifc", building())}).json()
    f = ifcopenshell.file.from_string(client.get(f"/api/models/{info['id']}/model.ifc").text)
    wall = f.by_type("IfcWall")[0]
    r = client.get(f"/api/models/{info['id']}/elements/{wall.GlobalId}")
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["ifcClass"] == "IfcWall"
    assert data["storey"] == "Ground"
    assert data["sets"]["Pset_WallCommon"]["IsExternal"] is True


def test_rejects_non_ifc(client):
    assert client.post("/api/models", files={"file": ("x.ifc", b"hello")}).status_code == 422


@pytest.mark.parametrize("schema", ["IFC4", "IFC2X3"])
def test_export_adds_equipment(client, schema):
    info = client.post("/api/models", files={"file": ("b.ifc", building(schema))}).json()
    storey = info["storeys"][1]
    body = {
        "equipment": [
            {"kind": "diffuser", "name": "D1", "storeyGuid": storey["guid"], "x": 1, "y": 2, "z": 5.5,
             "width": 0.6, "depth": 0.6, "height": 0.3, "airflowLps": 120},
            {"kind": "ahu", "name": "AHU", "storeyGuid": storey["guid"], "x": 4, "y": 2, "z": 3,
             "width": 2, "depth": 1, "height": 1.2, "rot": 90},
        ]
    }
    r = client.post(f"/api/models/{info['id']}/export", json=body)
    assert r.status_code == 200, r.text
    f = ifcopenshell.file.from_string(r.text)
    terminal = "IfcAirTerminal" if schema == "IFC4" else "IfcFlowTerminal"
    (d,) = f.by_type(terminal)
    import ifcopenshell.util.element as ue
    import ifcopenshell.util.placement as up

    assert ue.get_container(d).Name == "First"
    assert ue.get_psets(d)["DuctDesign"]["AirflowLps"] == 120
    xyz = up.get_local_placement(d.ObjectPlacement)[:3, 3] / 1000  # mm model
    assert np.allclose(xyz, (1, 2, 5.5))
    (ahu,) = [e for e in f.by_type("IfcProduct") if e.Name == "AHU"]
    x_axis = up.get_local_placement(ahu.ObjectPlacement)[:3, 0]
    assert np.allclose(x_axis, (0, 1, 0))  # turned 90°: its +X face (the spigot) looks north


def ifc_with_ducts() -> tuple[bytes, dict]:
    """The test building plus, on the ground floor, a Revit-style rectangular duct (a plan
    rectangle 4000 × 600 extruded up 300), a round duct (Ø200 along its length) and a
    diffuser with an airflow in L/s."""
    f = ifcopenshell.file.from_string(building().decode())
    st = f.by_type("IfcBuildingStorey")[0]
    body = next(c for c in f.by_type("IfcGeometricRepresentationSubContext") if c.ContextIdentifier == "Body")

    def solid(profile, depth, direction=(0.0, 0.0, 1.0)):
        place = f.createIfcAxis2Placement3D(f.createIfcCartesianPoint((0.0, 0.0, 2500.0)), None, None)
        return f.createIfcExtrudedAreaSolid(profile, place, f.createIfcDirection(direction), depth)

    def element(cls, name, item):
        e = ifcopenshell.api.root.create_entity(f, ifc_class=cls, name=name)
        ifcopenshell.api.geometry.edit_object_placement(f, product=e, matrix=np.eye(4), is_si=True)
        rep = f.createIfcShapeRepresentation(body, "Body", "SweptSolid", [item])
        ifcopenshell.api.geometry.assign_representation(f, product=e, representation=rep)
        ifcopenshell.api.spatial.assign_container(f, products=[e], relating_structure=st)
        return e

    rect = element("IfcDuctSegment", "Rect", solid(f.createIfcRectangleProfileDef("AREA", None, None, 4000.0, 600.0), 300.0))
    pset = ifcopenshell.api.pset.add_pset(f, product=rect, name="Pset_DuctSegmentTypeCommon")
    ifcopenshell.api.pset.edit_pset(f, pset=pset, properties={"Length": 4000.0})
    rnd = element("IfcDuctSegment", "Round", solid(f.createIfcCircleProfileDef("AREA", None, None, 100.0), 3000.0, (1.0, 0.0, 0.0)))

    d = element("IfcAirTerminal", "Diffuser", solid(f.createIfcRectangleProfileDef("AREA", None, None, 600.0, 600.0), 50.0))
    pset = ifcopenshell.api.pset.add_pset(f, product=d, name="Pset_AirTerminalOccurrence")
    ifcopenshell.api.pset.edit_pset(f, pset=pset, properties={"AirFlowRate": f.createIfcVolumetricFlowRateMeasure(0.12)})
    return f.to_string().encode(), {"rect": rect.GlobalId, "round": rnd.GlobalId, "diffuser": d.GlobalId, "wall": f.by_type("IfcWall")[0].GlobalId}


def test_upload_lists_air_terminals_with_airflow(client):
    ifc, ids = ifc_with_ducts()
    info = client.post("/api/models", files={"file": ("d.ifc", ifc)}).json()
    (t,) = info["terminals"]
    assert t["guid"] == ids["diffuser"]
    assert t["storeyGuid"] == info["storeys"][0]["guid"]
    assert t["airflow"]["lps"] == pytest.approx(120)  # 0.12 m³/s, SI as the project gives no unit


def test_grow_resizes_a_copy_only(client):
    ifc, ids = ifc_with_ducts()
    info = client.post("/api/models", files={"file": ("d.ifc", ifc)}).json()
    url = f"/api/models/{info['id']}/elements/{ids['rect']}/grow"

    r = client.post(url, json={"steps": 2})
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["before"] == {"shape": "rectangular", "widthMm": 600, "heightMm": 300}
    assert data["after"] == {"shape": "rectangular", "widthMm": 2600, "heightMm": 2300}
    z = data["verts"][2::3]
    # 300 high from 2.5 m, centre 2.65 m: 2.3 m high about the same centre.
    assert min(z) == pytest.approx(1.5) and max(z) == pytest.approx(3.8)
    y = data["verts"][1::3]
    assert max(y) - min(y) == pytest.approx(2.6)

    r = client.post(f"/api/models/{info['id']}/elements/{ids['round']}/grow", json={"steps": 1})
    assert r.json()["after"] == {"shape": "round", "diameterMm": 1200}

    # Nothing saved: the stored model is as uploaded.
    assert client.get(f"/api/models/{info['id']}/model.ifc").content == ifc
    assert client.post(f"/api/models/{info['id']}/elements/{ids['wall']}/grow", json={"steps": 1}).status_code == 422


def test_ifc2x3_export_leaves_no_owner_settings_behind():
    import ifcopenshell.api.owner.settings as owner

    from app.export import add_equipment

    f = ifcopenshell.file.from_string(building("IFC2X3").decode())
    before = owner.get_user, owner.get_application
    storey = f.by_type("IfcBuildingStorey")[0].GlobalId
    add_equipment(f, [{"kind": "ahu", "name": "A", "storeyGuid": storey, "x": 0, "y": 0, "z": 0,
                       "width": 1, "depth": 1, "height": 1}])
    assert (owner.get_user, owner.get_application) == before


def test_dev_canvas_is_an_empty_building(client):
    ifc = client.get("/api/dev-canvas.ifc").content
    info = client.post("/api/models", files={"file": ("Dev canvas.ifc", ifc)}).json()
    assert [(s["name"], s["elevation"]) for s in info["storeys"]] == [("Ground", 0.0), ("Level 1", 3.5)]
    assert info["layers"] == [{"ifcClass": "IfcSlab", "count": 2}]
    f = ifcopenshell.file.from_string(ifc.decode())
    settings = geom.settings()
    settings.set("use-world-coords", True)
    shape = geom.create_shape(settings, f.by_type("IfcSlab")[1])
    z = np.array(shape.geometry.verts).reshape(-1, 3)[:, 2]
    assert np.isclose(z.max(), 3.5) and np.isclose(z.min(), 3.3)  # world metres
