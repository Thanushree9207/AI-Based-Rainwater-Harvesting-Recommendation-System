@echo off
cd /d "%~dp0"
if not exist ".venv" (
    python -m venv .venv
)
call ".venv\Scripts\activate.bat"
pip install -r requirements.txt
echo Starting FastAPI backend on http://127.0.0.1:8000 ...
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
