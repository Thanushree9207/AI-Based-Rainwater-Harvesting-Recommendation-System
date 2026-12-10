from __future__ import annotations

import json
import math
import os
import sys
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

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


def _extract_estimator_name(model: Any) -> str:
    if hasattr(model, "named_steps") and isinstance(model.named_steps, dict):
        steps = list(model.named_steps.values())
        if steps:
            return type(steps[-1]).__name__
    return type(model).__name__


def _load_model() -> tuple[Any, str | None, str | None]:
    if not BEST_MODEL_PATH.exists():
        return None, None, f"Model file not found at '{BEST_MODEL_PATH}'."
    try:
        loaded = joblib.load(BEST_MODEL_PATH)
        if not hasattr(loaded, "predict"):
            raise TypeError("Loaded joblib object does not implement .predict().")
        return loaded, _extract_estimator_name(loaded), None
    except Exception as exc:
        return None, None, f"Failed to load '{BEST_MODEL_PATH}': {exc}"


def main() -> None:
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Missing command (health | predict | model-info)"}))
        sys.exit(1)

    cmd = sys.argv[1]
    model, model_name, model_error = _load_model()

    if cmd == "health":
        print(
            json.dumps(
                {
                    "status": "ok" if model is not None else "model_unavailable",
                    "model_loaded": model is not None,
                    "model_name": model_name,
                    "model_error": model_error,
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
            )
        )
        return

    if cmd == "predict":
        if model is None:
            print(json.dumps({"error": model_error or "Model unavailable"}))
            sys.exit(1)
        payload = json.loads(sys.argv[2])
        ordered_values = [float(payload[f]) for f in MODEL_FEATURES]
        df = pd.DataFrame([ordered_values], columns=MODEL_FEATURES)
        try:
            raw = model.predict(df)
        except Exception:
            raw = model.predict(np.asarray([ordered_values], dtype=float))
        pred = max(float(raw[0]), 0.0)
        if not math.isfinite(pred):
            raise ValueError("Model returned non-finite prediction.")
        print(
            json.dumps(
                {
                    "predicted_annual_harvest_m3": round(pred, 4),
                    "target": TARGET_NAME,
                    "model_name": model_name or "LoadedModel",
                    "artifact_file": BEST_MODEL_PATH.name,
                    "features_used": MODEL_FEATURES,
                    "input_values": dict(zip(MODEL_FEATURES, ordered_values)),
                }
            )
        )
        return

    if cmd == "model-info":
        comp_rows: list[dict[str, Any]] = []
        if COMPARISON_CSV_PATH.exists():
            comp_rows = pd.read_csv(COMPARISON_CSV_PATH).where(pd.notnull, None).to_dict(orient="records")
        test_sample: list[dict[str, Any]] = []
        test_count = 0
        if TEST_PREDICTIONS_CSV_PATH.exists():
            test_df = pd.read_csv(TEST_PREDICTIONS_CSV_PATH)
            test_count = len(test_df)
            test_sample = test_df.head(20).where(pd.notnull, None).to_dict(orient="records")

        feature_names_in = (
            [str(x) for x in model.feature_names_in_]
            if model is not None and hasattr(model, "feature_names_in_")
            else None
        )
        model_params = None
        if model is not None and hasattr(model, "get_params"):
            raw_params = model.get_params(deep=False)
            model_params = {
                str(k): (v if isinstance(v, (str, int, float, bool)) or v is None else str(v))
                for k, v in raw_params.items()
            }

        print(
            json.dumps(
                {
                    "model_loaded": model is not None,
                    "model_name": model_name,
                    "model_error": model_error,
                    "artifact_file": BEST_MODEL_PATH.name,
                    "expected_features": MODEL_FEATURES,
                    "model_feature_names_in": feature_names_in,
                    "model_parameters": model_params,
                    "target": TARGET_NAME,
                    "comparison_available": len(comp_rows) > 0,
                    "comparison_results": comp_rows,
                    "test_predictions_available": test_count > 0,
                    "test_predictions_count": test_count,
                    "test_predictions_sample": test_sample,
                }
            )
        )
        return

    print(json.dumps({"error": f"Unknown command: {cmd}"}))
    sys.exit(1)


if __name__ == "__main__":
    main()
