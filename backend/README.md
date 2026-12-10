# Rainwater Harvesting Prediction Backend (FastAPI)

This directory contains the Python FastAPI backend that loads your trained `best_rwh_model.joblib` file and serves predictions to the React frontend.

## 1. Place your trained model artifacts

Copy the files produced by your training pipeline into `backend/artifacts/`:

- `backend/artifacts/best_rwh_model.joblib`
- `backend/artifacts/random_forest_rwh_model.joblib`
- `backend/artifacts/model_comparison_results.csv`
- `backend/artifacts/best_model_test_predictions.csv`

## 2. Recommended for Google AI Studio: Deploy to Google Cloud Run

Because Google AI Studio runs a Node.js web runtime (without Python `joblib` / `scikit-learn`), deploy `backend/` to **Google Cloud Run** and connect it via AI Studio Secrets:

```bash
# 1. Copy your .joblib and .csv files into backend/artifacts/
# 2. Deploy the FastAPI service to Google Cloud Run
gcloud run deploy rwh-python-api \
  --source backend \
  --region asia-southeast1 \
  --allow-unauthenticated
```

3. Copy the resulting Cloud Run URL (for example `https://rwh-python-api-xxxx.a.run.app`).
4. In **Google AI Studio → Settings → Secrets**, add:
   - Key: `PYTHON_BACKEND_URL`
   - Value: `https://rwh-python-api-xxxx.a.run.app`

The Express server (`server.ts`) inside AI Studio automatically forwards `/api/health`, `/api/predict`, and `/api/model-info` to your live Cloud Run Python service with no CORS issues.

## 3. Optional Local Execution (Windows / macOS / Linux)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

In a second terminal at project root (set `PYTHON_BACKEND_URL=http://127.0.0.1:8000` in `.env`):

```bash
npm install
npm run dev
```

## 4. Run Backend Tests

```bash
cd backend
pytest -v
```
