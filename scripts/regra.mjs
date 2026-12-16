#!/usr/bin/env node
// A regra do Firestore só se publica pelo repositório (30/11/2026, a melhoria escolhida pelo dono). Antes, a regra só existia
// "no ar": cada sessão baixava, juntava e publicava, e quem publicou de cópia velha apagou o trabalho de outra (16/11: a
// conversa dos Feedbacks; 18/11: o nadsPresenca e a conversa; 19/11: o Arquivo físico e os insights).
//
//   npm run regra:entregas                    baixa a do ar, compara, recusa se falta juntar algo, testa (--dry-run)
//   npm run regra:entregas -- --publicar      o mesmo e, se passar, publica e grava o controle (só com o ok do dono)
//   npm run regra:entregas -- --trazer        traz a do ar para o repositório (junção em três vias com a sua mudança)
//   npm run regra:conferencia [-- …]          o mesmo para o conferencia-nilma
//
// Os arquivos ficam em firebase/<nome>/: firestore.rules (a regra), firebase.json (só "firestore.rules") e publicado.json
// (o controle: o ruleset no ar que o repositório contém). Veja firebase/LEIAME.md.
//
// A leitura da regra no ar é pela API firebaserules com o token do gcloud (a conta ativa; sem conta ativa e com uma só no
// gcloud, ela; ou a da variável REGRA_GCLOUD_CONTA). A publicação é pelo firebase CLI, como antes.
import { Buffer } from 'node:buffer';
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { acharBase, fraseDoTamanho, listarLinhas, motivoDaFalha, novoControle, separarDiferencas, sha256, situacao } from './regra/comparar.mjs';

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const PROJETOS = {
  entregas: { projeto: 'entregas-2e5e2', pasta: path.join('firebase', 'entregas') },
  conferencia: { projeto: 'conferencia-nilma', pasta: path.join('firebase', 'conferencia') },
};
// o único endereço que este script chama (a trava de conexões confere)
const API = 'https://firebaserules.googleapis.com/v1/';

const nome = process.argv[2];
const opcoes = new Set(process.argv.slice(3));
const alvo = PROJETOS[nome];
if (!alvo || [...opcoes].some(o => !['--publicar', '--trazer'].includes(o)) || (opcoes.has('--publicar') && opcoes.has('--trazer'))) {
  console.error('uso: node scripts/regra.mjs <' + Object.keys(PROJETOS).join('|') + '> [--publicar | --trazer]');
  process.exit(2);
}
const { projeto } = alvo;
const pasta = path.join(raiz, alvo.pasta);
const ARQUIVO = path.join(pasta, 'firestore.rules');
const CONTROLE = path.join(pasta, 'publicado.json');
const relArquivo = path.relative(raiz, ARQUIVO).split(path.sep).join('/');
const comando = `npm run regra:${nome}`;

const lerTexto = p => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null);
const lerControle = () => { const t = lerTexto(CONTROLE); return t ? JSON.parse(t) : null; };
const gravarControle = c => fs.writeFileSync(CONTROLE, JSON.stringify(c, null, 2) + '\n');
const sair = (msg, codigo = 1) => { console.error('\n' + msg); process.exit(codigo); };
const curto = r => r.split('/').pop().slice(0, 8);

// ── o token do gcloud ─────────────────────────────────────────────────────────────────────────────
let tokenGuardado = null;
function token() {
  if (tokenGuardado) return tokenGuardado;
  const rodar = cmd => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const comConta = conta => {
    if (!/^[\w.+-]+@[\w.-]+$/.test(conta)) throw new Error('conta do gcloud inválida');
    return rodar(`gcloud auth print-access-token --account "${conta}"`);
  };
  try {
    if (process.env.REGRA_GCLOUD_CONTA) tokenGuardado = comConta(process.env.REGRA_GCLOUD_CONTA);
    else {
      try { tokenGuardado = rodar('gcloud auth print-access-token'); } catch {
        // sem conta ativa: se o gcloud tem uma só conta, é ela
        const contas = rodar('gcloud auth list --format="value(account)"').split(/\r?\n/).filter(Boolean);
        if (contas.length !== 1) throw new Error('o gcloud tem ' + contas.length + ' contas e nenhuma ativa');
        tokenGuardado = comConta(contas[0]);
      }
    }
  } catch (e) {
    sair('regra: não consegui o token do gcloud (' + (e.message || e).toString().split('\n')[0] + ').\n' +
      'Entre no gcloud com a conta do escritório (gcloud auth login) ou ponha a conta em REGRA_GCLOUD_CONTA.');
  }
  return tokenGuardado;
}

