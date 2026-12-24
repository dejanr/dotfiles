@echo off
setlocal
set "BNET=C:\Program Files (x86)\Battle.net"
start "" "%BNET%\Battle.net Launcher.exe"
set /a N=0
:loop
ping -n 4 127.0.0.1 >nul
set /a N+=1
tasklist | find "Wow.exe" >nul
if not errorlevel 1 goto started
if %N% geq 10 (
  tasklist | find "Battle.net.exe" >nul
  if errorlevel 1 goto done
)
"%BNET%\Battle.net.exe" --exec="launch WoWF"
goto loop
:started
rem Battle.net is no longer needed once the game client is running.
taskkill /f /im "Battle.net.exe" >nul 2>&1
:waitgame
ping -n 5 127.0.0.1 >nul
tasklist | find "Wow.exe" >nul
if not errorlevel 1 goto waitgame
:done
rem Close the Battle.net client and its background agent with the game.
taskkill /f /im "Battle.net.exe" >nul 2>&1
taskkill /f /im "Battle.net Launcher.exe" >nul 2>&1
taskkill /f /im "Agent.exe" >nul 2>&1
