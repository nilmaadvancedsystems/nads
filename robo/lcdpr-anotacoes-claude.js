// O Claude do PC do escritório lendo o que está escrito À MÃO nos papéis do LCDPR (10/12/2026, o dono: "ele nao ta lendo
// nem data nem o banco escrito"; escolheu o Claude do PC, não o Gemini da nuvem).
//
// O "Conferir papéis" (nads › LCDPR) lê cada página digitalizada no navegador, mas o OCR de lá (Tesseract) só lê letra de
// máquina: o "PG BB 02/10/26" de caneta passa em branco. Então a tela deixa a imagem da página (JPEG de ~1100 px, em
// base64) em lcdprEmpresas/{empresa}/leiturasAMao/{id} { status: 'pendente', imagem } e espera. Aqui (claude-do-pc.js),
// cada página vira um `claude -p` da assinatura (sem API), como o WhatsApp:
//   - SEM nenhuma ferramenta (`--tools ""`), sem MCP, numa pasta vazia, sem guardar sessão: o Claude só vê a imagem;
//   - a imagem vai pela entrada em stream-json (o -p de texto não leva imagem);
//   - a resposta é só um JSON { anotacao, banco, dia }; a tela entende (core: lcdpr/anotacao.ts); o robô apaga o
//     pedido 5 min depois (a tela não apaga: o disjuntor de gravação dela conta 60 por minuto na coleção).
// A imagem sai do banco assim que o Claude responde. O banco é lido pelo admin SDK (as regras do lcdprEmpresas já deixam
// a tela gravar ali).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { FieldValue } = require('firebase-admin/firestore');

const CLAUDE = process.env.CLAUDE_EXE || path.join(os.homedir(), '.local', 'bin', 'claude.exe');
const SUBCOLECAO = 'leiturasAMao';
// o haiku leu certo as anotações das páginas do Carlos (10/12/2026: "PG BB 02/10/26", "PG Sicoob 06/10"), em ~5 s
const MODELO = process.env.LCDPR_CLAUDE_MODELO || 'haiku';
const LIMITE_MS = 60000;
/** quantas páginas ao mesmo tempo (o PDF chega com dezenas de páginas de uma vez) */
const JUNTAS = 2;
const PASTA = path.join(os.tmpdir(), 'nilma-lcdpr');
/** o pedido esquecido (a tela fechou) some depois de 30 min; o lido, 5 min depois da resposta (a tela não apaga) */
const VELHO_MS = 30 * 60000;
const LIDO_MS = 5 * 60000;

const INSTRUCOES = [
  'Você lê documentos fiscais digitalizados de um produtor rural (nota fiscal, boleto, conta de luz, recibo).',
  'Procure SÓ a anotação escrita À MÃO (de caneta) que diz como e quando o documento foi pago, por exemplo',
  '"PG BB 02/10/26", "PG Sicoob 05/10", "Pago 08/10 Sicoob", "PG dinheiro", "PG Pix/Sicoob 03/10/26".',
  'Ignore todo o texto impresso (o vencimento e o banco impressos no boleto NÃO são a anotação).',
  'Responda só um JSON, sem mais nada:',
  '{"anotacao": "o texto à mão como está escrito, ou null", "banco": "o banco ou a forma escrita (BB, Sicoob, Dinheiro...) ou null", "dia": "a data escrita (DD/MM ou DD/MM/AA) ou null"}',
].join('\n');

function ambienteLimpo() {
  const env = Object.assign({}, process.env);
  Object.keys(env).forEach(k => { if (/^CLAUDE_?CODE|^CLAUDECODE$|^ANTHROPIC_/.test(k)) delete env[k]; });
  return env;
}

function argumentos() {
  return ['-p', '--model', MODELO, '--system-prompt', INSTRUCOES, '--tools', '', '--strict-mcp-config',
    '--permission-mode', 'dontAsk', '--no-session-persistence', '--setting-sources', 'project', '--disable-slash-commands',
    '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose'];
}

/** A mensagem com a imagem, na entrada em stream-json. */
function mensagem(imagemBase64, tipo) {
  return JSON.stringify({ type: 'user', message: { role: 'user', content: [
    { type: 'image', source: { type: 'base64', media_type: tipo || 'image/jpeg', data: imagemBase64 } },
    { type: 'text', text: 'Leia a anotação à mão desta página.' },
  ] } }) + '\n';
}

/** O texto do resultado na saída em stream-json (a linha { type: 'result' }). */
function resultadoDaSaida(saida) {
  for (const l of String(saida).split('\n')) {
    try { const o = JSON.parse(l); if (o && o.type === 'result') return o.is_error ? null : String(o.result || ''); } catch (e) { /* outra linha */ }
  }
  return null;
}

