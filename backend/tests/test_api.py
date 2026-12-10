from pathlib import Path
import csv

import joblib
import numpy as np
import pytest
from fastapi.testclient import TestClient
from sklearn.ensemble import RandomForestRegressor

from app import main as backend_main


@pytest.fixture()
def client_with_model(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    # Train a lightweight real scikit-learn model on the exact 5 features to verify artifact loading & inference
    rng = np.random.default_rng(42)
    X = np.column_stack(
        [
            rng.uniform(200, 4000, size=60),
            rng.uniform(600, 1600, size=60),
            rng.uniform(0.70, 0.95, size=60),
            rng.uniform(0.75, 0.95, size=60),
            rng.uniform(20, 200, size=60),
        ]
    )
    y = X[:, 0] * X[:, 1] * X[:, 2] * X[:, 3] / 1000.0

    import pandas as pd

    df = pd.DataFrame(X, columns=backend_main.MODEL_FEATURES)
    model = RandomForestRegressor(n_estimators=20, random_state=42)
    model.fit(df, y)

    model_path = tmp_path / "best_rwh_model.joblib"
    joblib.dump(model, model_path)

    comparison_path = tmp_path / "model_comparison_results.csv"
    with comparison_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["model_name", "r2", "mae", "rmse"])
        writer.writerow(["Random Forest Regressor", "0.9745", "70.89", "115.26"])

    monkeypatch.setattr(backend_main, "BEST_MODEL_PATH", model_path)
    monkeypatch.setattr(backend_main, "COMPARISON_CSV_PATH", comparison_path)
    backend_main.registry.load(model_path)

    return TestClient(backend_main.app)


def test_health_loaded(client_with_model: TestClient):
    res = client_with_model.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["model_loaded"] is True
    assert body["model_name"] == "RandomForestRegressor"
    assert body["expected_features"] == backend_main.MODEL_FEATURES


def test_predict_valid_payload(client_with_model: TestClient):
    payload = {
        "roof_area_m2": 1200,
        "annual_rainfall_mm": 950,
        "runoff_coefficient": 0.82,
        "collection_efficiency": 0.88,
        "storage_capacity_m3": 60,
    }
    res = client_with_model.post("/api/predict", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["predicted_annual_harvest_m3"] > 0
    assert data["features_used"] == backend_main.MODEL_FEATURES
    assert data["artifact_file"] == "best_rwh_model.joblib"


def test_predict_invalid_inputs_rejected(client_with_model: TestClient):
    bad_payload = {
        "roof_area_m2": -50,
        "annual_rainfall_mm": 950,
        "runoff_coefficient": 1.5,
        "collection_efficiency": 0.88,
        "storage_capacity_m3": 0,
    }
    res = client_with_model.post("/api/predict", json=bad_payload)
    assert res.status_code == 422


def test_missing_model_returns_503(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    missing_path = tmp_path / "missing_best_rwh_model.joblib"
    monkeypatch.setattr(backend_main, "BEST_MODEL_PATH", missing_path)
    backend_main.registry.load(missing_path)
    client = TestClient(backend_main.app)

    res = client.post(
        "/api/predict",
        json={
            "roof_area_m2": 1200,
            "annual_rainfall_mm": 950,
            "runoff_coefficient": 0.82,
            "collection_efficiency": 0.88,
            "storage_capacity_m3": 60,
        },
    )
    assert res.status_code == 503
    assert "best_rwh_model.joblib" in res.json()["detail"]


def test_model_info_reads_comparison_csv(client_with_model: TestClient):
    res = client_with_model.get("/api/model-info")
    assert res.status_code == 200
    body = res.json()
    assert body["comparison_available"] is True
    assert len(body["comparison_results"]) == 1
    assert body["comparison_results"][0]["model_name"] == "Random Forest Regressor"
