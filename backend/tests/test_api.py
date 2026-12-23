import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_api_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "HEALTHY"
    assert data["corridor_intersections"] == 3

def test_traffic_overview():
    res = client.get("/api/traffic/overview")
    assert res.status_code == 200
    data = res.json()
    assert len(data["intersections"]) == 3
    assert "data_source_mode" in data

def test_intersections_and_signals():
    res_int = client.get("/api/intersections")
    assert res_int.status_code == 200
    assert len(res_int.json()) == 3

    res_sig = client.get("/api/signals")
    assert res_sig.status_code == 200
    assert len(res_sig.json()) == 3

def test_optimization_run():
    payload = {
        "min_green_s": 10.0,
        "max_green_s": 65.0,
        "yellow_change_s": 3.5,
        "all_red_s": 2.0,
        "min_pedestrian_clearance_s": 15.0,
        "target_progression_speed_kmh": 40.0,
        "cycle_length_s": 80.0
    }
    res = client.post("/api/optimization/run", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert len(data["intersections"]) == 3
    assert data["progression_bandwidth_s"] > 0

def test_violations_and_review_workflow():
    res = client.get("/api/violations")
    assert res.status_code == 200
    violations = res.json()
    assert len(violations) > 0

    target_id = violations[0]["id"]
    # Update status to CONFIRMED_VIOLATION
    patch_res = client.patch(
        f"/api/violations/{target_id}",
        json={"status": "CONFIRMED_VIOLATION", "reviewer_notes": "Reviewed and verified via unit test."}
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "CONFIRMED_VIOLATION"

def test_analytics_and_export():
    res = client.get("/api/analytics")
    assert res.status_code == 200
    data = res.json()
    assert "comparison" in data
    assert "hourly_trends" in data

    csv_res = client.get("/api/analytics/export")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
