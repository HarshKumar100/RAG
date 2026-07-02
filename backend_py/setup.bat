@echo off
echo ============================================
echo   Legal RAG — Python Backend Setup
echo ============================================

echo.
echo [1/3] Creating virtual environment...
python -m venv venv
if errorlevel 1 (
    echo ERROR: Python is not installed or not in PATH.
    pause
    exit /b 1
)

echo.
echo [2/3] Installing dependencies...
call venv\Scripts\activate.bat
pip install --upgrade pip
pip install -r requirements.txt

echo.
echo [3/3] Setup complete!
echo.
echo ============================================
echo   To start the backend, run:
echo   start.bat
echo ============================================
pause
