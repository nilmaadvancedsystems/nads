#!/usr/bin/env node
// Trava das conexões do nads. Decisão do usuário (2026-09-28): o nads usa o MESMO banco da
// conferencia-nilma.web.app, e mais nada. Exceção liberada pelo Vitor (2026-09-29): o Creditor lê o
// Drive do escritório pelo Entregas (app Pendências), SÓ em tarefas/dados/driveDasFerramentas.firestore.ts: o mapa
// das pastas, o pedido ao robô e o download da cópia temporária (o único fetch permitido).
// Mais uma, liberada pelo Vitor (2026-09-30, "Pedir extratos"), no mesmo arquivo: ler o cadastro de clientes
// do Entregas (e-mails e telefone) e pôr o pedido de e-mail na fila do robô (solicitacoesEmail).
// Exceção liberada pelo escritório (2026-09-30): o nads inteiro passa a gravar no banco do Entregas, com as
// contas de lá. Feito: a Tarefas (login pelo Firebase Auth do entregas-2e5e2, usuarios/{uid} só leitura,
// e as tarefas na coleção `rotinas`), só em aplicativos/tarefas/dados/*.firestore.ts, sem fetch.
// Também (2026-09-30): o Cadastro da empresa, coleção `cadastro` (e cadastro/{id}/plano) do Entregas: a Tarefas
// lê e grava (tarefas/dados/cadastro.firestore.ts, que também lê balancetes/{código}); o Extratudo lê e grava
// com o login do Drive (tarefas/dados/cadastroDasFerramentas.firestore.ts). Sem fetch. A Tarefas também lê (só leitura) os
// clientes do Entregas: os bancos e as contas (bancos, contasBancarias) que o robô aprende pelo Drive e pelos extratos.
// E o Drive e o Gmail do escritório pelo robô, como nas Pendências (2026-09-30), só em
// aplicativos/tarefas/dados/{drive,gmail}.firestore.ts: driveIndice e robo/estado (só leitura), os pedidos em
// aberturasDrive, solicitacoesEmail e leiturasGmail, clientes.email/emails (ligar remetente) e config/roboIgnorados.
// O arquivo abre e baixa pelo link temporário que o robô devolve (navegação, não fetch).
// E a proteção do login e a equipe (2026-09-30), em aplicativos/tarefas/dados/acesso.firestore.ts: config/nads,
// nadsPedidos (+codigo), nadsSessoes e usuarios (cargo, papéis, ativo; só o admin grava).
// E a Minha página (2026-10-02, pedido do Vitor): a própria foto (usuarios/{uid}.fotoPerfil, em acesso.firestore.ts) e,
// em aplicativos/tarefas/dados/pessoal.firestore.ts, os pedidos de e-mail da pessoa (solicitacoesEmail, só leitura), as
// Anotações dela (usuarios/{uid}/notas, as mesmas do Entregas) e os arquivados da caixa (usuarios/{uid}.nadsArquivados).
// O SIEG no Fiscal (2026-10-06, pedido do Vitor), em dados/sieg.firestore.ts: só o banco do Entregas (siegContagens,
// siegSaidas e robo/sieg para ler; pedidosSieg para pedir). Quem fala com a API do SIEG é o robô do PC (scripts/sieg.js).
// Drive › Arquivar agora (2026-10-05, pedido do Vitor), em dados/arquivador.firestore.ts: o pedido em solicitacoesArquivo
// (o mesmo das Pendências do Entregas; o arquivador do PC atende) e robo/arquivador (só leitura, o ponto do PC).
// Cadastro › Novo usuário (2026-10-05, pedido do Vitor): o admin cria o login no Firebase Auth do Entregas (numa
// instância à parte, entregas.firestore.ts criarLoginNoEntregas) e grava usuarios/{uid} (acesso.firestore.ts).
// E o chat com a IA (2026-10-02, pedido do Vitor), em aplicativos/tarefas/dados/ia.firestore.ts: o mesmo do Entregas,
// conversasIA (+mensagens; a pessoa grava a pergunta, o robô responde) e robo/estado (só leitura, se a IA está de pé).
// O FGTS Digital no DP (2026-10-07, pedido do Vitor), em dados/fgts.firestore.ts: só o banco do Entregas (robo/fgts para
// ler; pedidosFgts para pedir e acompanhar, com o PDF e as telas que o robô da nuvem grava). Quem fala com o portal do
// FGTS é o robô (robo/fgts-digital.js), nunca o app.
// Os extratos que chegam por e-mail (2026-10-08, liberado pelo Vitor: "ele já jogue o extrato para o nads"), em
// tarefas/dados/driveDasFerramentas.firestore.ts: extratosRecebidos (o robô do Gmail grava; o app lê a lista, os pedaços do arquivo
// e marca importado/ignorado). Sem fetch.
// A consulta do CNPJ no cadastro (2026-10-13, liberada pelo Vitor: "Pode liberar"), só em
// aplicativos/tarefas/dados/receita.ts: a BrasilAPI e a minhareceita.org (públicas, sem chave; as mesmas do Entregas).
// Só o CNPJ sai. O arquivo não pode citar nenhum outro endereço.
// O painel dos agentes do Claude Code (2026-10-13, liberado pelo Vitor: "Pode criar e publicar"), em
// aplicativos/tarefas/dados/agentes.firestore.ts. Por computador desde 14/10/2026 (decisão do Vitor: só admin; o texto do
// pedido vai junto; só computadores cadastrados): painelMaquinas (o admin cadastra, renomeia e desativa; o id é a chave do
// computador) e painelMaquinas/{chave}/sessoes (só leitura; quem grava é o gancho registro.js de cada computador). Sem fetch.
// O balancete gerado no Alterdata (2026-10-14, pedido do Vitor), em aplicativos/concilia-ai/dados/alterdata.firestore.ts: só o
// banco do Entregas (robo/alterdata para ler; pedidosAlterdata para pedir, acompanhar e cancelar, com o .xlsx que o robô do
// PC grava em pedidosAlterdata/{id}/arquivo/xlsx). Quem fala com o Alterdata é o robô (robo/alterdata.js), nunca o app. Sem fetch.
// O IP público de cada login do cofre e a cidade dele (2026-10-26, liberado pelo usuário: "Os dois", o IP e o navegador;
// e "Trocar o ipify pelo ipwho.is", para a cidade), só em aplicativos/tarefas/dados/rede.ts: o ipwho.is (público, sem
// chave). Nada do nads vai junto; voltam o IP e a cidade.
// O WhatsApp do robô (2026-11-12, escolha do usuário: "quero o gratuito do qr code", num chip novo), só pelo banco do
// Entregas: robo/estado.whatsapp (só leitura, a situação e o QR) e os pedidos em solicitacoesEmail (tipos 'whatsapp',
// 'whatsapp-conectar', 'whatsapp-desconectar'), em robos/dados/whatsapp.firestore.ts e tarefas/dados/
// driveDasFerramentas.firestore.ts. Quem fala com o WhatsApp é o robô da nuvem (robo/whatsapp.js), nunca o app. Sem fetch.
// As guias do SCI Report 24h na Área do Cliente (2026-11-24, liberado pelo usuário: "Libera a exceção"; ele escolheu a
// busca na hora "por ser mantido frequentemente"): uma função do Firebase no projeto do Entregas, SÓ na pasta funcoes/
// (o único package.json com firebase-admin, o único firebase.json com "functions", e o funcoes/index.js com o Admin SDK e
// o fetch só para api-auth.sci.com.br e api-relatorio.sci.com.br). Os tokens da SCI ficam no Secret Manager. O site do
// cliente fala só com essa função, só em aplicativos/cliente/dados/sciReport.ts (ENDERECO_DA_FUNCAO).
// A regra do Firestore no repositório (2026-11-30, a melhoria escolhida pelo dono: trazer a regra do banco para o repositório;
// publicar de cópia velha apagou o trabalho de outra sessão em 16/11 e 18/11): SÓ em firebase/<nome>/firestore.rules, com um
// firebase.json ao lado que só tem "firestore": { "rules" }. Publica-se só pelo scripts/regra.mjs (npm run regra:<nome>), que
// lê a regra no ar com fetch só para a API das regras (firebaserules.googleapis.com) e publica pelo firebase CLI.
// Esta checagem falha se:
//  1. aparecer dependência de rede fora do permitido (só "firebase", e só no apps/web);
//  2. código fora de apps/web/src/aplicativos/<app>/dados/*.firestore.ts importar/usar Firebase;
//  3. qualquer código fizer fetch/XHR/WebSocket para fora;
//  4. o firebase.json (só em apps/web) tiver algo além de "hosting", ou houver arquivo de regras do banco fora de
//     firebase/<nome>/firestore.rules (e o firebase.json de lá com algo além de "firestore.rules").
// Não edite a lista pra passar: se precisar de outra conexão, pergunte ao usuário.
import fs from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const PACOTES_PROIBIDOS = /^(firebase-admin|@firebase\/.*|googleapis|@google\/.*|@google-cloud\/.*|openai|@anthropic-ai\/.*|axios)$/;
const ONDE_PODE_FIREBASE = /[\\/]apps[\\/]web[\\/]src[\\/]aplicativos[\\/][^\\/]+[\\/]dados[\\/][^\\/]+\.firestore\.ts$/;
const TEXTOS_FIREBASE = [/from\s+['"]firebase(\/[a-z-]+)?['"]/, /\b(getFirestore|initializeFirestore|firebase\.firestore)\b/, /\binitializeApp\s*\(/, /firebaseio\.com/];
const TEXTOS_REDE = [/\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bnew\s+WebSocket\b/, /\bsendBeacon\b/, /\bEventSource\b/];
// o download da cópia que o robô do Entregas publica (e só dela: o arquivo confere o endereço antes)
const ONDE_PODE_FETCH = /[\\/]apps[\\/]web[\\/]src[\\/]aplicativos[\\/]tarefas[\\/]dados[\\/]driveDasFerramentas\.firestore\.ts$/;
// a consulta do CNPJ (só para os dois endereços públicos da Receita: conferido no fim)
const ONDE_PODE_FETCH_RECEITA = /[\\/]apps[\\/]web[\\/]src[\\/]aplicativos[\\/]tarefas[\\/]dados[\\/]receita\.ts$/;
const ENDERECOS_DA_RECEITA = ['https://brasilapi.com.br/api/cnpj/v1/', 'https://minhareceita.org/'];
// o IP público do login do cofre e a cidade (só o ipwho.is: conferido no fim)
const ONDE_PODE_FETCH_IP = /[\\/]apps[\\/]web[\\/]src[\\/]aplicativos[\\/]tarefas[\\/]dados[\\/]rede\.ts$/;
const ENDERECO_DO_IP = 'https://ipwho.is/?fields=ip,success,city,region_code,country_code';
// e o aviso de versão nova, que lê o /versao.json do próprio site
const ONDE_PODE_FETCH_VERSAO = /[\\/]packages[\\/]ui[\\/]src[\\/]versaoNova\.tsx$/;
// o link de nova senha (2026-10-15, liberado pelo usuário: "Liberar"): a página do convite chama o serviço de contas do
// Entregas (Apps Script em script.google.com/macros/s/…), o mesmo que o Entregas usa para trocar a senha; só nesse
// arquivo, só nessa linha, e o arquivo confere o endereço (SERVICO_DE_CONTAS) antes de chamar
const ONDE_PODE_FETCH_CONTAS = /[\\/]tarefas[\\/]dados[\\/]convite\.firestore\.ts$/;
// o publicar (scripts/sites.mjs, no PC de quem publica; não vai para o app) lê as peças do PRÓPRIO site que está publicando,
// para elas não sumirem da hospedagem (28/10/2026, ao corrigir o "Esta tela não abriu" a pedido do Vitor): só nesse
// arquivo, só "fetch(site + '/'", e o arquivo confere que é um endereço https://<site>.web.app antes de chamar
const ONDE_PODE_FETCH_SITES = /[\\/]scripts[\\/]sites\.mjs$/;
// a função do SCI Report (2026-11-24): o Admin SDK e o fetch só no funcoes/index.js, e só para estes endereços
const PACOTE_DA_FUNCAO = path.join('funcoes', 'package.json');
const FIREBASE_JSON_DA_FUNCAO = path.join('funcoes', 'firebase.json');
const ONDE_PODE_FUNCAO = /[\\/]funcoes[\\/]index\.js$/;
const ENDERECOS_DA_FUNCAO = ['https://api-auth.sci.com.br/', 'https://api-relatorio.sci.com.br/', 'https://cliente.nilmacontabilidade.com', 'https://nilma-cliente.web.app', 'https://nilmacontabilidade.com'];
const ONDE_PODE_FETCH_SCI = /[\\/]apps[\\/]web[\\/]src[\\/]aplicativos[\\/]cliente[\\/]dados[\\/]sciReport\.ts$/;
const ENDERECO_DA_FUNCAO_SCI = 'https://southamerica-east1-entregas-2e5e2.cloudfunctions.net/guiasDoSciReport';
// a regra do Firestore no repositório (2026-11-30): o arquivo e o firebase.json só em firebase/<nome>/; o script que confere e
// publica fala só com a API das regras
const ONDE_PODE_REGRA = /^firebase[\\/][a-z-]+[\\/]firestore\.rules$/;
const ONDE_PODE_FIREBASE_JSON_DA_REGRA = /^firebase[\\/][a-z-]+[\\/]firebase\.json$/;
const ONDE_PODE_FETCH_REGRA = /[\\/]scripts[\\/]regra\.mjs$/;
const ENDERECO_DA_API_DAS_REGRAS = 'https://firebaserules.googleapis.com/v1/';

const achados = [];
// robo/: o robô do escritório (Gmail, Drive, avisos, arquivador, SIEG, FGTS), movido do Entregas para cá a pedido do
// usuário (07/10/2026: "quero que o robô entre no nads completamente… movido pro repositório do nads"). Ele é um serviço
// (na máquina do Google e no PC), não o app: fala com a rede e com o Admin SDK por natureza, e não vai para o navegador.
// Esta trava continua valendo para o app (apps/ e packages/).
// O app do Entregas para Android (apps/app-entregas, 01/12/2026): www/ é a cópia gerada do site do app (o mesmo código de
// apps/web, já conferido aqui), saida/ o APK e android/ o projeto nativo do Capacitor (Java e Gradle, não vai para o navegador).
const ignorar = new Set(['node_modules', '.git', 'dist', 'dist-sites', 'dist-tipos', '.claude', 'docs', '.firebase', 'robo', 'www', 'saida', 'android']);

function varrer(dir, fn) {
  for (const nome of fs.readdirSync(dir)) {
    if (ignorar.has(nome)) continue;
    const p = path.join(dir, nome);
    if (fs.statSync(p).isDirectory()) varrer(p, fn);
    else fn(p);
  }
}

// 1) dependências
varrer(raiz, p => {
  if (path.basename(p) !== 'package.json') return;
  const rel = path.relative(raiz, p);
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  for (const campo of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const dep of Object.keys(j[campo] || {})) {
      if (PACOTES_PROIBIDOS.test(dep) && !(rel === PACOTE_DA_FUNCAO && dep === 'firebase-admin')) achados.push(rel + ': dependência proibida "' + dep + '"');
      if (dep === 'firebase' && rel !== path.join('apps', 'web', 'package.json')) achados.push(rel + ': "firebase" só pode estar no apps/web');
    }
  }
});

// 2) e 3) código-fonte (comentários podem citar o Firestore; código não)
function semComentarios(txt) {
  return txt.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`])\/\/.*$/gm, (m, a) => a + ' '.repeat(m.length - a.length));
}
varrer(raiz, p => {
  if (!/\.(ts|tsx|js|mjs|cjs)$/.test(p) || /\.test\.tsx?$/.test(p) || /[\\/]__legado__[\\/]/.test(p) || /[\\/]scripts[\\/]conexoes\.mjs$/.test(p)) return;
  const rel = path.relative(raiz, p);
  const linhas = semComentarios(fs.readFileSync(p, 'utf8')).split('\n');
  const podeFirebase = ONDE_PODE_FIREBASE.test(p);
  linhas.forEach((l, i) => {
    if (!podeFirebase && !ONDE_PODE_FUNCAO.test(p)) for (const re of TEXTOS_FIREBASE) if (re.test(l)) achados.push(rel + ':' + (i + 1) + ': Firebase fora de dados/*.firestore.ts ("' + re.source + '")');
    for (const re of TEXTOS_REDE) {
      if (!re.test(l)) continue;
      if (re === TEXTOS_REDE[0] && ONDE_PODE_FETCH.test(p)) continue;
      if (re === TEXTOS_REDE[0] && ONDE_PODE_FETCH_RECEITA.test(p)) continue;
      if (re === TEXTOS_REDE[0] && ONDE_PODE_FETCH_IP.test(p) && l.includes('fetch(ENDERECO,')) continue;
      // o aviso de versão nova lê só o /versao.json do próprio site (mesmo endereço; liberado pelo usuário em 01/10/2026)
      if (re === TEXTOS_REDE[0] && ONDE_PODE_FETCH_VERSAO.test(p) && l.includes("fetch('/versao.json?t=' + Date.now()")) continue;
      if (re === TEXTOS_REDE[0] && ONDE_PODE_FETCH_CONTAS.test(p) && l.includes('fetch(c.contasUrl,') && fs.readFileSync(p, 'utf8').includes('c.contasUrl.startsWith(SERVICO_DE_CONTAS)')) continue;
      if (re === TEXTOS_REDE[0] && ONDE_PODE_FETCH_SITES.test(p) && l.includes("fetch(site + '/'") && fs.readFileSync(p, 'utf8').includes('SITE_DO_NADS.test(site)')) continue;
      // a função do SCI Report: o fetch só depois de conferir que o endereço é da SCI
      if (re === TEXTOS_REDE[0] && ONDE_PODE_FUNCAO.test(p) && l.includes('fetch(url, init)') && fs.readFileSync(p, 'utf8').includes('ENDERECOS_DA_SCI.some(e => url.startsWith(e))')) continue;
      // o site do cliente: só a função do SCI Report
      if (re === TEXTOS_REDE[0] && ONDE_PODE_FETCH_SCI.test(p) && l.includes('fetch(ENDERECO_DA_FUNCAO,')) continue;
      // o script da regra do banco: só a API das regras (conferido no fim)
      if (re === TEXTOS_REDE[0] && ONDE_PODE_FETCH_REGRA.test(p) && l.includes('fetch(API + caminho,')) continue;
      achados.push(rel + ':' + (i + 1) + ': chamada de rede ("' + re.source + '")');
    }
  });
});

// 4) firebase.json: um só, em apps/web, e só com hospedagem (regras e funções do banco nunca se
//    publicam daqui). Também não pode haver arquivo de regras do banco no repositório.
const ONDE_PODE_FIREBASE_JSON = path.join('apps', 'web', 'firebase.json');
varrer(raiz, p => {
  const nome = path.basename(p);
  const rel = path.relative(raiz, p);
  if (/\.rules$/.test(nome) && !ONDE_PODE_REGRA.test(rel)) achados.push(rel + ': arquivo de regras do banco só em firebase/<nome>/firestore.rules');
  if (nome !== 'firebase.json') return;
  if (ONDE_PODE_FIREBASE_JSON_DA_REGRA.test(rel)) {
    const j = JSON.parse(fs.readFileSync(p, 'utf8'));
    const ok = Object.keys(j).join() === 'firestore' && Object.keys(j.firestore || {}).join() === 'rules' && j.firestore.rules === 'firestore.rules';
    if (!ok) achados.push(rel + ': aqui só { "firestore": { "rules": "firestore.rules" } }');
    return;
  }
  if (rel === FIREBASE_JSON_DA_FUNCAO) {
    const chaves = Object.keys(JSON.parse(fs.readFileSync(p, 'utf8')));
    if (chaves.some(k => k !== 'functions')) achados.push(rel + ': só "functions" é permitido aqui (achei: ' + chaves.join(', ') + ')');
    return;
  }
  if (rel !== ONDE_PODE_FIREBASE_JSON) { achados.push(rel + ': o firebase.json só pode ficar em ' + ONDE_PODE_FIREBASE_JSON); return; }
  const extras = Object.keys(JSON.parse(fs.readFileSync(p, 'utf8'))).filter(k => k !== 'hosting');
  if (extras.length) achados.push(rel + ': só "hosting" é permitido (achei: ' + extras.join(', ') + ') — regras e funções do banco não se publicam daqui');
});

if (achados.length) {
  console.error('conexoes: ' + achados.length + ' achado(s):');
  for (const a of achados) console.error('  ' + a);
  process.exit(1);
}
// a consulta do CNPJ só fala com os endereços da Receita
const receita = path.join(raiz, 'apps', 'web', 'src', 'aplicativos', 'tarefas', 'dados', 'receita.ts');
if (fs.existsSync(receita)) {
  const outros = (fs.readFileSync(receita, 'utf8').match(/https?:\/\/[^'"`\s]+/g) || []).filter(u => !ENDERECOS_DA_RECEITA.includes(u));
  if (outros.length) { console.error('conexoes: receita.ts só pode consultar ' + ENDERECOS_DA_RECEITA.join(' e ') + ' (achei: ' + outros.join(', ') + ')'); process.exit(1); }
}
// o IP do login só pergunta ao ipwho.is
const rede = path.join(raiz, 'apps', 'web', 'src', 'aplicativos', 'tarefas', 'dados', 'rede.ts');
if (fs.existsSync(rede)) {
  const outros = (fs.readFileSync(rede, 'utf8').match(/https?:\/\/[^'"`\s]+/g) || []).filter(u => u !== ENDERECO_DO_IP);
  if (outros.length) { console.error('conexoes: rede.ts só pode consultar ' + ENDERECO_DO_IP + ' (achei: ' + outros.join(', ') + ')'); process.exit(1); }
}
// o download do Drive só pode ir para a cópia do robô do Entregas
// a função do SCI Report e o site do cliente que fala com ela: nenhum outro endereço nos dois arquivos
const funcao = path.join(raiz, 'funcoes', 'index.js');
if (fs.existsSync(funcao)) {
  const outros = (semComentarios(fs.readFileSync(funcao, 'utf8')).match(/https?:\/\/[^'"`\s]+/g) || []).filter(u => !ENDERECOS_DA_FUNCAO.includes(u));
  if (outros.length) { console.error('conexoes: funcoes/index.js só pode citar ' + ENDERECOS_DA_FUNCAO.join(', ') + ' (achei: ' + outros.join(', ') + ')'); process.exit(1); }
}
const scriptDaRegra = path.join(raiz, 'scripts', 'regra.mjs');
if (fs.existsSync(scriptDaRegra)) {
  const outros = (semComentarios(fs.readFileSync(scriptDaRegra, 'utf8')).match(/https?:\/\/[^'"`\s]+/g) || []).filter(u => u !== ENDERECO_DA_API_DAS_REGRAS);
  if (outros.length) { console.error('conexoes: scripts/regra.mjs só pode chamar ' + ENDERECO_DA_API_DAS_REGRAS + ' (achei: ' + outros.join(', ') + ')'); process.exit(1); }
}
const sciDoCliente = path.join(raiz, 'apps', 'web', 'src', 'aplicativos', 'cliente', 'dados', 'sciReport.ts');
if (fs.existsSync(sciDoCliente)) {
  const outros = (semComentarios(fs.readFileSync(sciDoCliente, 'utf8')).match(/https?:\/\/[^'"`\s]+/g) || []).filter(u => u !== ENDERECO_DA_FUNCAO_SCI);
  if (outros.length) { console.error('conexoes: cliente/dados/sciReport.ts só pode chamar ' + ENDERECO_DA_FUNCAO_SCI + ' (achei: ' + outros.join(', ') + ')'); process.exit(1); }
}
const drive = path.join(raiz, 'apps', 'web', 'src', 'aplicativos', 'tarefas', 'dados', 'driveDasFerramentas.firestore.ts');
if (fs.existsSync(drive) && !/url\.startsWith\(LINK_DO_ROBO\)/.test(fs.readFileSync(drive, 'utf8'))) {
  console.error('conexoes: drive.firestore.ts precisa conferir o endereço (url.startsWith(LINK_DO_ROBO)) antes do fetch');
  process.exit(1);
}
console.log('conexoes: ok — o Firestore da Conferência e (só no drive.firestore.ts) o Drive pelo Entregas, só em dados/*.firestore.ts; firebase.json só com hospedagem.');