/* global fetch -- o do Node 18+ */
/** `opcional`: se a API não responder, devolve null em vez de parar */
async function api(caminho, opcional = false) {
  const r = await fetch(API + caminho, { headers: { Authorization: 'Bearer ' + token(), 'x-goog-user-project': projeto } });
  const corpo = await r.text();
  if (!r.ok && opcional) return null;
  if (!r.ok) {
    let motivo = corpo.slice(0, 300);
    try { motivo = JSON.parse(corpo).error.message; } catch { /* não é JSON */ }
    sair(`regra: a API das regras recusou (${r.status}) em ${caminho}:\n  ${motivo}\n` +
      (r.status === 403 ? `A conta do gcloud precisa poder ler as regras do ${projeto} (papel "Firebase Rules Viewer" e "Service Usage Consumer").` : ''));
  }
  return JSON.parse(corpo);
}

/** (a) a regra no ar: o release cloud.firestore → o ruleset → o texto. */
async function baixarNoAr() {
  const release = await api(`projects/${projeto}/releases/cloud.firestore`);
  const rs = await api(release.rulesetName);
  const arquivos = rs.source?.files || [];
  if (arquivos.length !== 1) sair(`regra: o ruleset no ar (${release.rulesetName}) tem ${arquivos.length} arquivos; esperava 1.`);
  return { ruleset: release.rulesetName, conteudo: arquivos[0].content, criadoEm: rs.createTime };
}

/** o tamanho da regra compilada no ar; sem resposta, fica sem a frase (não impede nada) */
async function dizerTamanho() {
  const compilada = await api(`projects/${projeto}/releases/cloud.firestore:getExecutable`, true);
  if (compilada?.executable) console.log('regra: ' + fraseDoTamanho(Buffer.from(compilada.executable, 'base64').length));
}

// ── o git ─────────────────────────────────────────────────────────────────────────────────────────
const git = (args, opcoesGit = {}) => execFileSync('git', args, { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20, ...opcoesGit });

function guardarNoTemp(texto, rotulo) {
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'regra-')), `${nome}-${rotulo}.rules`);
  fs.writeFileSync(p, texto);
  return p;
}

/** (b) a diferença entre a do repositório (a) e a do ar (b), no formato do git. */
function diferenca(local, noAr) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'regra-'));
  for (const [sub, texto] of [['repositorio', local], ['no-ar', noAr]]) {
    fs.mkdirSync(path.join(dir, sub));
    fs.writeFileSync(path.join(dir, sub, 'firestore.rules'), texto);
  }
  const args = ['diff', '--no-index', '--no-color', '-U2', '--no-prefix', 'repositorio/firestore.rules', 'no-ar/firestore.rules'];
  try { return git(args, { cwd: dir }); }
  catch (e) { if (e.status === 1) return e.stdout; throw e; }
}

/** As versões do arquivo que o git conhece (a do índice e as dos commits), para achar a base da junção. */
function versoesNoGit() {
  const versoes = [];
  try { versoes.push(git(['show', ':' + relArquivo])); } catch { /* fora do índice */ }
  let commits = [];
  try { commits = git(['log', '--format=%H', '-n', '300', '--', relArquivo]).split('\n').filter(Boolean); } catch { /* sem histórico */ }
  for (const c of commits) { try { versoes.push(git(['show', `${c}:${relArquivo}`])); } catch { /* apagado nesse commit */ } }
  return versoes;
}

function mostrarDiferenca(diff) {
  const linhas = diff.split('\n');
  console.log(linhas.slice(0, 200).join('\n'));
  if (linhas.length > 200) console.log(`… (mais ${linhas.length - 200} linhas da diferença)`);
}

// (d) o teste: o firebase CLI compila a regra no servidor sem publicar
function firebaseDeploy(simulado) {
  const cmd = `firebase deploy --only firestore:rules --project ${projeto} --non-interactive` + (simulado ? ' --dry-run' : '');
  // o teste tenta de novo uma vez (a API às vezes responde 503 de passagem); a publicação, nunca sozinha
  for (let vez = 1; vez <= (simulado ? 2 : 1); vez++) {
    console.log('\n> ' + cmd);
    if (simulado) {
      try { execSync(cmd, { cwd: pasta, stdio: 'inherit' }); return true; } catch { continue; }
    }
    // a saída detalhada diz o motivo de verdade, mas pode ter token: não vai para a tela, e o registro que ela deixa é apagado
    try { execSync(cmd, { cwd: pasta, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20, env: { ...process.env, DEBUG: '1' } }); return true; }
    catch (e) { console.error('\nregra: o Firebase recusou: ' + (motivoDaFalha(String(e.stdout) + String(e.stderr)) || 'sem motivo na resposta')); }
    finally { fs.rmSync(path.join(pasta, 'firebase-debug.log'), { force: true }); }
  }
  return false;
}

