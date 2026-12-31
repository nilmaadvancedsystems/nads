// O extrator que não para quando o robô religa (30/12/2026: a FABIANA, 277 mil arquivos; a cada religada o WinRAR relia tudo o que já tinha
// saído, quase uma hora, e o servidor religa a cada 2 h). Quem chama é o arquivador-compactado-grande.js, solto do robô:
//   node extrator-por-fora.js <pedido.json> <id>
// Roda o programa do pedido, bate o ponto em <pedido>.vivo e deixa o resultado em <pedido>.fim. O robô acompanha por esses arquivos.
// Para sozinho quando o pedido some ou é de outro id (nunca dois na mesma pasta), quando falta espaço ou passa do prazo.
'use strict';
const fs = require('fs');
const { spawn } = require('child_process');

const [arq, id] = process.argv.slice(2);
const pedidoDeAgora = () => JSON.parse(fs.readFileSync(arq, 'utf8'));
const gravar = (fim, dados) => { const f = arq + fim; fs.writeFileSync(f + '.tmp', JSON.stringify(dados)); fs.renameSync(f + '.tmp', f); };

const pedido = pedidoDeAgora();
if (pedido.id !== id) process.exit(0);
// por cima, sem trocar o arquivo: o Windows recusa a troca enquanto o robô está com ele aberto para ler, e com o robô cheio de trabalho isso é
// quase sempre (30/12/2026, 17h: o ponto não passava). Lido pela metade não vale, e o robô lê de novo
const ponto = () => { try { fs.writeFileSync(arq + '.vivo', JSON.stringify({ id, pid: process.pid, em: Date.now() })); } catch (e) { /* o disco ocupado: no próximo */ } };
ponto();
let erro = '', motivo = '', largado = false, sumiu = 0, acabou = false;
const p = spawn(pedido.programa, pedido.args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
p.stderr.setEncoding('utf8').on('data', d => { if (erro.length < 200000) erro += d; });
function terminar(ok, m) {
  if (acabou) return;
  acabou = true;
  if (largado) process.exit(0);
  // todas as linhas (os arquivos que não saíram): o robô as deixa escritas ao lado do original
  const erros = erro.split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 1000);
  const r = { id, erros, ok: ok && !motivo, cortado: !!motivo, erro: motivo || m || erro.trim().split(/\r?\n/).slice(0, 3).join(' · ').slice(0, 400) || '' };
  // sem o resultado gravado o robô não sabe que acabou: insiste
  (function tentar(n) { try { gravar('.fim', r); process.exit(0); } catch (e) { if (n > 60) process.exit(1); setTimeout(() => tentar(n + 1), 1000); } })(0);
}
p.on('error', e => terminar(false, e.message));
// c null: alguém o derrubou de fora. Tem arquivo cortado: não vale como "quase todo"
p.on('close', c => { if (c === null && !motivo) motivo = 'o programa foi derrubado'; terminar(c === 0, c === 0 ? '' : erro.trim() ? '' : 'o programa saiu com o código ' + c); });
setInterval(() => {
  if (acabou) return;
  try { if (pedidoDeAgora().id === id) sumiu = 0; else sumiu = 9; } catch (e) { sumiu++; }
  if (sumiu >= 2) { largado = true; p.kill(); return; }
  ponto();
  if (Date.now() > pedido.ate) { motivo = 'passou de 12 horas'; p.kill(); return; }
  try { const s = fs.statfsSync(pedido.disco), l = s.bavail * s.bsize; if (l < pedido.folga) { motivo = 'pouco espaço no disco (' + (l / 1024 ** 3).toFixed(1).replace('.', ',') + ' GB livres)'; p.kill(); } } catch (e) { /* no próximo */ }
}, pedido.olharMs || 15000);
