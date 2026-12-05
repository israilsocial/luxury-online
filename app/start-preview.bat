@echo off
rem Serves the prebuilt preview in dist\ on http://127.0.0.1:43960. Needs Node only, not npm.
cd /d "%~dp0"
set GAME_PORT=43960
start "" "http://127.0.0.1:43960/index.html#game"
node scripts\serve.mjs