// ── --trazer ──────────────────────────────────────────────────────────────────────────────────────
async function trazer() {
  const noAr = await baixarNoAr();
  const local = lerTexto(ARQUIVO);
  const controle = lerControle();
  const agora = new Date().toISOString();
  const registrar = () => {
    gravarControle(novoControle({ projeto, ruleset: noAr.ruleset, conteudo: noAr.conteudo, criadoEm: noAr.criadoEm, como: 'trazido do ar', agora }));
    console.log(`regra: o controle (${path.relative(raiz, CONTROLE)}) agora diz que o repositório contém o ruleset ${curto(noAr.ruleset)}.`);
  };
  console.log(`regra: no ar, ${noAr.ruleset} (criado em ${noAr.criadoEm}).`);
  if (local == null) {
    fs.mkdirSync(pasta, { recursive: true });
    fs.writeFileSync(ARQUIVO, noAr.conteudo);
    console.log(`regra: ${relArquivo} criado com a regra do ar.`);
    return registrar();
  }
  if (local === noAr.conteudo) { console.log('regra: a do repositório já é igual à do ar.'); return registrar(); }
  if (controle && controle.sha256 === sha256(noAr.conteudo)) {
    console.log(`regra: o repositório já contém a regra no ar (${curto(noAr.ruleset)}); a diferença é só a sua mudança. Nada a trazer.`);
    return;
  }
  if (/^(<{7}|>{7}|={7})( |$)/m.test(local)) sair(`regra: ${relArquivo} ainda tem marcas de conflito (<<<<<<<, =======, >>>>>>>). Resolva e rode de novo.`);

  const base = controle ? acharBase(versoesNoGit(), controle.sha256) : null;
  if (base != null) {
    // a junção em três vias: base = a regra no ar que o repositório conhecia; a sua = a do repositório; a outra = a do ar
    const pBase = guardarNoTemp(base, 'base');
    const pAr = guardarNoTemp(noAr.conteudo, 'no-ar');
    const pLocal = guardarNoTemp(local, 'repositorio');
    let juntada;
    let conflitos = 0;
    try { juntada = git(['merge-file', '-p', '-L', 'repositorio', '-L', 'base', '-L', 'no-ar', pLocal, pBase, pAr]); }
    catch (e) { if (e.status > 0 && e.status < 128) { juntada = e.stdout; conflitos = e.status; } else throw e; }
    fs.writeFileSync(ARQUIVO, juntada);
    if (conflitos) {
      sair(`regra: juntei a do ar (${curto(noAr.ruleset)}) com a sua em ${relArquivo}, mas há ${conflitos} conflito(s) ` +
        '(marcados com <<<<<<< repositorio / >>>>>>> no-ar). Resolva à mão e rode ' + comando + ' -- --trazer de novo.');
    }
    console.log(`regra: juntei a do ar (${curto(noAr.ruleset)}) com a sua em ${relArquivo}, sem conflito. Confira com git diff.`);
    return registrar();
  }

  // sem a base: só aceita se o repositório já tem tudo o que o ar tem (juntado à mão)
  const { soNoAr } = separarDiferencas(diferenca(local, noAr.conteudo));
  if (soNoAr.length === 0) {
    console.log('regra: o repositório já tem tudo o que está no ar (o resto é a sua mudança).');
    return registrar();
  }
  const copia = guardarNoTemp(noAr.conteudo, 'no-ar');
  sair(`regra: não achei no git a versão que o controle conhece${controle ? ` (sha ${controle.sha256.slice(0, 12)})` : ''}, então não dá para ` +
    `juntar sozinho. O ar tem ${soNoAr.length} linha(s) que o repositório não tem:\n` + listarLinhas(soNoAr).join('\n') +
    `\nA regra do ar inteira está em ${copia}. Junte essas linhas em ${relArquivo} e rode ${comando} -- --trazer de novo.`);
}

