@echo off
rem O Balancete e o Razao do Alterdata do nads, tirados do backup da madrugada (02/12/2026, robo/alterdata-noturno.js).
rem Tarefa propria do NILMA-SERVER, nads-alterdata-noturno, todo dia as 03:30 (o backup termina perto das 02:05), com o
rem usuario do robo (o mesmo firebase login). Nao encosta no arquivador nem nos outros robos, e do backup so le.
rem Instalado em D:\nads-dados\alterdata-noturno\ (fora do git): este .cmd, o .vbs, o alterdata-noturno.js, o
rem alterdata-noturno.json (as empresas) e bin\ (o pg_restore 18 com as DLLs). Do D:\nads\robo so usa o acesso ao banco.
rem Log: D:\nads-dados\alterdata-noturno\alterdata-noturno.log
cd /d "%~dp0"
set NODE=D:\Programas\nodejs\node.exe
set LOG=%~dp0alterdata-noturno.log
for %%A in ("%LOG%") do if %%~zA GTR 1000000 move /y "%LOG%" "%LOG%.1" >nul
set SCRIPT=%~dp0alterdata-noturno.js
rem quando o codigo chegar pelo desenvolvimento, passa a valer o do repositorio
if exist D:\nads\robo\alterdata-noturno.js set SCRIPT=D:\nads\robo\alterdata-noturno.js
"%NODE%" --max-old-space-size=4096 "%SCRIPT%" --config "%~dp0alterdata-noturno.json" --pg-restore "%~dp0bin\pg_restore.exe" --robo D:\nads\robo >> "%LOG%" 2>&1
exit /b %errorlevel%
