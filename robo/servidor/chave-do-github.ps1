# A chave de leitura desta máquina no GitHub (25/12/2026): com o repositório privado, o robô só baixa o código com ela. É uma
# "deploy key": só lê, e só o nads. A parte secreta nasce aqui e não sai desta máquina.
#
#   .\chave-do-github.ps1                         cria a chave (uma vez) e mostra a parte pública, para o dono pôr no GitHub
#   .\chave-do-github.ps1 -Ligar                  confere que a chave lê o repositório e passa o código daqui a usá-la
#   .\chave-do-github.ps1 -Desligar               volta ao endereço de antes (só serve com o repositório público)
#   -Codigo: a pasta do código (D:\nads no servidor, C:\nads nos PCs); -Chave: onde fica a chave
param([string]$Codigo, [string]$Chave, [switch]$Ligar, [switch]$Desligar)
$ErrorActionPreference = 'Stop'
if (-not $Codigo) { $Codigo = if (Test-Path 'D:\nads\.git') { 'D:\nads' } else { 'C:\nads' } }
if (-not $Chave) { $Chave = if ($Codigo -like 'D:*') { 'D:\nads-dados\github\leitura' } else { Join-Path $env:USERPROFILE '.nads\github-leitura' } }
$SSH = 'git@github.com:nilmaadvancedsystems/nads.git'
$HTTPS = 'https://github.com/nilmaadvancedsystems/nads.git'

# o git do servidor não está no PATH de todos os usuários
$git = @((Get-Command git -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source), 'D:\Programas\Git\cmd\git.exe', "$env:ProgramFiles\Git\cmd\git.exe") | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $git) { throw 'Falta o Git nesta máquina.' }
# o ssh que vem com o Git: o robô do servidor roda como SYSTEM, que não tem o do Windows no PATH
$raiz = Split-Path $git
while ($raiz -and -not (Test-Path (Join-Path $raiz 'usr\bin\ssh-keygen.exe'))) { $raiz = Split-Path $raiz }
if (-not $raiz) { throw "Não achei o ssh que vem com o Git (a partir de $git)." }
$usr = Join-Path $raiz 'usr\bin'
$barra = { param($p) $p -replace '\\', '/' }
# aspas simples: o PowerShell 5.1 tira as duplas ao passar o texto para o git (25/12/2026: gravava só "C:/Program")
$comandoSsh = "'" + (& $barra (Join-Path $usr 'ssh.exe')) + "' -i '" + (& $barra $Chave) + "' -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile='" + (& $barra ($Chave + '.conhecidos')) + "'"
function Rodar-Git { & $git -c safe.directory=* -C $Codigo @args; if ($LASTEXITCODE) { throw ('o git não conseguiu: ' + ($args -join ' ')) } }

if ($Desligar) {
  Rodar-Git remote set-url origin $HTTPS
  & $git -c safe.directory=* -C $Codigo config --unset core.sshCommand
  Write-Host 'Voltou ao endereço de antes.'
  exit 0
}

if (-not (Test-Path $Chave)) {
  $pasta = Split-Path $Chave
  New-Item -ItemType Directory -Force $pasta | Out-Null
  # a linha inteira num texto só: o PowerShell 5.1 tira o texto vazio (a chave sem senha) dos argumentos soltos
  Start-Process -FilePath (Join-Path $usr 'ssh-keygen.exe') -ArgumentList ('-q -t ed25519 -N "" -C "nads-' + $env:COMPUTERNAME + '" -f "' + $Chave + '"') -NoNewWindow -Wait
  if (-not (Test-Path $Chave)) { throw 'A chave não foi criada.' }
  # só o sistema, os administradores e quem criou leem (o ssh recusa a chave aberta para os outros)
  $eu = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  icacls $Chave /inheritance:r /grant:r "*S-1-5-18:F" "*S-1-5-32-544:F" "*${eu}:F" | Out-Null
}

if (-not $Ligar) {
  Write-Host "`
A parte pública da chave desta máquina (pode copiar):`
" -ForegroundColor Cyan
  Get-Content "$Chave.pub"
  Write-Host "`
Ponha em https://github.com/nilmaadvancedsystems/nads/settings/keys/new, com o nome $env:COMPUTERNAME e SEM marcar"
  Write-Host '"Allow write access". Depois rode este arquivo de novo com -Ligar.'
  exit 0
}

# confere a chave antes de trocar o endereço: se ela não lê, nada muda aqui
$env:GIT_SSH_COMMAND = $comandoSsh
$ErrorActionPreference = 'Continue'
& $git ls-remote --exit-code $SSH refs/heads/desenvolvimento | Out-Null
$leu = $LASTEXITCODE -eq 0
$ErrorActionPreference = 'Stop'
Remove-Item Env:GIT_SSH_COMMAND
if (-not $leu) { throw 'A chave ainda não lê o repositório. Ela já foi posta no GitHub? Nada mudou nesta máquina.' }
if (Test-Path (Join-Path $Codigo '.git')) {
  Rodar-Git config core.sshCommand $comandoSsh
  # o endereço só troca depois de o git baixar com o que ficou gravado; se não baixar, volta tudo como estava
  try { Rodar-Git fetch -q $SSH desenvolvimento } catch { & $git -c safe.directory=* -C $Codigo config --unset core.sshCommand; throw }
  Rodar-Git remote set-url origin $SSH
} else {
  & $git -c "core.sshCommand=$comandoSsh" clone --branch desenvolvimento $SSH $Codigo
  if ($LASTEXITCODE) { throw 'O código não foi baixado.' }
  Rodar-Git config core.sshCommand $comandoSsh
}
Write-Host "Pronto: $Codigo baixa o código com a chave desta máquina." -ForegroundColor Green
