# O robô do Alterdata num PC Windows

O mesmo robô dos relatórios do Alterdata do NILMA-SERVER (balancete, razão, importação de lançamentos e as notas do Fiscal), rodando num PC onde alguém deixa o **Alterdata Contábil e o Fiscal abertos e logados**. A fila é a mesma do servidor: quem estiver com o Contábil pronto pega o pedido, e os dois juntos nunca fazem o mesmo pedido.

**Atenção:** enquanto atende um pedido (1 a 2 minutos), o robô usa o mouse e o teclado deste PC. A tela precisa ficar destravada.

## Instalar (uma vez)

O repositório é privado: ponha o `instalar.ps1` e o `robo/servidor/chave-do-github.ps1` em Downloads. No meio, ele mostra a
chave de leitura deste PC, que o dono põe no GitHub (Settings › Deploy keys, sem escrita).

No PowerShell do PC, com o usuário que fica logado no Alterdata:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
& $env:USERPROFILE\Downloads\instalar.ps1
```

O instalador instala o Git, o Node e o Python se faltarem, baixa o código em `C:\nads`, instala o pywinauto, pede o `firebase login` (a conta do escritório), cria o atalho na pasta Inicializar e liga o robô.

## Depois

- Atualiza sozinho: a cada 5 min olha o GitHub; com código novo do robô, termina o pedido do meio e reinicia com o código novo.
- Registro: `C:\nads\robo\alterdata-no-pc.log`. Na Central dos robôs e no banco, o PC aparece como `pc-<nome do computador>` (`robo/alterdata.maquinas`).
- Parar: feche o `node.exe` do `alterdata-no-pc.js` (Gerenciador de Tarefas) e tire o atalho `nads-alterdata` da pasta Inicializar.

## Reiniciar de longe

Este PC não está na Central dos robôs. Para reiniciar sem ir até ele: um commit que mude só este LEIAME no ramo
`desenvolvimento`. O robô vê em uns 15 s, termina o pedido do meio e o `iniciar.cmd` liga de novo; o servidor não reinicia.

- 07/12/2026: reinício pedido pelo Vitor (recebia os pedidos e não começava).
