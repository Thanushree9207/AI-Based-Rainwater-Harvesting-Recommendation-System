"""
Helper script to generate model/rainwater_harvesting_rf_model.joblib ONLY when
the pre-trained .joblib file is missing from the model/ directory.

Uses the exact dataset, split, target, feature order, and RandomForestRegressor
hyperparameters documented in model/model_evaluation_report.txt.
"""

import json
import os
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA_PATH = os.path.join(ROOT, "data", "building_dataset.csv")
MODEL_PATH = os.path.join(ROOT, "model", "rainwater_harvesting_rf_model.joblib")
METRICS_PATH = os.path.join(ROOT, "model", "model_metrics.json")

FEATURES = [
    "roof_area_m2",
    "annual_rainfall_mm",
    "runoff_coefficient",
    "collection_efficiency",
    "storage_capacity_m3",
]
TARGET = "estimated_annual_harvest_m3"


def main():
    if os.path.exists(MODEL_PATH):
        print(f"Existing model already present at: {MODEL_PATH}")
        print("Skipping training to preserve the existing trained model.")
        return

    df = pd.read_csv(DATA_PATH)
    clean_df = df.dropna(subset=FEATURES + [TARGET])

    X = clean_df[FEATURES]
    y = clean_df[TARGET]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    model = RandomForestRegressor(
        n_estimators=400,
        max_depth=16,
        min_samples_leaf=1,
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X_train, y_train)

    preds = model.predict(X_test)
    mae = float(mean_absolute_error(y_test, preds))
    rmse = float(np.sqrt(mean_squared_error(y_test, preds)))
    r2 = float(r2_score(y_test, preds))

    os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)
    joblib.dump(model, MODEL_PATH)
    print(f"Saved model to: {MODEL_PATH}")
    print(f"Held-out Test MAE:  {mae:.4f} m3/year")
    print(f"Held-out Test RMSE: {rmse:.4f} m3/year")
    print(f"Held-out Test R2:   {r2:.6f}")

    if not os.path.exists(METRICS_PATH):
        metrics = {
            "training_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
            "mae_m3_year": round(mae, 4),
            "rmse_m3_year": round(rmse, 4),
            "r2": round(r2, 6),
        }
        with open(METRICS_PATH, "w", encoding="utf-8") as f:
            json.dump(metrics, f, indent=2)


if __name__ == "__main__":
    main()
