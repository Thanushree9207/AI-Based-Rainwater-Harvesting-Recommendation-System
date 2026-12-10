from __future__ import annotations

import csv
import math
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

# Exact feature order used during model training
MODEL_FEATURES: list[str] = [
    "roof_area_m2",
    "annual_rainfall_mm",
    "runoff_coefficient",
    "collection_efficiency",
    "storage_capacity_m3",
]

TARGET_NAME = "estimated_annual_harvest_m3"

BACKEND_ROOT = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = Path(os.getenv("RWH_ARTIFACTS_DIR", str(BACKEND_ROOT / "artifacts")))
BEST_MODEL_PATH = Path(os.getenv("RWH_MODEL_PATH", str(ARTIFACTS_DIR / "best_rwh_model.joblib")))
RF_MODEL_PATH = ARTIFACTS_DIR / "random_forest_rwh_model.joblib"
COMPARISON_CSV_PATH = ARTIFACTS_DIR / "model_comparison_results.csv"
TEST_PREDICTIONS_CSV_PATH = ARTIFACTS_DIR / "best_model_test_predictions.csv"


class ModelRegistry:
    def __init__(self) -> None:
        self.model: Any = None
        self.model_error: str | None = None
        self.model_name: str | None = None

    def load(self, model_path: Path = BEST_MODEL_PATH) -> None:
        if not model_path.exists():
            self.model = None
            self.model_name = None
            self.model_error = (
                f"Trained model file not found at '{model_path}'. "
                "Place your trained 'best_rwh_model.joblib' inside 'backend/artifacts/' and restart or reload."
            )
            return

        try:
            loaded = joblib.load(model_path)
            if not hasattr(loaded, "predict"):
                raise TypeError("Loaded joblib object does not implement a .predict() method.")
            self.model = loaded
            self.model_name = _extract_estimator_name(loaded)
            self.model_error = None
        except Exception as exc:
            self.model = None
            self.model_name = None
            self.model_error = f"Failed to load trained model from '{model_path}': {exc}"


def _extract_estimator_name(model: Any) -> str:
    if hasattr(model, "named_steps") and isinstance(model.named_steps, dict):
        steps = list(model.named_steps.values())
        if steps:
            return type(steps[-1]).__name__
    return type(model).__name__


registry = ModelRegistry()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    registry.load()
    yield


app = FastAPI(
    title="AI-Based Rainwater Harvesting Prediction API",
    description="FastAPI service serving the trained best_rwh_model.joblib rainwater harvesting predictor.",
    version="1.0.0",
    lifespan=lifespan,
)

