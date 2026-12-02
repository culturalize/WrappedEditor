@echo off
cd /d "%~dp0"
echo Starting Spotify Wrapped 2026 Editor at http://localhost:5173
start "" http://localhost:5173/
python -m http.server 5173