// ── conferir e publicar ───────────────────────────────────────────────────────────────────────────
async function conferirEPublicar(publicar) {
  // (a)
  const noAr = await baixarNoAr();
  console.log(`regra (${projeto}): no ar, ${noAr.ruleset} (criado em ${noAr.criadoEm}).`);
  await dizerTamanho();
  const local = lerTexto(ARQUIVO);
  const controle = lerControle();
  const s = situacao({ noAr, local, controle });
  if (s.tipo === 'sem-local' || s.tipo === 'sem-controle') {
    sair(`regra: o repositório ainda não ${s.tipo === 'sem-local' ? 'tem a regra' : 'sabe qual regra no ar contém'}. Rode ${comando} -- --trazer.`);
  }
  if (s.tipo === 'igual') {
    if (s.controleDesatualizado) console.log(`regra: a do repositório é igual à do ar, mas o controle está velho. Rode ${comando} -- --trazer para atualizar o controle.`);
    console.log('regra: a do repositório é igual à do ar. Nada a publicar.');
    return;
  }
  // (b)
  const diff = diferenca(local, noAr.conteudo);
  const { soNoAr, soNoRepositorio } = separarDiferencas(diff);
  console.log(`\nregra: diferença entre a do repositório (-) e a do ar (+): ${soNoRepositorio.length} linha(s) só no repositório, ${soNoAr.length} só no ar.\n`);
  mostrarDiferenca(diff);
  // (c)
  if (s.tipo === 'ar-desconhecido') {
    sair(`regra: RECUSADO. A regra no ar (${curto(noAr.ruleset)}, criada em ${noAr.criadoEm}) não é a que este repositório conhece ` +
      `(${curto(controle.ruleset)}). Alguém publicou depois, sem passar por esta cópia; publicar agora apagaria isso.\n` +
      (soNoAr.length ? `O que o ar tem e o repositório não (${soNoAr.length} linha(s), no arquivo do ar):\n${listarLinhas(soNoAr).join('\n')}\n` :
        'O ar não tem linha que falte aqui, mas tirou linhas que a base tinha (as "-" acima que não são suas).\n') +
      'Para juntar:\n' +
      '  1. git fetch origin && git merge origin/desenvolvimento   (se a outra sessão publicou pelo script e enviou, a regra e o controle já estão lá)\n' +
      `  2. se ainda recusar: ${comando} -- --trazer   (junta a do ar com a sua, em três vias, e atualiza o controle)\n` +
      `  3. confira com git diff e rode ${comando} de novo.`);
  }
  if (/^(<{7}|>{7}|={7})( |$)/m.test(local)) sair(`regra: ${relArquivo} tem marcas de conflito. Resolva antes de publicar.`);
  // (d)
  if (!firebaseDeploy(true)) sair('regra: o teste (--dry-run) falhou. Nada foi publicado.');
  if (!publicar) {
    console.log(`\nregra: conferida e testada. Nada foi publicado. Para publicar (só com o ok do dono): ${comando} -- --publicar`);
    return;
  }
  // (e) logo antes, de novo: se alguém publicou enquanto o teste rodava, parar
  const deNovo = await api(`projects/${projeto}/releases/cloud.firestore`);
  if (deNovo.rulesetName !== noAr.ruleset) sair(`regra: RECUSADO. Enquanto testava, publicaram ${deNovo.rulesetName}. Rode ${comando} de novo.`);
  if (!firebaseDeploy(false)) sair('regra: a publicação falhou. Confira no console qual regra ficou no ar e rode ' + comando + ' de novo.');
  // (f) o controle: o que ficou no ar tem de ser exatamente a do repositório
  const publicada = await baixarNoAr();
  if (publicada.conteudo !== local) {
    sair(`regra: publiquei, mas a regra no ar (${publicada.ruleset}) não é igual à do repositório. Alguém publicou junto? ` +
      'O controle NÃO foi atualizado. Rode ' + comando + ' para ver a diferença.');
  }
  gravarControle(novoControle({ projeto, ruleset: publicada.ruleset, conteudo: publicada.conteudo, criadoEm: publicada.criadoEm, como: 'publicado pelo script', agora: new Date().toISOString() }));
  console.log(`\nregra: publicada (${publicada.ruleset}). O controle (${path.relative(raiz, CONTROLE)}) foi atualizado.\n` +
    `Agora grave e envie ${alvo.pasta.split(path.sep).join('/')}/ (firestore.rules e publicado.json) para a desenvolvimento, ` +
    'senão as outras sessões vão ter de trazer a regra do ar antes de publicar.');
  await dizerTamanho();
}

if (opcoes.has('--trazer')) await trazer();
else await conferirEPublicar(opcoes.has('--publicar'));
