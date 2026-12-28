#!/usr/bin/env node
// Um site (link) por aplicativo, no projeto conferencia-nilma (e, a pedido do Vitor em 2026-09-29, o
// Extratudo também num site do projeto do Entregas, entregas-2e5e2). Cada site é gerado só com o seu
// aplicativo (VITE_APLICATIVO). O banco não muda com o projeto do site: o Extratudo do Entregas grava no
// mesmo Firestore da Conferência. Por padrão com dados de exemplo (--mode exemplos: nada vai para o
// banco); quem já foi ligado ao banco a pedido do Vitor usa --mode banco (hoje: o Extratudo e a Tarefas).
// Quem ainda não existe no nads ganha a página "Em construção"; os links antigos (que viraram parte
// de outro aplicativo) levam para o novo.
//
//   npm run sites -- tarefas conversor              publica só esses
//   npm run sites -- todos                          publica todos
//   npm run sites -- tarefas --canal=exemplos --exemplos
//                                                   prévia com dados de exemplo (link próprio, expira em 7 dias;
//                                                   não mexe no site no ar nem no banco)
//
// Publica SÓ a hospedagem desses sites (--only hosting:<site>); o nads-nilma não é tocado, e no projeto do
// Entregas só o site do Extratudo (o site das Pendências, entregas-2e5e2, nunca entra aqui).
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { Buffer } from 'node:buffer';
import path from 'node:path';
import { pegarAVez } from './publicacao.mjs';
import { juntarComAArea } from './site-contabilidade.mjs';

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const web = path.join(raiz, 'apps', 'web');
const url = site => 'https://' + site + '.web.app';
const SITE_DO_NADS = /^https:\/\/[a-z0-9-]+\.web\.app$/;

// a pasta principal do nads (a cópia limpa de publicar é um worktree: as peças guardadas ficam na principal, a mesma para
// todas; Vitor, 28/10/2026: "corrige isso pra não ficar acontecendo" — publicado de uma cópia, o site perdia as peças antigas)
const principal = (() => {
  try {
    const comum = execSync('git rev-parse --path-format=absolute --git-common-dir', { cwd: raiz, encoding: 'utf8' }).trim();
    return path.basename(comum) === '.git' ? path.dirname(comum) : raiz;
  } catch { return raiz; }
})();

/**
 * id → site do Firebase e o que vai nele:
 *   app       — o aplicativo do nads (VITE_APLICATIVO=id); banco: true = ligado ao banco
 *   construcao — a página "Em construção"
 *   mudou     — leva para outro aplicativo (o id dele)
 * projeto: o projeto do Firebase do site (padrão: conferencia-nilma); aplicativo: qual aplicativo do nads
 * vai nele, quando não é o próprio id
 */
