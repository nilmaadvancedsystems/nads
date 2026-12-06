@echo off
rem O Gravador de rotinas (02/12/2026): abre a janelinha de gravar a rotina (gravador.py) sem console.
set PYW=pythonw
if exist "D:\Programas\Python313\pythonw.exe" set PYW=D:\Programas\Python313\pythonw.exe
start "" "%PYW%" -I "%~dp0gravador.py"