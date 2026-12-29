#!/usr/bin/env node
// O site institucional novo da Nilma Contabilidade (apps/web/sites/contabilidade): site estático, sem banco.
// Aqui ficam o servidor local (para ver no navegador), o empacotador e a junção com a Área do Cliente.
//
// O site e a Área do Cliente saem no MESMO endereço (24/12/2026; o dono: "a area do cliente podia ficar no mesmo site tipo
// nilmacontabilidade.com/cliente [...] pra n ficar sambando de um site pro outro"): o site na raiz e a Área em /cliente
// (e /mandei e /simulador-jornada, que são dela). Quem publica é o npm run sites -- site (que sai sempre junto do alvo
// "cliente", a Área sozinha em cliente.nilmacontabilidade.com): depois de gerar a Área, ele chama juntarComAArea(), que põe
// os arquivos do site na raiz do pacote e passa a página da Área para area.html; as regras de hospedagem
// (apps/web/firebase.json, o site nilma-contabilidade) mandam os caminhos da Área para ela.
//
// As versões em teste ficam em sites/contabilidade/variantes/<nome>/; a escolhida vai para a raiz da pasta.
// O anime.js vem de node_modules e NÃO é copiado para dentro de sites/ (o lint e a trava de conexões varrem
// aquela pasta): as páginas importam "./lib/anime.esm.min.js", que o servidor atende direto e os pacotes levam.
//
//   npm run site:contabilidade                              o site em http://localhost:5990/
//   npm run site:contabilidade -- 5990 http://localhost:5991  o site e, no mesmo endereço, a Área que roda na porta 5991
//                                                           (o npm run dev dela): http://localhost:5990/cliente
//   npm run site:contabilidade -- montar                    só o site, em apps/web/dist-sites/contabilidade (para ver o que vai)
//   npm run site:contabilidade -- montar v0                 o mesmo, a partir de variantes/v0
//   npm run site:contabilidade -- conferir [porta]          o pacote do site com a Área (apps/web/dist-sites/site), servido
//                                                           com as regras do firebase.json, para conferir antes de publicar
//
// Este script não publica nada e só conversa com este computador (localhost).
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { Buffer } from 'node:buffer';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(raiz, 'apps', 'web');
const site = path.join(web, 'sites', 'contabilidade');
const variantes = path.join(site, 'variantes');
const saida = path.join(web, 'dist-sites', 'contabilidade');
const anime = path.join(raiz, 'node_modules', 'animejs', 'dist', 'bundles', 'anime.esm.min.js');
const ANIME_NO_SITE = 'lib/anime.esm.min.js';
const PORTA_PADRAO = 5990;
/** o pacote que sai com o site e a Área juntos (o do npm run sites -- site) */
const PACOTE_JUNTO = 'site';
/** a página da Área do Cliente dentro do pacote junto (o index.html é o do site) */
export const PAGINA_DA_AREA = 'area.html';
/** a marca que a página da Área ganha quando sai junto do site: com ela, o "Voltar ao site" fica no mesmo endereço (cliente/dados/site.ts) */
const MARCA_DO_SITE = '<meta name="nilma-site" content="/">';
/** a página da Área não é para buscador (o firebase.json manda o mesmo aviso no cabeçalho; aqui vai dentro da página) */
const FORA_DA_BUSCA = '<meta name="robots" content="noindex, nofollow">';