const PROJETO_PADRAO = 'conferencia-nilma';
/** Por quanto tempo as peças das versões anteriores continuam no site (para as abas abertas antes da publicação). */
const PECAS_ANTIGAS_HORAS = 24;
const SITES = {
  // o catálogo de componentes de todo o nads (Vitor, 02/10/2026): as mesmas peças do sistema, com dados de exemplo
  componentes: { site: 'componentes-nilma', nome: 'Componentes', tipo: 'app' },
  // a Área do Cliente (Vitor, 16/10/2026): enquanto não tem o site próprio (cliente.nilmacontabilidade.com), só como prévia
  // com dados de exemplo, no site do catálogo (link à parte, expira sozinho)
  'cliente-previa': { site: 'componentes-nilma', nome: 'Área do Cliente (prévia)', tipo: 'app', aplicativo: 'cliente', soCanal: true, pasta: 'componentes' },
  // o site próprio da Área do Cliente (cliente.nilmacontabilidade.com), ligado ao banco do Entregas (17/10/2026): lê só o
  // espelho do link (areasCliente/{token}) e o pacote leva só a Área do Cliente (vite.config.ts, nads-rotas-proprias)
  // (19/11/2026) no projeto pago do Entregas (o dono: "Muda os dois"): o espaço de hospedagem do conferencia-nilma, no plano
  // gratuito, encheu e travou as publicações. O endereço cliente.nilmacontabilidade.com passa para este site; o antigo
  // (cliente-nilma) leva para lá com o mesmo caminho (firebase.json, redirects)
  cliente: { site: 'nilma-cliente', nome: 'Área do Cliente', tipo: 'app', aplicativo: 'cliente', banco: true, projeto: 'entregas-2e5e2' },
  // (24/12/2026) o site da contabilidade com a Área do Cliente no MESMO endereço (o dono: "a area do cliente podia ficar no
  // mesmo site tipo nilmacontabilidade.com/cliente [...] pra n ficar sambando de um site pro outro"): um site à parte do
  // Firebase, para onde o domínio nilmacontabilidade.com aponta. comOSite põe o site na raiz e a página da Área em area.html
  // (scripts/site-contabilidade.mjs), e o firebase.json manda /cliente, /mandei e /simulador-jornada para ela; por isso as
  // peças do que está no ar são lidas a partir de /cliente (entrada), não da raiz. O endereço só da Área (o alvo "cliente",
  // cliente.nilmacontabilidade.com) fica como sempre foi: é dele todo link já mandado a cliente, e nele a raiz e qualquer
  // caminho continuam abrindo a Área. Os dois alvos saem SEMPRE juntos (JUNTOS, mais abaixo)
  site: { site: 'nilma-contabilidade', nome: 'Site da contabilidade (com a Área do Cliente)', tipo: 'app', aplicativo: 'cliente', banco: true, projeto: 'entregas-2e5e2', comOSite: true, entrada: 'cliente' },
  'cliente-antigo': { site: 'cliente-nilma', nome: 'Área do Cliente (endereço antigo)', tipo: 'mudou', para: 'cliente' },
  // o site só para admin (Vitor, 21/10/2026; admin.nilmacontabilidade.com): o robô, o uso do sistema, a saúde do banco, a
  // cota, os feedbacks e o sistema e agentes. O pacote leva só o site do admin (vite.config.ts, nads-rotas-proprias)
  admin: { site: 'admin-nilma', nome: 'Admin', tipo: 'app', banco: true },
  // a Central dos robôs (Vitor, 07/11/2026; robos.nilmacontabilidade.com): as máquinas e os robôs, com as ações da lista
  // fechada. No projeto do Entregas (o login é dele: os endereços *.web.app do próprio projeto já valem para o login). O
  // pacote leva só a central (vite.config.ts, nads-rotas-proprias)
  robos: { site: 'robos-nilma', nome: 'Central dos robôs', tipo: 'app', banco: true, projeto: 'entregas-2e5e2' },
  // (19/11/2026) o nads da equipe no projeto pago do Entregas, nilma-nads.web.app (o dono: "Muda os dois"; o login já é o do
  // Entregas). O endereço antigo (tarefas-nilma) leva para o novo com o mesmo caminho (firebase.json, redirects)
  tarefas: { site: 'nilma-nads', nome: 'Tarefas', tipo: 'app', banco: true, projeto: 'entregas-2e5e2' },
  'tarefas-antigo': { site: 'tarefas-nilma', nome: 'Tarefas (endereço antigo)', tipo: 'mudou', para: 'tarefas' },
  // extrato do banco → .xls, sem banco de dados (Vitor, 06/10/2026)
  conversor: { site: 'conversor-nilma', nome: 'Conversor', tipo: 'app' },
  // as ferramentas que eram aplicativos à parte (Vitor, 06/11/2026: "não quero essas aplicações rodando externas, deixa
  // apenas nas etapas"): os sites saíram do ar e o link leva para a Tarefa, onde cada uma é uma etapa
  'concilia-ai': { site: 'concilia-ai-nilma', nome: 'Concilia aí', tipo: 'mudou', para: 'tarefas' },
  conciliadorzinho: { site: 'conciliadorzinho-nilma', nome: 'Conciliadorzinho', tipo: 'mudou', para: 'tarefas' },
  extratudo: { site: 'extratudo-nilma', nome: 'Extratudo', tipo: 'mudou', para: 'tarefas' },
  'extratudo-entregas': { site: 'extratudo-entregas', nome: 'Extratudo (Entregas)', tipo: 'mudou', para: 'tarefas', projeto: 'entregas-2e5e2' },
  extrator: { site: 'extrator-nilma', nome: 'Extrator', tipo: 'mudou', para: 'tarefas' },
  'cheque-especial': { site: 'cheque-especial-nilma', nome: 'Cheque especial', tipo: 'mudou', para: 'tarefas' },
  creditor: { site: 'creditor-nilma', nome: 'Creditor', tipo: 'mudou', para: 'tarefas' },
  // a Conferência antiga (conferencia.html, sem login) no site padrão do projeto (25/11/2026, auditoria de segurança): o banco
  // conferencia-nilma foi fechado (sem uso desde 19/11), e a página antiga lia e gravava nele sem login; leva para a Tarefas
  'conferencia-antiga': { site: 'conferencia-nilma', nome: 'Conferência (antiga)', tipo: 'mudou', para: 'tarefas' },
};

