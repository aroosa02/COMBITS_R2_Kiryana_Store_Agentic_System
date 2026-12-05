$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "Starting Kiryana Dost FastAPI Backend on http://localhost:8000 ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; python -m uvicorn app.main:app --host 0.0.0.0 --port 8000"
Write-Host "Starting Kiryana Dost Next.js Frontend on http://localhost:3000 ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev"
Write-Host "Open http://localhost:3000/demo for side-by-side Customer + Owner live demo!"