/** Pergunta ao Claude deste PC; devolve o texto da resposta. `rodar` é trocado no teste. */
function perguntar(imagem, tipo, rodar) {
  if (rodar) return rodar(imagem, tipo);
  fs.mkdirSync(PASTA, { recursive: true });
  return new Promise((ok, falha) => {
    const filho = spawn(CLAUDE, argumentos(), { cwd: PASTA, env: ambienteLimpo(), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let saida = '';
    let erro = '';
    const relogio = setTimeout(() => { try { filho.kill(); } catch (e) { /* segue */ } falha(new Error('o Claude passou de ' + Math.round(LIMITE_MS / 1000) + ' s')); }, LIMITE_MS);
    filho.stdout.on('data', b => { saida += String(b); });
    filho.stderr.on('data', b => { erro += String(b); });
    filho.on('error', err => { clearTimeout(relogio); falha(err); });
    filho.on('close', code => {
      clearTimeout(relogio);
      const r = code === 0 ? resultadoDaSaida(saida) : null;
      if (r !== null) ok(r); else falha(new Error((erro || saida.slice(-200) || 'o Claude terminou com o código ' + code).slice(0, 200)));
    });
    filho.stdin.on('error', () => {});
    filho.stdin.end(mensagem(imagem, tipo));
  });
}

/** Atende um pedido: pega numa transação (dois PCs não fazem o mesmo), pergunta e grava a resposta (sem a imagem). */
async function atender(db, ref, { log, rodar } = {}) {
  const pegou = await db.runTransaction(async tx => {
    const s = await tx.get(ref);
    if (!s.exists || s.get('status') !== 'pendente') return null;
    tx.update(ref, { status: 'lendo', pcEm: new Date().toISOString() });
    return s.data();
  });
  if (!pegou) return null;
  try {
    const saida = await perguntar(String(pegou.imagem || ''), pegou.tipo, rodar);
    await ref.update({ status: 'feito', saida: String(saida || '').slice(0, 2000), imagem: FieldValue.delete(), feitoEm: new Date().toISOString() });
    if (log) log('lcdpr: a anotação de ' + (pegou.arquivo || '?') + ' pág. ' + (pegou.pagina || '?') + ':', String(saida || '').replace(/\s+/g, ' ').slice(0, 120));
    return saida;
  } catch (err) {
    await ref.update({ status: 'erro', erro: String(err.message || err).slice(0, 200), imagem: FieldValue.delete(), feitoEm: new Date().toISOString() }).catch(() => {});
    if (log) log('lcdpr: o Claude não leu a página:', err.message);
    return null;
  }
}

/** Liga no claude-do-pc.js: escuta os pedidos (poucos: a tela apaga cada um depois de ler) e atende 2 por vez. */
function iniciarAnotacoesClaude({ db, log }) {
  const fila = [];
  const naFila = new Set();
  let rodando = 0;
  const andar = () => {
    while (rodando < JUNTAS && fila.length) {
      const ref = fila.shift();
      rodando++;
      atender(db, ref, { log })
        .catch(err => log('lcdpr: falha no Claude:', err.message))
        .finally(() => { rodando--; naFila.delete(ref.path); andar(); });
    }
  };
  const velho = d => Date.parse(d.get('criadoEm') || '') < Date.now() - VELHO_MS
    || (['feito', 'erro'].includes(d.get('status')) && Date.parse(d.get('feitoEm') || d.get('pcEm') || '') < Date.now() - LIDO_MS);
  let ultimos = [];
  // sem filtro (o grupo de coleções com filtro pede índice): a tela apaga cada pedido, então são poucos
  const parar = db.collectionGroup(SUBCOLECAO).onSnapshot(snap => {
    ultimos = snap.docs;
    snap.docChanges().forEach(m => {
      if (m.type === 'removed') return;
      const d = m.doc;
      if (velho(d)) { d.ref.delete().catch(() => {}); return; }
      if (d.get('status') === 'pendente' && !naFila.has(d.ref.path)) { naFila.add(d.ref.path); fila.push(d.ref); }
    });
    andar();
  }, err => log('lcdpr: não escutei os pedidos de leitura à mão:', err.message));
  // o que já foi lido e o que ficou para trás (a tela fechou antes): a tela não apaga, então o robô apaga
  const faxina = setInterval(() => { ultimos.filter(velho).forEach(d => d.ref.delete().catch(() => {})); }, 2 * 60000);
  log('lcdpr: o Claude do escritório lê o banco e o dia escritos à mão nos papéis');
  return () => { parar(); clearInterval(faxina); };
}

module.exports = { iniciarAnotacoesClaude, atender, argumentos, mensagem, resultadoDaSaida, SUBCOLECAO, INSTRUCOES };

// Sozinho, fora do claude-do-pc.js (como o whatsapp-claude.js): num PC que tenha o Claude Code logado.
//   node robo/lcdpr-anotacoes-claude.js
if (require.main === module) {
  const log = (...m) => console.log(new Date().toLocaleString('pt-BR'), '[lcdpr-claude]', ...m);
  const db = require('./firestore-client').getDb('entregas-2e5e2');
  const parar = iniciarAnotacoesClaude({ db, log });
  const sair = () => { parar(); process.exit(0); };
  process.on('SIGINT', sair);
  process.on('SIGTERM', sair);
}
