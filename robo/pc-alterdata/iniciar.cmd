@echo off
rem O robo do Alterdata neste PC. Se sair, puxa o codigo novo (ramo desenvolvimento) e liga de novo.
rem Codigo 3: ja existe outro rodando. Registro: robo\alterdata-no-pc.log
rem NAO MUDAR O TAMANHO daqui ate o pull (ver o fim)..........
cd /d "%~dp0.."
:laco
for /f %%H in ('git -C .. rev-parse HEAD 2^>nul') do set ANTES=%%H
git -C .. checkout -q -- robo/__pycache__ 2>nul
git -C .. pull -q --ff-only origin desenvolvimento >> alterdata-no-pc.log 2>&1
set PULL=%errorlevel%
set ESPERA=11
if not defined FALHAS set FALHAS=0
if %PULL%==0 set FALHAS=0
if not %PULL%==0 set /a FALHAS+=1
if %FALHAS% GEQ 2 set ESPERA=601
if not %PULL%==0 echo %date% %time% [iniciar] o git pull falhou, codigo %PULL%, falhas seguidas: %FALHAS%. Ligo com o codigo que tenho; da segunda falha em diante, se sair, espero 10 min >> alterdata-no-pc.log
git -C .. diff --quiet %ANTES% HEAD -- robo/package-lock.json 2>nul || call npm ci --omit=dev >> alterdata-no-pc.log 2>&1
node alterdata-no-pc.js >> alterdata-no-pc.log 2>&1
if %errorlevel%==3 exit /b
ping -n %ESPERA% 127.0.0.1 >nul
goto laco
rem ---- por que e assim (30/12/2026) ----
rem O checkout desfaz SO o que o Python recompilou em robo\__pycache__ (ja esteve no git e travava o pull); fora do git, nao faz nada.
rem Pull que falhou duas vezes seguidas espera 10 min (601 pings) antes de tentar de novo, e nao 10 s: cada ligada custa leituras
rem do banco. Na primeira falha ainda sao 10 s: ao ligar o PC, o pull roda antes de a rede subir e passa logo depois.
rem O tamanho: o cmd le este arquivo pela posicao em bytes, e o pull troca o arquivo com ele rodando. A linha depois do pull
rem tem de comecar no mesmo byte da versao anterior (473); se mexer no comeco, acerte os pontos da linha 4.