const TEXTO = '; charset=utf-8';
const TIPOS = {
  '.html': 'text/html' + TEXTO,
  '.css': 'text/css' + TEXTO,
  '.js': 'text/javascript' + TEXTO,
  '.mjs': 'text/javascript' + TEXTO,
  '.svg': 'image/svg+xml' + TEXTO,
  '.json': 'application/json' + TEXTO,
  '.txt': 'text/plain' + TEXTO,
  '.xml': 'application/xml' + TEXTO,
  '.webmanifest': 'application/manifest+json' + TEXTO,
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const eArquivo = p => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const ePasta = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

// ---------- os arquivos do site ----------

/** o que do site vai para a hospedagem: tudo da pasta, menos rascunhos (_x, .x), as versões em teste e as anotações (.md) */
function arquivosDoSite(origem = site) {
  const listar = (pasta, base) => fs.readdirSync(pasta, { withFileTypes: true }).flatMap(item => {
    if (item.name.startsWith('_') || item.name.startsWith('.') || (!base && item.name === 'variantes') || /\.md$/i.test(item.name)) return [];
    const caminho = path.join(pasta, item.name);
    return item.isDirectory() ? listar(caminho, base + item.name + '/') : [{ nome: base + item.name, origem: caminho }];
  });
  return [...listar(origem, ''), { nome: ANIME_NO_SITE, origem: anime }];
}

function copiar(arquivos, para) {
  for (const a of arquivos) {
    const destino = path.join(para, a.nome);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.copyFileSync(a.origem, destino);
  }
}

/**
 * Junta o site ao pacote da Área do Cliente (a pasta que o vite build acabou de gerar): a página da Área deixa de ser o
 * index.html e vira area.html, com a marca do site e o aviso aos buscadores, e os arquivos do site entram na raiz. Não
 * escreve nada se faltar alguma coisa ou se um arquivo do site tiver o mesmo nome de um da Área (nenhum dos dois pode
 * sumir calado). Devolve os nomes dos arquivos do site que entraram.
 */
export function juntarComAArea(pasta) {
  const daArea = path.join(pasta, 'index.html');
  const pagina = path.join(pasta, PAGINA_DA_AREA);
  if (!eArquivo(daArea)) throw new Error('site: falta o index.html da Área do Cliente em ' + pasta + '.');
  if (!eArquivo(path.join(site, 'index.html'))) throw new Error('site: falta o index.html do site em ' + path.relative(raiz, site) + '.');
  if (!eArquivo(anime)) throw new Error('site: não achei o anime.js em ' + path.relative(raiz, anime) + '. Rode npm install.');
  const html = fs.readFileSync(daArea, 'utf8');
  if (!html.includes('</head>') || html.includes(MARCA_DO_SITE)) throw new Error('site: a página da Área em ' + pasta + ' não é a que o vite build gera (sem </head>, ou já foi juntada).');
  const arquivos = arquivosDoSite();
  const repetidos = arquivos.filter(a => a.nome === PAGINA_DA_AREA || (a.nome !== 'index.html' && fs.existsSync(path.join(pasta, a.nome))));
  if (repetidos.length) throw new Error('site: arquivo do site com o mesmo nome de um da Área do Cliente: ' + repetidos.map(a => a.nome).join(', ') + '. Nada foi juntado.');
  fs.writeFileSync(pagina, html.replace('</head>', '  ' + MARCA_DO_SITE + '\n    ' + FORA_DA_BUSCA + '\n  </head>'));
  fs.rmSync(daArea);
  copiar(arquivos, pasta);
  return arquivos.map(a => a.nome);
}

// ---------- servidor ----------

const escapar = t => t.replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

/** a página de "/" enquanto a raiz do site não tem index.html: os links das versões em teste */
function listaDeVersoes() {
  const nomes = ePasta(variantes)
    ? fs.readdirSync(variantes).filter(n => eArquivo(path.join(variantes, n, 'index.html'))).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }))
    : [];
  const itens = nomes.map(n => '<li><a href="/variantes/' + encodeURIComponent(n) + '/">' + escapar(n) + '</a></li>').join('\n');
  return [
    '<!doctype html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>Site da Nilma: versões em teste</title>',
    '<style>body{font:18px/1.6 system-ui,sans-serif;max-width:40rem;margin:3rem auto;padding:0 1rem}</style>',
    '</head>',
    '<body>',
    '<h1>Site da Nilma: versões em teste</h1>',
    nomes.length ? '<ul>\n' + itens + '\n</ul>' : '<p>Ainda não há nenhuma versão em variantes/.</p>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

function responder(pedido, resposta, status, tipo, corpo, extras = {}) {
  resposta.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': tipo, ...extras });
  resposta.end(pedido.method === 'HEAD' ? undefined : corpo);
}

const texto = (pedido, resposta, status, mensagem, extras) => responder(pedido, resposta, status, 'text/plain' + TEXTO, mensagem + '\n', extras);

function mandarArquivo(pedido, resposta, arquivo, status = 200, extras = {}) {
  const tipo = TIPOS[path.extname(arquivo).toLowerCase()] || 'application/octet-stream';
  fs.readFile(arquivo, (erro, dados) => {
    if (erro) texto(pedido, resposta, 404, 'Não encontrado.');
    else responder(pedido, resposta, status, tipo, dados, extras);
  });
}

/** a página "não existe" do site, quando ela existe na pasta */
function naoEncontrado(pedido, resposta, pasta, extras) {
  const pagina = path.join(pasta, '404.html');
  if (eArquivo(pagina)) mandarArquivo(pedido, resposta, pagina, 404, extras);
  else texto(pedido, resposta, 404, 'Não encontrado.', extras);
}

/** o caminho pedido, já decodificado; null quando é inválido ou tenta sair da pasta */
function caminhoSeguro(bruto) {
  let caminho;
  try { caminho = decodeURIComponent(bruto); } catch { return null; }
  if (!caminho.startsWith('/') || /[\\:\0]/.test(caminho)) return null;
  // "..", inclusive com os pontos e espaços no fim que o Windows ignora
  if (caminho.split('/').some(parte => /^\.[. ]+$/.test(parte))) return null;
  return caminho.replace(/\/{2,}/g, '/');
}

/** o endereço como chegou (passar por new URL() apagaria os ".." antes de dar para barrar): o caminho seguro e a busca */
function lerEndereco(pedido) {
  const [bruto] = pedido.url.split(/[?#]/);
  return { caminho: caminhoSeguro(bruto), busca: pedido.url.slice(bruto.length).split('#')[0] };
}

/**
 * O arquivo de uma pasta para um caminho: o próprio arquivo, o index.html de uma pasta (com a barra no fim) ou nada.
 * { mudou } = a pasta foi pedida sem a barra: o navegador vai para o endereço com ela.
 */
function arquivoDaPasta(pasta, caminho) {
  const alvo = path.join(pasta, caminho);
  if (alvo !== pasta && !alvo.startsWith(pasta + path.sep)) return null;
  if (ePasta(alvo)) {
    const indice = path.join(alvo, 'index.html');
    if (!eArquivo(indice)) return null;
    return caminho.endsWith('/') ? { arquivo: indice } : { mudou: caminho.split('/').map(encodeURIComponent).join('/') + '/' };
  }
  return !caminho.endsWith('/') && eArquivo(alvo) ? { arquivo: alvo } : null;
}

// a Área deste computador no mesmo endereço do site (só no servidor local)

/** repassa o pedido para a Área que roda neste computador e põe a marca do site nas páginas dela */
function repassar(pedido, resposta, area) {
  const cabecalhos = { ...pedido.headers, host: area.host };
  // a página vem sem compactar, para dar para pôr a marca
  delete cabecalhos['accept-encoding'];
  const ida = http.request({ hostname: area.hostname, port: area.port, method: pedido.method, path: pedido.url, headers: cabecalhos }, volta => {
    if (!/^text\/html/i.test(volta.headers['content-type'] || '')) {
      resposta.writeHead(volta.statusCode || 502, volta.headers);
      volta.pipe(resposta);
      return;
    }
    const partes = [];
    volta.on('data', parte => partes.push(parte));
    volta.on('end', () => {
      const corpo = Buffer.from(Buffer.concat(partes).toString('utf8').replace('</head>', MARCA_DO_SITE + '</head>'), 'utf8');
      const daVolta = { ...volta.headers, 'content-length': corpo.length };
      delete daVolta['transfer-encoding'];
      resposta.writeHead(volta.statusCode || 502, daVolta);
      resposta.end(pedido.method === 'HEAD' ? undefined : corpo);
    });
  });
  ida.on('error', () => texto(pedido, resposta, 502, 'A Área do Cliente deste computador não respondeu em ' + area.origin + '. Ela está rodando (npm run dev)?'));
  pedido.pipe(ida);
}

/** o mesmo para a conversa aberta do servidor de desenvolvimento (a atualização da tela ao salvar um arquivo) */
function repassarConversa(pedido, soquete, cabeca, area) {
  const lado = net.connect(Number(area.port), area.hostname, () => {
    const linhas = [pedido.method + ' ' + pedido.url + ' HTTP/' + pedido.httpVersion];
    for (let i = 0; i < pedido.rawHeaders.length; i += 2) linhas.push(pedido.rawHeaders[i] + ': ' + (pedido.rawHeaders[i].toLowerCase() === 'host' ? area.host : pedido.rawHeaders[i + 1]));
    lado.write(linhas.join('\r\n') + '\r\n\r\n');
    if (cabeca.length) lado.write(cabeca);
    soquete.pipe(lado).pipe(soquete);
  });
  const fechar = () => { lado.destroy(); soquete.destroy(); };
  lado.on('error', fechar);
  soquete.on('error', fechar);
}

/** o site (e, com `area`, a Área deste computador no que não for arquivo do site) */
function atenderOSite(area) {
  return (pedido, resposta) => {
    const { caminho, busca } = lerEndereco(pedido);
    // o que não serve de caminho para a pasta do site (o servidor de desenvolvimento da Área usa endereços como /@fs/C:/...) vai direto para ela
    if (caminho === null) return area ? repassar(pedido, resposta, area) : texto(pedido, resposta, 404, 'Não encontrado.');
    const leitura = pedido.method === 'GET' || pedido.method === 'HEAD';
    if (leitura && caminho.endsWith('/' + ANIME_NO_SITE)) return mandarArquivo(pedido, resposta, anime);
    const achado = leitura ? arquivoDaPasta(site, caminho) : null;
    if (achado?.mudou) return texto(pedido, resposta, 301, 'Mudou para ' + achado.mudou + busca, { Location: achado.mudou + busca });
    if (achado) return mandarArquivo(pedido, resposta, achado.arquivo);
    if (leitura && caminho === '/') return responder(pedido, resposta, 200, TIPOS['.html'], listaDeVersoes());
    if (area) return repassar(pedido, resposta, area);
    if (!leitura) return texto(pedido, resposta, 405, 'Só GET e HEAD.', { Allow: 'GET, HEAD' });
    return naoEncontrado(pedido, resposta, site);
  };
}

function subir(porta, atender, recado, aoAbrirConversa) {
  const servidor = http.createServer(atender);
  servidor.on('upgrade', (pedido, soquete, cabeca) => { if (aoAbrirConversa) aoAbrirConversa(pedido, soquete, cabeca); else soquete.destroy(); });
  servidor.on('error', erro => {
    if (erro.code === 'EADDRINUSE') sair('A porta ' + porta + ' já está ocupada. Feche o outro servidor ou escolha outra porta.');
    sair('Não consegui subir o servidor: ' + erro.message);
  });
  servidor.listen(porta, '127.0.0.1', () => console.log(recado + ' em http://localhost:' + porta + '/  (Ctrl+C para parar)'));
}

function servir(porta, area) {
  subir(porta, atenderOSite(area), area ? 'Site da Nilma, com a Área do Cliente de ' + area.origin + ' em /cliente,' : 'Site da Nilma', area ? (pedido, soquete, cabeca) => repassarConversa(pedido, soquete, cabeca, area) : null);
}

// ---------- conferir: o pacote junto, servido como a hospedagem vai servir ----------

/** um padrão de caminho do firebase.json como função; só as formas que as regras deste site usam (texto, * e **, e ! na frente) */
function padrao(fonte) {
  const nega = fonte.startsWith('!');
  const corpo = nega ? fonte.slice(1) : fonte;
  if (/[{}()[\]?@+:]/.test(corpo)) throw new Error('O conferidor não entende o padrão "' + fonte + '" do firebase.json (só texto, * e **).');
  const expressao = new RegExp('^' + corpo.split('**').map(trecho => trecho.split('*').map(t => t.replace(/[.\\^$|]/g, '\\$&')).join('[^/]*')).join('.*') + '$');
  return caminho => expressao.test(caminho) !== nega;
}

/** as regras de hospedagem do pacote, do apps/web/firebase.json (o site que publica dist-sites/<pacote>) */
function regrasDaHospedagem(pacote) {
  const config = JSON.parse(fs.readFileSync(path.join(web, 'firebase.json'), 'utf8'));
  const regra = [].concat(config.hosting || []).find(h => h.public === 'dist-sites/' + pacote);
  if (!regra) throw new Error('Não achei no apps/web/firebase.json o site que publica dist-sites/' + pacote + '.');
  return {
    site: regra.site,
    desvios: (regra.redirects || []).map(r => ({ casa: padrao(r.source), destino: r.destination, tipo: r.type || 301 })),
    reescritas: (regra.rewrites || []).map(r => ({ casa: padrao(r.source), destino: r.destination })),
    cabecalhos: (regra.headers || []).map(h => ({ casa: padrao(h.source), valores: h.headers })),
  };
}

/**
 * A ordem da hospedagem do Firebase: os desvios, depois o arquivo que existe, depois as reescritas e por fim a página
 * "não existe". Os cabeçalhos valem pelo endereço pedido. É uma imitação para conferir o pacote neste computador: a
 * palavra final é a prévia do próprio Firebase (npm run sites -- site --canal=<nome>).
 */
function atenderComoAHospedagem(pasta, regras) {
  return (pedido, resposta) => {
    if (pedido.method !== 'GET' && pedido.method !== 'HEAD') return texto(pedido, resposta, 405, 'Só GET e HEAD.', { Allow: 'GET, HEAD' });
    const { caminho, busca } = lerEndereco(pedido);
    if (caminho === null) return texto(pedido, resposta, 404, 'Não encontrado.');
    const extras = {};
    for (const c of regras.cabecalhos) if (c.casa(caminho)) for (const v of c.valores) extras[v.key] = v.value;
    const desvio = regras.desvios.find(d => d.casa(caminho));
    if (desvio) return texto(pedido, resposta, desvio.tipo, 'Mudou para ' + desvio.destino, { ...extras, Location: desvio.destino });
    const achado = arquivoDaPasta(pasta, caminho);
    if (achado?.mudou) return texto(pedido, resposta, 301, 'Mudou para ' + achado.mudou + busca, { ...extras, Location: achado.mudou + busca });
    if (achado) return mandarArquivo(pedido, resposta, achado.arquivo, 200, extras);
    const reescrita = regras.reescritas.find(r => r.casa(caminho));
    const destino = reescrita && arquivoDaPasta(pasta, reescrita.destino);
    if (destino?.arquivo) return mandarArquivo(pedido, resposta, destino.arquivo, 200, extras);
    return naoEncontrado(pedido, resposta, pasta, extras);
  };
}

function conferir(porta) {
  const pasta = path.join(web, 'dist-sites', PACOTE_JUNTO);
  if (!eArquivo(path.join(pasta, PAGINA_DA_AREA)) || !eArquivo(path.join(pasta, 'index.html'))) {
    sair('Não achei o pacote do site com a Área em ' + path.relative(raiz, pasta) + ' (faltam o index.html e o ' + PAGINA_DA_AREA + '). Ele é gerado pelo npm run sites -- site (uma prévia serve: --canal=<nome> --exemplos).');
  }
  const regras = regrasDaHospedagem(PACOTE_JUNTO);
  subir(porta, atenderComoAHospedagem(pasta, regras), 'O pacote do site com a Área (' + path.relative(raiz, pasta) + ', regras do site ' + regras.site + ')', null);
}

// ---------- montar ----------

const tamanho = bytes => bytes < 1024 ? bytes + ' B' : (bytes / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' KB';

function montar(versao) {
  if (versao !== undefined && !/^[\w-][\w.-]*$/.test(versao)) sair('Nome de versão inválido: ' + versao);
  const origem = versao === undefined ? site : path.join(variantes, versao);
  if (!eArquivo(path.join(origem, 'index.html'))) {
    sair('Falta o index.html em ' + path.relative(raiz, origem) + '. Nada foi montado.' + (versao === undefined ? ' Para montar uma versão em teste: montar <versão>.' : ''));
  }
  if (!eArquivo(anime)) sair('Não achei o anime.js em ' + path.relative(raiz, anime) + '. Rode npm install.');

  const arquivos = arquivosDoSite(origem);
  fs.rmSync(saida, { recursive: true, force: true });
  copiar(arquivos, saida);

  console.log('Montado em ' + path.relative(raiz, saida) + ' (a partir de ' + path.relative(raiz, origem) + '):');
  let total = 0;
  for (const a of arquivos) {
    const bytes = fs.statSync(path.join(saida, a.nome)).size;
    total += bytes;
    console.log('  ' + a.nome + '  ' + tamanho(bytes));
  }
  console.log('Total: ' + arquivos.length + ' arquivo(s), ' + tamanho(total));
  console.log('Só o site: os botões da Área do Cliente apontam para /cliente, que vem no pacote do npm run sites -- site.');
}

// ---------- linha de comando ----------

function sair(mensagem) {
  console.error(mensagem);
  process.exit(1);
}

function lerPorta(valor) {
  const porta = valor === undefined ? PORTA_PADRAO : Number(valor);
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) sair('Uso: node scripts/site-contabilidade.mjs [porta] [http://localhost:<porta da Área>]  |  montar [versão]  |  conferir [porta]');
  return porta;
}

/** a Área que roda neste computador: só localhost (o que vier depois da porta não conta) */
function lerArea(valor) {
  if (valor === undefined) return null;
  let endereco;
  try { endereco = new URL(valor); } catch { endereco = null; }
  if (!endereco || endereco.protocol !== 'http:' || endereco.hostname !== 'localhost' || !endereco.port) sair('O endereço da Área tem de ser deste computador: http://localhost:<porta>');
  return endereco;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [primeiro, segundo] = process.argv.slice(2);
  if (primeiro === 'montar') montar(segundo);
  else if (primeiro === 'conferir') conferir(lerPorta(segundo));
  else servir(lerPorta(primeiro), lerArea(segundo));
}
