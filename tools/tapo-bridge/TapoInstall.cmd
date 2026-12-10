@echo off
echo PersonaLens Tapo install...
powershell -NoProfile -ExecutionPolicy Bypass -Command "iwr https://github.com/bsmkorea1216sj/EvenGlass/archive/refs/heads/feat/claude-bridge.zip -OutFile $env:TEMP\eg.zip; Expand-Archive $env:TEMP\eg.zip $HOME\PersonaLens -Force; Set-Location $HOME\PersonaLens\EvenGlass-feat-claude-bridge\tools\tapo-bridge; & .\install.ps1"
pause