const argumentos = process.argv.slice(2);
const canal = (argumentos.find(a => a.startsWith('--canal=')) || '').slice('--canal='.length);
const soExemplos = argumentos.includes('--exemplos');
const pedidos = argumentos.filter(a => !a.startsWith('--'));
const ids = pedidos.includes('todos') ? Object.keys(SITES) : pedidos;
const invalidos = ids.filter(id => !SITES[id]);
if (!ids.length || invalidos.length) {
  console.error('sites: diga quais (' + Object.keys(SITES).join(', ') + ') ou "todos".' + (invalidos.length ? ' Não conheço: ' + invalidos.join(', ') : ''));
  process.exit(1);
}

// (24/12/2026) a Área do Cliente fica em dois endereços: sozinha (o alvo "cliente") e junto do site da contabilidade (o alvo
// "site"). É o mesmo aplicativo nos dois, e um cliente pode abrir qualquer um: quem publica um leva o outro, da mesma cópia,
// para os dois ficarem sempre na mesma versão. Uma prévia (--canal) pode ser de um só
const JUNTOS = ['cliente', 'site'];
if (!canal && JUNTOS.some(id => ids.includes(id))) {
  for (const id of JUNTOS) if (!ids.includes(id)) { ids.push(id); console.log('sites: ' + SITES[id].nome + ' sai junto (a Área do Cliente é a mesma nos dois endereços)'); }
}

const soPrevia = ids.filter(id => SITES[id].soCanal);
if (soPrevia.length && !canal) {
  console.error('sites: ' + soPrevia.join(', ') + ' só sai como prévia (use --canal=<nome>): o site no ar não pode virar ele.');
  process.exit(1);
}
// quanto tempo a prévia fica no ar (--expira=30d; o Firebase aceita até 30 dias)
const expira = (argumentos.find(a => a.startsWith('--expira=')) || '--expira=7d').slice('--expira='.length);

if (soExemplos && !canal) {
  console.error('sites: --exemplos só com --canal (o site no ar do ' + ids.join(', ') + ' não pode perder o banco).');
  process.exit(1);
}

// no ar, uma conversa de cada vez e só do que está no servidor (scripts/publicacao.mjs; 28/10/2026); a prévia (canal) não precisa
if (!canal) await pegarAVez();

const pagina = (arquivo, trocas) => Object.entries(trocas).reduce((t, [a, b]) => t.split(a).join(b), fs.readFileSync(path.join(web, 'sites', arquivo), 'utf8'));

