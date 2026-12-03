# Instala no NILMA-SERVER o Balancete e Razao do Alterdata da madrugada (02/12/2026), do PC do escritorio, pelo
# compartilhamento administrativo. So ACRESCENTA: uma pasta em D:\nads-dados e uma tarefa propria; nao mexe no D:\nads,
# nao reinicia nada e nao encosta nos outros robos nem no banco do Alterdata.
#   .\instalar-alterdata-noturno.ps1 [-PgBin C:\nads-bancos\pg18\pgsql\bin] [-Empresas 292] [-Hora 03:30]
param(
  [string]$Servidor = 'NILMA-SERVER',
  [string]$PgBin = 'C:\nads-bancos\pg18\pgsql\bin',
  [int[]]$Empresas = @(49, 66, 237, 252, 292, 299, 313),
  [string]$Hora = '03:30',
  [string]$Usuario = 'Administrador'
)
$ErrorActionPreference = 'Stop'
$robo = Split-Path $PSScriptRoot -Parent
$destino = "\\$Servidor\d`$\nads-dados\alterdata-noturno"
New-Item -ItemType Directory -Force "$destino\bin" | Out-Null

Copy-Item "$robo\alterdata-noturno.js" $destino -Force
foreach ($f in 'alterdata-noturno.cmd', 'alterdata-noturno.vbs') {
  $texto = (Get-Content "$PSScriptRoot\$f" -Raw) -replace "`r?`n", "`r`n"
  [IO.File]::WriteAllText("$destino\$f", $texto, [Text.Encoding]::ASCII)
}
foreach ($f in 'pg_restore.exe', 'libpq.dll', 'libcrypto-3-x64.dll', 'libssl-3-x64.dll', 'libiconv-2.dll', 'libintl-9.dll', 'liblz4.dll', 'libzstd.dll', 'libwinpthread-1.dll', 'zlib1.dll') {
  Copy-Item "$PgBin\$f" "$destino\bin" -Force
}
$config = '{ "empresas": [' + ($Empresas -join ', ') + '], "meses": 12 }'
[IO.File]::WriteAllText("$destino\alterdata-noturno.json", $config)

# /it: roda na sessao ja logada do usuario do robo (a do arquivador), sem guardar senha; /rl limited: sem elevacao
$acao = 'wscript.exe D:\nads-dados\alterdata-noturno\alterdata-noturno.vbs'
schtasks /create /s $Servidor /tn nads-alterdata-noturno /tr $acao /sc daily /st $Hora /ru $Usuario /it /rl limited /f
if ($LASTEXITCODE -ne 0) { throw 'a tarefa nao foi criada' }
schtasks /query /s $Servidor /tn nads-alterdata-noturno /v /fo list
