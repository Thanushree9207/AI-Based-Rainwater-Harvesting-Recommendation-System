# AI-Based Rainwater Harvesting Recommendation System

Complete Streamlit web application for building-level rainwater harvesting analysis, machine-learning prediction, and engineering recommendation screening.

## Folder Structure

```text
streamlit_project/
├── app.py                              # Main Streamlit application (7 sections)
├── requirements.txt                    # Python dependencies
├── run_app.bat                         # One-click Windows launcher
├── train_model_if_missing.py          # Optional helper if .joblib is missing
├── README.md                           # Setup and VS Code execution guide
├── data/
│   └── building_dataset.csv            # Original 1,800-row building dataset
└── model/
    ├── rainwater_harvesting_rf_model.joblib   # Place your trained .joblib model here
    ├── model_metrics.json              # Preserved held-out evaluation metrics
    └── model_evaluation_report.txt     # Original model evaluation report
```

## Important Note on Missing Model Binary

The file `rainwater_harvesting_rf_model.joblib` was not included in the uploaded attachment set.
- **If you already have `rainwater_harvesting_rf_model.joblib`:** Copy it into `streamlit_project/model/rainwater_harvesting_rf_model.joblib`. `app.py` will load it directly without retraining.
- **If you need to restore it:** Run `python train_model_if_missing.py` (or double-click `run_app.bat`). It builds the `RandomForestRegressor` using the exact hyperparameters (`n_estimators=400`, `max_depth=16`, `min_samples_leaf=1`, `random_state=42`, 80:20 split) documented in `model_evaluation_report.txt`.

## Running on Windows in VS Code

### Option 1: One-click `.bat` launcher
1. Open the `streamlit_project` folder in Windows Explorer.
2. Double-click `run_app.bat`.
3. Wait for dependencies to install; your browser will open at `http://localhost:8501`.

### Option 2: VS Code Integrated Terminal
1. Open the `streamlit_project` folder in VS Code (`File -> Open Folder`).
2. Open the terminal (`Ctrl + ~`).
3. Create and activate a virtual environment:
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```
   *(If PowerShell execution policy blocks activation, run `.\.venv\Scripts\activate.bat` in Command Prompt.)*
4. Install dependencies:
   ```powershell
   pip install -r requirements.txt
   ```
5. Ensure `model\rainwater_harvesting_rf_model.joblib` exists (copy yours in, or run `python train_model_if_missing.py`).
6. Launch the app:
   ```powershell
   streamlit run app.py
   ```
7. Open `http://localhost:8501` in your browser.

## Testing Checklist

- **Overview Dashboard**: Verify 1,800 buildings, total harvesting potential (`2,101,068 m³`), average rainfall (`1,099.5 mm`), average roof area (`1,587.4 m²`), total water demand (`5,851,430 m³`), and distinct aggregate vs. average coverage percentages.
- **Building Explorer**: Test text search, campus/type/zone/condition filters, column sorting, pagination, and CSV export.
- **Building Details**: Select any building (`RWH-00001`, etc.) and verify all 18 attributes and water-balance equations.
- **Potential Analysis**: Inspect campus-wise, category-wise, rainfall, roof area, harvesting potential, and demand-coverage charts, plus high/low potential comparisons.
- **ML Prediction**: Test the 5 sample rows from `model_evaluation_report.txt` and verify input validation blocks invalid values.
- **Recommendations**: Test custom parameter recommendations and review portfolio-wide maintenance, high-potential, demand-gap, and storage-constrained tables.
- **About and Data**: Verify disclosure of synthetic dataset, preserved evaluation metrics (`MAE: 70.89`, `RMSE: 115.26`, `R²: 0.9745`), and water-balance assumptions.