for (const id of ids) {
  const s = SITES[id];
  // a pasta que o site publica (firebase.json); a prévia de outro aplicativo no mesmo site usa a pasta dele
  const saida = path.join(web, 'dist-sites', s.pasta || id);
  // as peças (assets/) das versões anteriores ficam no site por 24 horas (eram 30 dias, depois 15; Vitor, 28/10/2026: "pode
  // reduzir as versões antigas, de 15 dias para trás" — cada publicação do Tarefas tinha ~950 MB de peças antigas e o espaço
  // do Firebase encheu; 19/11/2026, encheu de novo com 733 MB por publicação: 3 dias; no mesmo dia, de novo com ~200 MB por
  // publicação e 50 publicações por dia: 24 horas, PECAS_ANTIGAS_HORAS). Basta: a aba parada se atualiza sozinha em 10 min
  // quando sai versão nova (versaoNova.tsx) e a que pede uma peça que sumiu recarrega uma vez (comum/pedacoQueSumiu.ts); as
  // antigas só poupam esse recarregar a quem está mexendo na tela na hora da publicação. Uma aba aberta antes da publicação pede os
  // pedaços da versão dela (o leitor de PDF, por exemplo) e, sem eles, dava "Failed to fetch dynamically imported
  // module" (Vitor, 01/10/2026). Guardadas em dist-sites/.assets-<site>, com a data de quando saíram pela 1ª vez.
  // na pasta principal, mesmo publicando de uma cópia; antes de gerar, as peças do que está no ar entram também (de onde
  // quer que tenha sido publicado)
  const guardadas = path.join(principal, 'apps', 'web', 'dist-sites', '.assets-' + (s.pasta || id));
  if (s.tipo === 'app' && !canal) {
    guardarPecas(path.join(saida, 'assets'), guardadas);
    await guardarPecasDoAr(url(s.site), guardadas, s.entrada);
  }
  fs.rmSync(saida, { recursive: true, force: true });
  if (s.tipo === 'app') {
    const banco = s.banco && !soExemplos;
    console.log('sites: gerando ' + s.nome + (banco ? ' (ligado ao banco)' : ' (dados de exemplo)') + '…');
    execSync('npx vite build --mode ' + (banco ? 'banco' : 'exemplos') + ' --outDir ' + JSON.stringify(saida) + ' --emptyOutDir', {
      cwd: web, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, VITE_APLICATIVO: s.aplicativo || id, ...(s.env || {}) },
    });
    if (s.comOSite) console.log('sites: o site da contabilidade vai junto, na raiz (' + juntarComAArea(saida).length + ' arquivos); a ' + s.nome + ' fica em /cliente');
    if (!canal) devolverPecas(guardadas, path.join(saida, 'assets'));
    // o APK do app do Entregas vai junto no site da equipe (23/12/2026: "coloca uma forma facil de atualizar o apk"): o último
    // montado (npm run app:entregas) fica guardado na pasta principal, e toda publicação do site o leva de novo; o app instalado
    // confere /app/entregas-nilma.json e oferece "Atualizar o app"
    if (id === 'tarefas') levarApkDoEntregas(path.join(saida, 'app'));
    continue;
  }
  fs.mkdirSync(saida, { recursive: true });
  const html = s.tipo === 'construcao'
    ? pagina('em-construcao.html', { __NOME__: s.nome })
    : pagina('mudou.html', { __NOME__: s.nome, __NOVO__: SITES[s.para].nome, __DESTINO__: url(SITES[s.para].site) });
  fs.writeFileSync(path.join(saida, 'index.html'), html);
}

if (canal) {
  // prévia (canal do Firebase Hosting): um link à parte, que some sozinho; o site no ar não muda
  for (const id of ids) {
    console.log('sites: prévia "' + canal + '" do ' + SITES[id].nome + ' (expira em ' + expira + ')');
    execSync('firebase hosting:channel:deploy ' + canal + ' --only ' + SITES[id].site + ' --expires ' + expira + ' --project ' + (SITES[id].projeto || PROJETO_PADRAO), { cwd: web, stdio: 'inherit' });
  }
  process.exit(0);
}
/**
 * As peças da versão que está no ar, baixadas do próprio site (28/10/2026): da página do aplicativo (a raiz; `entrada`
 * quando o aplicativo não fica na raiz do site, como a Área do Cliente em /cliente), cada .js e .css que ela cita e,
 * dentro deles, os pedaços que eles importam ("./Executor-abc.js", "assets/x.css"). Só as que ainda não estão guardadas.
 * O site devolve o index.html (200) para arquivo que não existe: o que vier em HTML não é peça. Sem rede, segue sem elas.
 */
