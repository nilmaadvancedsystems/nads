// Atualizar e reiniciar o PC do escritório pela Central dos robôs (30/11/2026, o dono: "faz um jeito de atualizar isso
// remoto"). O claude-do-pc.js roda dentro do laço (claude-do-pc-laco.cmd), que liga de novo em 30 s quando ele sai (menos
// com o código 3). Então:
//   - reiniciar: sai (código 0) e o laço liga de novo;
//   - atualizar: git pull --ff-only na pasta do nads; com código novo, sai e o laço liga com ele; sem nada novo, só avisa.
// Fora do laço (alguém rodou o node na mão) recusa: sair ali desligaria o robô de vez.
// Cuidado para quem mexer depois: o git pull não pode trocar o claude-do-pc-laco.cmd enquanto ele roda (o cmd lê o .bat aos
// pedaços); mudança nele, só à mão na máquina.
'use strict';
const path = require('path');
const { execFile, execFileSync } = require('child_process');

const RAIZ = path.join(__dirname, '..');
const ESPERA_PARA_SAIR_MS = 2000;

/** Este processo roda dentro do laço? (o pai é o cmd do claude-do-pc-laco.cmd) */
function dentroDoLaco(ppid = process.ppid) {
  try {
    const linha = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', '(Get-CimInstance Win32_Process -Filter "ProcessId=' + Number(ppid) + '").CommandLine'],
      { windowsHide: true, timeout: 20000 }).toString();
    return /claude-do-pc-laco/i.test(linha);
  } catch (e) { return false; }
}

const git = (args, cwd) => new Promise((ok, falha) => {
  execFile('git', args, { cwd, windowsHide: true, timeout: 120000 }, (err, out, errs) => {
    if (err) falha(new Error(String(errs || err.message).trim().split('\n').filter(Boolean).slice(-1)[0] || err.message));
    else ok(String(out || '').trim());
  });
});

/**
 * Os ganchos da Central para o PC do escritório: { reiniciar(motivo), atualizar(maquina, motivo) }. o (para o teste):
 * { log, raiz, rodarGit(args) → texto, sair(código), noLaco() → boolean }.
 */
function criarGanchosDoEscritorio(o = {}) {
  const log = o.log || console.log;
  const raiz = o.raiz || RAIZ;
  const rodarGit = o.rodarGit || (args => git(args, raiz));
  const sair = o.sair || (codigo => process.exit(codigo));
  const noLaco = o.noLaco || dentroDoLaco;
  const naoNoLaco = () => new Error('Este robô não está rodando no laço (claude-do-pc-laco.cmd): reinicie na própria máquina.');
  const sairDaqui = porque => { log('central: ' + porque + '; saindo para o laço ligar de novo'); setTimeout(() => sair(0), ESPERA_PARA_SAIR_MS); };
  return {
    reiniciar(motivo) {
      if (!noLaco()) throw naoNoLaco();
      sairDaqui('reinício pedido (' + String(motivo || '').slice(0, 80) + ')');
      return 'Saindo agora: o laço liga o robô de novo em uns 30 s.';
    },
    async atualizar(maquina, motivo) {
      if (!noLaco()) throw naoNoLaco();
      const antes = await rodarGit(['rev-parse', '--short', 'HEAD']);
      try { await rodarGit(['pull', '--ff-only']); } catch (e) { throw new Error('O git pull não deu: ' + e.message); }
      const depois = await rodarGit(['rev-parse', '--short', 'HEAD']);
      if (antes === depois) return 'Já estava no código mais novo (' + antes + '): nada a reiniciar.';
      sairDaqui('código novo ' + antes + ' → ' + depois + ' (' + String(motivo || '').slice(0, 60) + ')');
      return 'Código novo (' + antes + ' → ' + depois + '): reinicia em 2 s e o laço liga com ele em uns 30 s.';
    },
  };
}

module.exports = { criarGanchosDoEscritorio, dentroDoLaco };