cors_origins_env = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173",
)
allowed_origins = [origin.strip() for origin in cors_origins_env.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PredictionRequest(BaseModel):
    roof_area_m2: float = Field(..., gt=0, le=200000, description="Size of rooftop in square metres")
    annual_rainfall_mm: float = Field(..., gt=0, le=15000, description="Average yearly rainfall in mm")
    runoff_coefficient: float = Field(..., gt=0, le=1.0, description="Roof water runoff factor (0 to 1)")
    collection_efficiency: float = Field(..., gt=0, le=1.0, description="Water collection efficiency (0 to 1)")
    storage_capacity_m3: float = Field(..., gt=0, le=100000, description="Available tank capacity in cubic metres")

    @field_validator("*")
    @classmethod
    def check_finite(cls, v: float) -> float:
        if not math.isfinite(v):
            raise ValueError("Input must be a finite numeric value.")
        return float(v)


class PredictionResponse(BaseModel):
    predicted_annual_harvest_m3: float
    target: str
    model_name: str
    artifact_file: str
    features_used: list[str]
    input_values: dict[str, float]


def _read_csv_rows(path: Path, limit: int | None = None) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    rows: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for idx, row in enumerate(reader):
            if limit is not None and idx >= limit:
                break
            parsed: dict[str, Any] = {}
            for k, val in row.items():
                if val is None or val == "":
                    parsed[k] = None
                    continue
                try:
                    num = float(val)
                    parsed[k] = int(num) if num.is_integer() and "." not in val else num
                except ValueError:
                    parsed[k] = val
            rows.append(parsed)
    return rows


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    if registry.model is None and BEST_MODEL_PATH.exists():
        registry.load()

    return {
        "status": "ok" if registry.model is not None else "model_unavailable",
        "model_loaded": registry.model is not None,
        "model_name": registry.model_name,
        "model_error": registry.model_error,
        "artifact_file": BEST_MODEL_PATH.name,
        "expected_features": MODEL_FEATURES,
        "target": TARGET_NAME,
        "artifacts_available": {
            "best_rwh_model": BEST_MODEL_PATH.exists(),
            "random_forest_rwh_model": RF_MODEL_PATH.exists(),
            "model_comparison_results": COMPARISON_CSV_PATH.exists(),
            "best_model_test_predictions": TEST_PREDICTIONS_CSV_PATH.exists(),
        },
    }


@app.post("/api/predict", response_model=PredictionResponse)
def predict_rainwater_harvest(payload: PredictionRequest) -> PredictionResponse:
    # Re-attempt load if artifact was copied after server started
    if registry.model is None:
        registry.load()

    if registry.model is None:
        raise HTTPException(
            status_code=503,
            detail=registry.model_error or "Trained prediction model is not loaded.",
        )

    ordered_values = [
        payload.roof_area_m2,
        payload.annual_rainfall_mm,
        payload.runoff_coefficient,
        payload.collection_efficiency,
        payload.storage_capacity_m3,
    ]

    try:
        # Preserve exact feature names and order using a single-row DataFrame
        features_df = pd.DataFrame([ordered_values], columns=MODEL_FEATURES)
        try:
            raw_pred = registry.model.predict(features_df)
        except Exception:
            # Fallback to ordered 2D numpy array only if estimator rejects DataFrame column metadata
            raw_pred = registry.model.predict(np.asarray([ordered_values], dtype=float))

        predicted_value = float(raw_pred[0])
        if not math.isfinite(predicted_value):
            raise ValueError("Model returned a non-finite prediction.")
        predicted_value = max(predicted_value, 0.0)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Prediction failed while executing trained model: {exc}",
        ) from exc

    return PredictionResponse(
        predicted_annual_harvest_m3=round(predicted_value, 4),
        target=TARGET_NAME,
        model_name=registry.model_name or "LoadedModel",
        artifact_file=BEST_MODEL_PATH.name,
        features_used=MODEL_FEATURES,
        input_values=dict(zip(MODEL_FEATURES, ordered_values)),
    )


@app.get("/api/model-info")
def get_model_info() -> dict[str, Any]:
    if registry.model is None and BEST_MODEL_PATH.exists():
        registry.load()

    comparison_rows = _read_csv_rows(COMPARISON_CSV_PATH)
    test_pred_sample = _read_csv_rows(TEST_PREDICTIONS_CSV_PATH, limit=20)
    total_test_pred_rows = 0
    if TEST_PREDICTIONS_CSV_PATH.exists():
        with TEST_PREDICTIONS_CSV_PATH.open("r", encoding="utf-8-sig") as f:
            total_test_pred_rows = max(sum(1 for _ in f) - 1, 0)

    feature_names_in: list[str] | None = None
    if registry.model is not None and hasattr(registry.model, "feature_names_in_"):
        feature_names_in = [str(x) for x in registry.model.feature_names_in_]

    model_params: dict[str, Any] | None = None
    if registry.model is not None and hasattr(registry.model, "get_params"):
        raw_params = registry.model.get_params(deep=False)
        model_params = {
            str(k): (v if isinstance(v, (str, int, float, bool)) or v is None else str(v))
            for k, v in raw_params.items()
        }

    return {
        "model_loaded": registry.model is not None,
        "model_name": registry.model_name,
        "model_error": registry.model_error,
        "artifact_file": BEST_MODEL_PATH.name,
        "expected_features": MODEL_FEATURES,
        "model_feature_names_in": feature_names_in,
        "model_parameters": model_params,
        "target": TARGET_NAME,
        "comparison_available": len(comparison_rows) > 0,
        "comparison_results": comparison_rows,
        "test_predictions_available": total_test_pred_rows > 0,
        "test_predictions_count": total_test_pred_rows,
        "test_predictions_sample": test_pred_sample,
    }