/* global fetch, AbortSignal -- os do Node 18+ */
async function guardarPecasDoAr(site, para, entrada = '') {
  // só o próprio site que está sendo publicado (a trava das conexões confere isto)
  if (!SITE_DO_NADS.test(site)) return;
  const PECA = /(?:\.\/|\/?assets\/)([\w.~-]+\.(?:js|css|woff2?|ttf|png|svg|jpe?g|webp|wasm|mjs))(?=["'`?#)\s])/g;
  const baixar = async caminho => {
    const r = await fetch(site + '/' + caminho, { signal: AbortSignal.timeout(20000) });
    if (!r.ok || /text\/html/.test(r.headers.get('content-type') || '')) return null;
    return Buffer.from(await r.arrayBuffer());
  };
  try {
    const html = await (await fetch(site + '/' + entrada, { signal: AbortSignal.timeout(20000) })).text();
    const fila = [...new Set([...html.matchAll(PECA)].map(m => m[1]))];
    const vistas = new Set(fila);
    fs.mkdirSync(para, { recursive: true });
    let novas = 0;
    while (fila.length && vistas.size < 5000) {
      const lote = fila.splice(0, 8);
      await Promise.all(lote.map(async nome => {
        const destino = path.join(para, nome);
        let dados = fs.existsSync(destino) ? fs.readFileSync(destino) : null;
        if (!dados) {
          dados = await baixar('assets/' + nome).catch(() => null);
          if (!dados) return;
          fs.writeFileSync(destino, dados);
          novas++;
        }
        if (/\.(js|mjs|css)$/.test(nome)) for (const m of dados.toString('utf8').matchAll(PECA)) if (!vistas.has(m[1])) { vistas.add(m[1]); fila.push(m[1]); }
      }));
    }
    if (novas) console.log('sites: ' + novas + ' peças do que está no ar em ' + site + ' guardadas (para as abas abertas antes)');
  } catch (e) { console.log('sites: não li as peças de ' + site + ' (' + (e && e.message) + '); segue com as guardadas'); }
}

/** Copia o APK do app do Entregas guardado na pasta principal (e a versão dele) para a pasta /app do site. */
function levarApkDoEntregas(para) {
  const de = path.join(principal, 'apps', 'web', 'dist-sites', '.app-entregas');
  const arquivos = ['entregas-nilma.apk', 'entregas-nilma.json'];
  if (!arquivos.every(f => fs.existsSync(path.join(de, f)))) { console.log('sites: sem o APK do app do Entregas guardado (npm run app:entregas): o site vai sem ele'); return; }
  fs.mkdirSync(para, { recursive: true });
  for (const f of arquivos) fs.copyFileSync(path.join(de, f), path.join(para, f));
  console.log('sites: o APK do app do Entregas vai junto (' + fs.readFileSync(path.join(de, 'entregas-nilma.json'), 'utf8').trim() + ')');
}

/** Guarda as peças da versão que está no ar (só as que ainda não estavam guardadas: a data é a de quando saíram). */
function guardarPecas(de, para) {
  if (!fs.existsSync(de)) return;
  fs.mkdirSync(para, { recursive: true });
  for (const f of fs.readdirSync(de)) {
    const destino = path.join(para, f);
    if (!fs.existsSync(destino)) { try { fs.copyFileSync(de + path.sep + f, destino); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
  }
}
/** Põe de volta as peças antigas que a versão nova não tem; as de mais de PECAS_ANTIGAS_HORAS saem de vez. */
function devolverPecas(de, para) {
  if (!fs.existsSync(de)) return;
  const limite = Date.now() - PECAS_ANTIGAS_HORAS * 60 * 60 * 1000;
  let devolvidas = 0;
  for (const f of fs.readdirSync(de)) {
    const origem = path.join(de, f);
    // outra publicação ao mesmo tempo pode ter tirado a peça no meio (28/10/2026: o ENOENT do copyfile): segue sem ela
    try {
      if (fs.statSync(origem).mtimeMs < limite) { fs.rmSync(origem, { force: true }); continue; }
      const destino = path.join(para, f);
      if (!fs.existsSync(destino)) { fs.copyFileSync(origem, destino); devolvidas++; }
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  if (devolvidas) console.log('sites: ' + devolvidas + ' peças de versões anteriores continuam no site (abas abertas antes desta publicação)');
}

/** Site de outro projeto: cria na primeira vez (o nome do site é único no Firebase inteiro). */
function garantirSite(projeto, site) {
  if (projeto === PROJETO_PADRAO) return;
  // o firebase no Node 24 às vezes cai ao sair (Assertion failed ... async.c) depois de responder certo: vale o que ele respondeu
  let lista;
  try { lista = execSync('firebase hosting:sites:list --json --project ' + projeto, { cwd: web, encoding: 'utf8' }); }
  catch (e) { if (!/"status": "success"/.test(e.stdout || '')) throw e; lista = e.stdout; }
  if (lista.includes('/sites/' + site + '"')) return;
  console.log('sites: criando o site ' + site + ' no projeto ' + projeto);
  execSync('firebase hosting:sites:create ' + site + ' --project ' + projeto, { cwd: web, stdio: 'inherit' });
}

// um deploy por projeto
const porProjeto = {};
for (const id of ids) (porProjeto[SITES[id].projeto || PROJETO_PADRAO] ||= []).push(id);
for (const [projeto, doProjeto] of Object.entries(porProjeto)) {
  for (const id of doProjeto) garantirSite(projeto, SITES[id].site);
  const alvo = doProjeto.map(id => 'hosting:' + SITES[id].site).join(',');
  console.log('sites: publicando ' + alvo + ' (projeto ' + projeto + ')');
  execSync('firebase deploy --only ' + alvo + ' --project ' + projeto, { cwd: web, stdio: 'inherit' });
}
for (const id of ids) {
  const s = SITES[id];
  console.log('  ' + s.nome + ': ' + url(s.site) + (s.tipo === 'mudou' ? '  → leva para o ' + SITES[s.para].nome : ''));
}
