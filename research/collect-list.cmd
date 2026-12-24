@echo off
rem Audits the clinic websites of our own list, without any key. Double-click it. See research\README.md.
title SEO MENA Engine: auditing clinic websites
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get the LTS version from https://nodejs.org and install it,
  echo then double-click this file again.
  echo.
  pause
  exit /b 1
)
node research\start.mjs --list
echo.
pause
