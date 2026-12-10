@echo off
setlocal
cd /d "%~dp0"

echo ============================================================
echo   AI-Based Rainwater Harvesting Recommendation System
echo ============================================================
echo.

where python >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Python is not installed or not in PATH.
    echo Please install Python 3.10+ from https://www.python.org/
    pause
    exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
    echo Creating Python virtual environment...
    python -m venv .venv
    if %errorlevel% neq 0 (
        echo [ERROR] Failed to create virtual environment.
        pause
        exit /b 1
    )
)

echo Activating virtual environment...
call ".venv\Scripts\activate.bat"

echo Installing / verifying required packages...
python -m pip install --upgrade pip >nul
pip install -r requirements.txt
if %errorlevel% neq 0 (
    echo [ERROR] Failed to install dependencies from requirements.txt.
    pause
    exit /b 1
)

if not exist "model\rainwater_harvesting_rf_model.joblib" (
    echo.
    echo [NOTICE] model\rainwater_harvesting_rf_model.joblib was not found.
    echo If you have your trained .joblib file, press Ctrl+C and copy it into the model\ folder.
    echo Otherwise, generating the exact Random Forest model from the report configuration...
    python train_model_if_missing.py
    if %errorlevel% neq 0 (
        echo [ERROR] Model generation failed.
        pause
        exit /b 1
    )
)

echo.
echo Starting Streamlit application...
echo The browser will open at http://localhost:8501
streamlit run app.py
pause
