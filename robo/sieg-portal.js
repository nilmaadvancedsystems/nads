// Os XMLs do mês pelo PORTAL do SIEG (Vitor, 08/10/2026: "tem clientes com 1000 xml de uma vez, quero que ele vá no site
// e baixe"). A API baixa 50 por chamada, 2 chamadas por minuto; o portal entrega o mês inteiro de um tipo de nota num .zip
// só (o cliente 380 de setembro: 850 XMLs em 72 s).
//
// Como entra: um Chrome com perfil próprio do robô (%LOCALAPPDATA%\nads-robo\sieg-perfil), onde a pessoa entrou uma vez
// com o login do SIEG (node sieg-portal.js entrar). O robô nunca guarda nem digita senha: só reaproveita a sessão desse
// perfil. Quando o SIEG pede login de novo, devolve o erro SEM_LOGIN e o sieg.js baixa pela API.
//
// O caminho no portal (gravado em 08/10/2026 com a pessoa baixando um cliente à mão):
//   POST app.sieg.com/api/v1/client-details/docs-fiscals/{empresa}-{doc}/xmls/download/period
//        { fiscalDocumentType: 10 NF-e | 20 CT-e | 30 NFC-e | 40 CF-e SAT | 60 NFS-e, cnpjRole: 1 (todos), periodType: 1
//          (emissão), startDate, endDate (aaaa-mm-dd), includeEvents, folderStructure: 1 (sem pastas), fileType: 1 (XML) }
//   → 200 com o .zip, ou 204 sem documentos.
const fs = require('fs');
const path = require('path');
const sx = require('./sieg-xmls');

const PERFIL = path.join(require('./pastas-locais').ROBO, 'sieg-perfil');   // fora do AppData (26/10/2026)
const CHROME = process.env.SIEG_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
// o código da Nilma no SIEG (a primeira parte do id do cliente no portal)
const EMPRESA = process.env.SIEG_EMPRESA || '12865';
const APP = 'https://app.sieg.com';
const TIPOS = [['NF-e', 10], ['NFC-e', 30], ['CT-e', 20], ['NFS-e', 60], ['CF-e', 40]];
const SEM_LOGIN = 'o portal do SIEG pediu login de novo';
const SEM_NADA = 'o portal do SIEG não mandou um .zip';

const { limparDocumento } = require('./gerado/documento');
/** o CNPJ/CPF limpo (só é usado em documento); o CNPJ com letras fica inteiro */
const soDigitos = v => limparDocumento(v || '');
// o log do SIEG (a marca [sieg] é a que o espelho do painel reconhece)
const registrar = (...a) => console.log(new Date().toLocaleString('pt-BR'), '[sieg]', ...a);
/** 75 -> '75 s'; 200 -> '3 min 20 s'; 0,4 -> '0,4 s' */
const duracao = s => (s < 10 ? String(Math.round(s * 10) / 10).replace('.', ',') + ' s' : s < 60 ? Math.round(s) + ' s' : Math.floor(s / 60) + ' min ' + String(Math.round(s % 60)).padStart(2, '0') + ' s');
// os avisos enquanto um tipo de nota segue baixando (segundos desde o começo do pedido): uma linha por marco
const MARCOS_S = [60, 180, 300, 540];
// o tipo que passa de tanto (s) entra no log mesmo sem falhar; os rápidos ficam de fora (a madrugada baixa centenas de clientes)
const LENTO_S = 20;
const ultimoDia = comp => { const [a, m] = comp.split('-').map(Number); return comp + '-' + String(new Date(a, m, 0).getDate()).padStart(2, '0'); };

// a sessão fica na memória e no disco, junto do perfil (abrir o Chrome custa de 2 s a mais de 2 min: 08/10/2026, o 62
// esperou 2 min 41 s por ele); só abre o Chrome quando o portal recusa a guardada
const SESSAO = path.join(path.dirname(PERFIL), 'sieg-sessao.txt');
let sessao = null;

/** A sessão do perfil do robô: abre o Chrome escondido, confere se ainda está logado e devolve os cookies do app. */
// 3 tentativas antes de desistir do portal (08/10/2026: às 15:43 uma abertura falhou, o pedido caiu na API e levou
// 14 minutos): o Chrome às vezes não abre de primeira (o perfil ainda preso pelo anterior)
// uma abertura do Chrome por vez: os tipos que baixam juntos e pedem sessão nova esperam a mesma
let abrindo = null;
// recusada: a sessão que o portal recusou (31/10/2026, dois pedidos ao mesmo tempo): se outro pedido já trocou por uma nova,
// usa a nova em vez de abrir o Chrome de novo
async function cookiesDoPortal(renovar, recusada) {
  if (abrindo) return abrindo;
  if (renovar && sessao && recusada && sessao !== recusada) return sessao;
  if (renovar) {
    // (16/12/2026) a sessão nova que o "entrar" gravou no disco vale mais que a velha da memória que acabou de ser recusada:
    // antes, a renovação apagava o arquivo e o login recém-feito se perdia
    let doDisco = null;
    try { doDisco = fs.readFileSync(SESSAO, 'utf8').trim() || null; } catch (_) { /* não tinha */ }
    if (doDisco && doDisco !== recusada) { sessao = doDisco; return sessao; }
    sessao = null; try { fs.unlinkSync(SESSAO); } catch (_) { /* não tinha */ }
  }
  if (sessao) return sessao;
  try { sessao = fs.readFileSync(SESSAO, 'utf8').trim() || null; } catch (_) { /* ainda não guardou */ }
  if (sessao) return sessao;
  abrindo = (async () => {
    let erro;
    for (let i = 0; i < 3; i++) {
      try { return await abrirSessao(); } catch (err) { erro = err; await new Promise(r => setTimeout(r, 3000)); }
    }
    throw erro;
  })().finally(() => { abrindo = null; });
  return abrindo;
}

/**
 * O perfil do robô está logado? ('' = sim; senão, o motivo). Antes (até 16/12/2026) bastava a resposta começar com "{": uma
 * resposta de erro do portal ("não autorizado") também é JSON, e o robô renovava a sessão com cookies que o download recusava
 * ("portal não deu: pediu login de novo", mesmo depois de entrar no perfil). Agora a resposta tem de ser 2xx, no endereço do
 * app (não no login), em JSON sem sinal de recusa e com cookies.
 */
function motivoDoPerfilSemLogin({ status, url, texto, cookies }) {
  if (/auth\.sieg\.com/.test(String(url || ''))) return 'o portal mandou para a página de login';
  if (!(status >= 200 && status < 300)) return 'o portal respondeu ' + (status || 'nada');
  if (!/^\s*[{[]/.test(String(texto || ''))) return 'a resposta não é JSON';
  if (/unauthori[sz]ed|n[aã]o autorizad|n[aã]o autenticad|sess[aã]o (expirad|inv[aá]lid)|login required|invalid.?token/i.test(String(texto).slice(0, 400))) return 'a resposta diz que não há sessão';
  if (!cookies) return 'o perfil não guardou nenhum cookie do portal';
  return '';
}

const naPaginaDeLogin = url => /auth\.sieg\.com/.test(String(url || ''));
/**
 * O navegador do robô está logado? ('' = sim; senão, o motivo). Desde 16/12/2026 o critério é o do navegador de verdade: o app
 * do SIEG abre sem mandar para a página de login, com cookies do app. A API de recursos (entitlements/features) NÃO serve de
 * prova: ela respondia 401 com o navegador logado (pede outra credencial além do cookie), enquanto o download, que só usa o
 * cookie, baixava (o 292 às 15:18). Se o download recusar mesmo assim, o erro dele aparece no pedido.
 */
function motivoDoAppSemLogin({ url, cookies }) {
  if (naPaginaDeLogin(url)) return 'o portal mandou para a página de login';
  if (!/^https:\/\/app\.sieg\.com/.test(String(url || ''))) return 'o app do SIEG não abriu (' + String(url || 'sem endereço').slice(0, 60) + ')';
  if (!cookies) return 'o perfil não guardou nenhum cookie do portal';
  return '';
}
async function abrirSessao() {
  if (!fs.existsSync(PERFIL)) throw new Error(SEM_LOGIN + ' (o perfil do robô ainda não existe: ' + PERFIL + ')');
  const puppeteer = require('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, userDataDir: PERFIL, ignoreDefaultArgs: ['--enable-automation'], args: ['--lang=pt-BR'] });
  try {
    const pg = await browser.newPage();
    // (16/12/2026: a API sozinha respondia 401 mesmo depois do login no perfil) primeiro o app: se a sessão dele venceu, o
    // SIEG a renova pelo login guardado (auth.sieg.com) e volta para o app; só então a checagem, de dentro da página
    await pg.goto(APP + '/', { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
    if (naPaginaDeLogin(pg.url())) await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 20000 }).catch(() => {});
    // o app pode mandar para o login só depois de carregar (pelo script dele): espera assentar antes de olhar o endereço
    await new Promise(r => setTimeout(r, 3000));
    if (naPaginaDeLogin(pg.url())) await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }).catch(() => {});
    const cookies = await pg.cookies(APP);
    const motivo = motivoDoAppSemLogin({ url: pg.url(), cookies: cookies.length });
    if (motivo) throw new Error(SEM_LOGIN + ' (perfil ' + PERFIL + ': ' + motivo + '; ' + pg.url().slice(0, 60) + ')');
    sessao = cookies.map(c => c.name + '=' + c.value).join('; ');
    try { fs.writeFileSync(SESSAO, sessao); } catch (_) { /* sem disco, fica só na memória */ }
    return sessao;
  } finally { await browser.close().catch(() => {}); }
}

/** Um tipo de nota do mês, pelo "baixar período" do portal: o .zip, ou null sem documentos. */
// entrada ({ de, ate }, opcional): pela data em que a nota ENTROU no SIEG (periodType 2), não pela emissão no mês
async function zipDoPeriodo(cookie, doc, tipo, competencia, sinal, tempos, entrada) {
  const id = EMPRESA + '-' + doc;
  const t0 = Date.now();
  const r = await fetch(APP + '/api/v1/client-details/docs-fiscals/' + encodeURIComponent(id) + '/xmls/download/period', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: APP, Referer: APP + '/detalhes-do-cliente/docs-fiscais?id=' + id },
    body: JSON.stringify({ clientId: id, fiscalDocumentType: tipo, cnpjRole: 1, periodType: entrada ? 2 : 1, startDate: entrada ? entrada.de : competencia + '-01', endDate: entrada ? entrada.ate : ultimoDia(competencia), includeEvents: true, folderStructure: 1, fileType: 1 }),
    signal: sinal ? AbortSignal.any([sinal, AbortSignal.timeout(10 * 60000)]) : AbortSignal.timeout(10 * 60000),
  });
  if (tempos) tempos.montou = (Date.now() - t0) / 1000;   // quanto o portal levou para responder (montar o .zip)
  return zipDaResposta(r, cookie, sinal, fetch, false, tempos);
}

/**
 * O .zip da resposta do portal, ou null sem documentos (204). Desde 30/10/2026 o "baixar período" não manda mais o .zip
 * direto: responde { downloadUrl: "https://down2.sieg.com/api/download/zip-stream?req=…" } e o .zip vem desse endereço, com
 * a mesma sessão (sem ela, a página de login). Até 31/10 o robô dava "o portal do SIEG não mandou um .zip" e caía na API:
 * o 380 de 10/2026 levou 310 s em vez de uns 15 (31/10/2026: "Quero que melhore a velocidade do sieg"). A página de login
 * no lugar do .zip é a sessão vencida (SEM_LOGIN: o robô pega a do perfil e tenta de novo).
 */
async function zipDaResposta(r, cookie, sinal, buscar = fetch, seguiu = false, tempos = null) {
  if (r.status === 204) return null;
  if (r.status === 401 || r.status === 403 || /auth\.sieg\.com/.test(r.url)) throw new Error(SEM_LOGIN);
  if (!r.ok) throw new Error('o portal do SIEG respondeu ' + r.status);
  const tipo = String((r.headers && r.headers.get('content-type')) || '');
  if (/json/i.test(tipo)) {
    const texto = await r.text();
    let j = null;
    try { j = JSON.parse(texto); } catch (_) { /* não era JSON */ }
    const url = j && (j.downloadUrl || j.DownloadUrl || j.url);
    if (seguiu || !url || !/^https:\/\/[\w.-]+\.sieg\.com\//.test(String(url))) throw new Error(SEM_NADA + ' (' + texto.slice(0, 120) + ')');
    const t1 = Date.now();
    const z = await buscar(String(url), { headers: { Cookie: cookie, Referer: APP + '/' }, signal: sinal ? AbortSignal.any([sinal, AbortSignal.timeout(10 * 60000)]) : AbortSignal.timeout(10 * 60000) });
    const zip = await zipDaResposta(z, cookie, sinal, buscar, true, tempos);
    if (tempos) { tempos.baixou = (Date.now() - t1) / 1000; tempos.bytes = zip ? zip.length : 0; }   // o .zip vindo do endereço de download
    return zip;
  }
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50) return buf;
  if (/html/i.test(tipo) && /login/i.test(buf.subarray(0, 4000).toString('utf8'))) throw new Error(SEM_LOGIN);
  throw new Error(SEM_NADA + ' (' + (tipo || 'sem tipo') + ', ' + buf.length + ' bytes)');
}

// o ritmo do portal (08/10/2026: de 10 a 25 XMLs por segundo, mais uns 2 s para começar): só para a barra andar
const XMLS_POR_SEGUNDO = 12;

/**
 * Todos os XMLs do mês pelo portal, no mesmo formato do xmlsDoMes da API: { arquivos, resumo, contagem, doDrive }. A nota
 * é emitida quando o emitente é o cliente; o resto é recebida.
 *
 * Os tipos de nota baixam AO MESMO TEMPO (08/10/2026: "tá demorando em média 3 minutos, queria que demorasse 1"): o tempo
 * é o do maior .zip, não a soma. reaproveitar (opcional) é a conferência com o Drive, que roda junto: quando ela diz que
 * um tipo não mudou desde o último download ({ tipos, xmls }), o download dele é cancelado e entram os XMLs do Drive.
 *
 * aoAndar(texto, fracao): fracao vai de 0 a 1 ao longo do download. Cada tipo pesa o que a contagem espera dele
 * (esperado: { 'NF-e': 300 … }); enquanto o .zip não chega, a parte dele anda sozinha devagarinho, sem chegar ao fim.
 */
async function xmlsPeloPortal(doc, competencia, aoAndar, lerZip, soTipos, esperado, reaproveitar, opcoes) {
  doc = soDigitos(doc);
  // opcoes (para os testes): cookies e zipDoPeriodo no lugar dos de verdade, e as esperas entre as tentativas
  const cookiesDoPortal_ = (opcoes && opcoes.cookies) || cookiesDoPortal;
  const zipDoPeriodo_ = (opcoes && opcoes.zipDoPeriodo) || zipDoPeriodo;
  const ESPERAS = (opcoes && opcoes.esperas) || [5000, 15000, 30000];
  const andar = (t, f) => (aoAndar ? aoAndar(t, Math.max(0, Math.min(1, f))) : undefined);
  const arquivos = new Map();
  const resumo = { emitidas: [], recebidas: [] };
  const contagem = { emitidas: { NFe: 0, NFCe: 0, CTe: 0, NFSe: 0, CFe: 0 }, recebidas: { NFe: 0, NFCe: 0, CTe: 0, NFSe: 0, CFe: 0 } };
  const canceladas = new Set();
  const juntar = xmls => {
    // o pedido do portal traz o CT-e em que o CNPJ aparece em qualquer papel: ficam só os do tomador e os emitidos por ele
    for (const x of sx.cteQueEntram(doc, xmls)) {
      arquivos.set(sx.nomeDoArquivo(x), x);
      const r = sx.resumoDaNota(x);
      if (!r) continue;
      if (r.cancela) { canceladas.add(r.cancela); continue; }
      const grupo = soDigitos(r.emitente && r.emitente.doc) === doc ? 'emitidas' : 'recebidas';
      resumo[grupo].push(r);
      const chave = r.tipo.replace('-', '');
      if (chave in contagem[grupo]) contagem[grupo][chave]++;
    }
  };
  const tipos = TIPOS.filter(([nome]) => !soTipos || soTipos.includes(nome));
  await andar('Entrando no portal do SIEG', 0);
  const tSessao = Date.now();
  let cookie = await cookiesDoPortal_();
  if ((Date.now() - tSessao) / 1000 >= 5) registrar('SIEG portal: a sessão do portal levou', duracao((Date.now() - tSessao) / 1000), '(abrindo o Chrome do perfil)');
  // o peso de cada tipo: as notas esperadas (com os eventos, uns 20% a mais) e um mínimo (o pedido sem nota leva ~1 s)
  const peso = nome => Math.max(3, ((esperado && esperado[nome]) || 0) * 1.2);
  const total = tipos.reduce((t, [nome]) => t + peso(nome), 0) || 1;
  const andamento = new Map(tipos.map(([nome]) => [nome, 0]));
  // os tipos que terminaram, bem ou mal (16/12/2026: o tipo que falhava contava como baixado e a barra pulava para 70%)
  const encerrados = new Set();
  const inicio = Date.now();
  const somar = () => [...andamento].reduce((t, [nome, f]) => t + peso(nome) * f, 0) / total;
  const faltando = () => tipos.filter(([nome]) => !encerrados.has(nome)).map(([nome]) => nome);
  const texto = () => {
    const f = faltando();
    // o pedido demorando (16/12/2026: o 292 ficou 12 min com a barra parada): o tempo vai no texto, em passos de 30 s para o texto
    // (e a gravação no banco) não mudar a cada segundo
    const demora = Math.floor((Date.now() - inicio) / 30000) * 30;
    return f.length ? 'Baixando ' + f.join(', ') + ' do portal' + (arquivos.size ? ' (' + arquivos.size + ' XMLs até agora)' : '') + (demora >= 60 ? ' · o portal do SIEG está demorando: há ' + duracao(demora) : '') : 'Baixados ' + arquivos.size + ' XMLs';
  };
  // a barra anda enquanto o portal monta os .zip: 1 − e^(−t/T) por tipo, nunca chega ao fim antes da hora
  const relogio = setInterval(() => {
    const s = (Date.now() - inicio) / 1000;
    for (const [nome] of tipos) if (!encerrados.has(nome)) andamento.set(nome, Math.min(0.95, 1 - Math.exp(-s / (2 + peso(nome) / XMLS_POR_SEGUNDO))));
    andar(texto(), somar());
    // (16/12/2026: o 292 ficou 12 min na barra parada e o log não dizia nada) um aviso por marco para cada tipo que segue baixando
    for (const [nome] of tipos) {
      const marco = marcosS.filter(m => s >= m && !avisados.has(nome + m)).pop();
      if (marco != null && !encerrados.has(nome)) { avisados.add(nome + marco); registrar('SIEG portal:', nome, competencia, 'ainda baixando há', duracao(s)); }
    }
  }, 1000);
  const avisados = new Set();
  const marcosS = (opcoes && opcoes.marcosS) || MARCOS_S;   // (opcoes.marcosS e lentoS: para os testes)
  const lentoS = (opcoes && opcoes.lentoS != null) ? opcoes.lentoS : LENTO_S;
  const temposDosTipos = new Map();   // nome -> { seg, qtd, montou, baixou, bytes, erro }
  const cancelar = new Map(tipos.map(([nome]) => [nome, new AbortController()]));
  const doDrive = new Set();
  let xmlsDoDrive = [];
  // a conferência com o Drive, junto com os downloads: o tipo que não mudou para de baixar
  if (reaproveitar) reaproveitar.then(r => {
    for (const t of (r && r.tipos) || []) if (cancelar.has(t) && andamento.get(t) < 1) { doDrive.add(t); cancelar.get(t).abort(); }
    xmlsDoDrive = ((r && r.xmls) || []).filter(x => doDrive.has(sx.tipoDeNota(x)));
  }).catch(() => {});
  // os tipos que o portal não deu (01/12/2026, a 450 de 11/2026: "as notas de serviço do SIEG não vieram"): antes, um tipo com
  // erro derrubava o portal inteiro e o mês todo ia pela API, que não entrega a NFS-e recebida (a 450 contou 2 e baixou 0; a
  // 474, 3 e 0). Agora o que o portal trouxe fica e só os tipos que falharam vão pela API (o sieg.js)
  const falhas = new Map();
  try {
    const baixar = async ([nome, tipo]) => {
      const sinal = cancelar.get(nome).signal;
      const tempos = {};
      const tTipo = Date.now();
      let qtd = 0;
      try {
        let zip;
        const usada = cookie;
        // um tropeço de rede ("fetch failed", sem resposta do portal) tenta de novo antes de cair na API, que leva minutos
        // (03/11/2026: no NILMA-SERVER, o 183 falhou uma vez em 33 s e foi pela API; o mesmo mês, refeito, deu em 8 s)
        // 04/11/2026: à tarde o servidor deu "Connect Timeout" (10 s para conectar em app.sieg.com) várias vezes, e cada
        // queda na API custou ~14 min (4.413 XMLs da 66 para achar 35 novos). Agora são até 3 novas tentativas, com 5, 15
        // e 30 s de folga, antes de desistir do portal. Desde 01/12/2026 também o portal fora do ar por instantes (5xx) e a
        // resposta sem o .zip
        const deNovo = err => (err instanceof TypeError && /fetch failed/i.test(err.message)) || /respondeu 5\d\d/.test(err.message) || err.message.startsWith(SEM_NADA);
        const doPortal = async c => {
          for (const espera of ESPERAS) {
            try { return await zipDoPeriodo_(c, doc, tipo, competencia, sinal, tempos); }
            catch (err) {
              if (sinal.aborted || !deNovo(err)) throw err;
              await new Promise(r => setTimeout(r, espera));
            }
          }
          return zipDoPeriodo_(c, doc, tipo, competencia, sinal, tempos);
        };
        try { zip = await doPortal(usada); }
        catch (err) {
          if (sinal.aborted) return;
          // a sessão guardada venceu: pega a do perfil (o Chrome) e tenta uma vez mais
          if (!err.message.startsWith(SEM_LOGIN)) throw err;
          cookie = await cookiesDoPortal_(true, usada);
          try { zip = await doPortal(cookie); }
          catch (err2) {
            if (!err2.message.startsWith(SEM_LOGIN)) throw err2;
            // a sessão acabou de sair do perfil e o download recusou: o login do perfil não vale para o download
            throw new Error(SEM_LOGIN + ' (renovei a sessão pelo perfil e o portal recusou o download mesmo assim: entre de novo com "node sieg-portal.js entrar" no servidor)');
          }
        }
        if (zip && !doDrive.has(nome)) { const xs = lerZip(zip); qtd = xs.length; juntar(xs); }
      } catch (err) { if (!sinal.aborted) falhas.set(nome, err); }
      finally {
        encerrados.add(nome);
        if (!falhas.has(nome)) andamento.set(nome, 1);
        andar(texto(), somar());
        const seg = (Date.now() - tTipo) / 1000;
        temposDosTipos.set(nome, { seg, qtd, ...tempos, erro: falhas.has(nome) ? String((falhas.get(nome) && falhas.get(nome).message) || falhas.get(nome)).slice(0, 100) : '', cancelado: sinal.aborted });
      }
    };
    // sem esperar a conferência (31/10/2026: "Quero que melhore a velocidade do sieg"): ela só serve enquanto algum tipo
    // ainda baixa (cancela o download dele e põe os XMLs do Drive no lugar, tudo no mesmo instante, antes de o download
    // cancelado terminar). Com todos os tipos baixados ela não tem o que fazer, e esperar por ela era esperar a contagem
    // da API (2 s num dia bom; em 31/10 às 6:31, 2 minutos sem resposta)
    await Promise.all(tipos.map(baixar));
  } finally { clearInterval(relogio); }
  // o tempo de cada tipo no log (16/12/2026): só o lento (>= LENTO_S) ou o que falhou; os rápidos da madrugada ficam de fora
  const duracaoTotal = (Date.now() - inicio) / 1000;
  const linhas = [...temposDosTipos].filter(([, t]) => (t.seg >= lentoS || t.erro) && !t.cancelado).map(([nome, t]) => nome + ': ' + duracao(t.seg) +
    (t.montou != null ? ' (o portal montou o .zip em ' + duracao(t.montou) + (t.baixou != null ? ', baixar levou ' + duracao(t.baixou) + (t.bytes ? ', ' + Math.max(1, Math.round(t.bytes / 1024)) + ' KB' : '') : '') + ')' : '') +
    (t.erro ? ' - FALHOU: ' + t.erro : t.qtd ? ' - ' + t.qtd + ' XMLs' : ''));
  if (linhas.length || duracaoTotal >= (opcoes && opcoes.totalS != null ? opcoes.totalS : 30)) registrar('SIEG portal:', competencia, 'em', duracao(duracaoTotal) + (linhas.length ? ' | ' + linhas.join(' | ') : ''));
  // nenhum tipo deu: o portal não serve (sem login, 404 do cliente...) e o erro sobe, como antes (o sieg.js vai pela API)
  if (falhas.size && falhas.size === tipos.length) throw falhas.values().next().value;
  if (xmlsDoDrive.length) juntar(xmlsDoDrive);
  await andar('Baixados ' + arquivos.size + ' XMLs', 1);
  sx.marcarCanceladas(resumo, canceladas);
  return {
    arquivos: [...arquivos].map(([nome, xml]) => ({ nome, xml })), resumo, contagem, doDrive: xmlsDoDrive.length, tiposDoDrive: [...doDrive],
    tiposQueFalharam: [...falhas.keys()], falhasDoPortal: [...falhas].map(([nome, err]) => nome + ': ' + String((err && err.message) || err).slice(0, 120)),
  };
}

/**
 * O que entrou no SIEG de `de` até `ate` ('aaaa-mm-dd'), de qualquer mês de emissão (28/12/2026: "era pra puxar pelo drive e pegar o
 * que nao tem la do sieg"): os XMLs, sem filtrar. Qualquer tipo que falhe é erro: quem chama fica com o download do mês todo. O
 * cancelamento de uma nota antiga não vem aqui (o portal junta o evento à entrada da nota): ele vem no do mês todo.
 */
async function xmlsQueEntraram(doc, competencia, entrada, lerZip, soTipos, opcoes) {
  doc = soDigitos(doc);
  const buscar = (opcoes && opcoes.zipDoPeriodo) || zipDoPeriodo;
  const cookie = await ((opcoes && opcoes.cookies) || cookiesDoPortal)();
  const zips = await Promise.all(TIPOS.filter(([nome]) => !soTipos || soTipos.includes(nome)).map(([, tipo]) => buscar(cookie, doc, tipo, competencia, null, null, entrada)));
  return zips.filter(Boolean).flatMap(z => lerZip(z));
}

/**
 * Só as notas destas chaves, pelo "baixar por chaves" do portal (o que a pessoa fez na gravação, 08/10/2026): para o .zip das
 * notas que faltam no Alterdata. Agrupa pelo modelo da chave (55 NF-e, 65 NFC-e, 57 CT-e) e pede de 500 em 500.
 */
async function xmlsPorChaves(doc, chaves, lerZip) {
  doc = soDigitos(doc);
  const id = EMPRESA + '-' + doc;
  const MODELO = { 55: 10, 65: 30, 57: 20, 67: 20, 59: 40 };
  const grupos = new Map();
  for (const ch of chaves) {
    const tipo = MODELO[String(ch).slice(20, 22)];
    if (!tipo) continue;
    if (!grupos.has(tipo)) grupos.set(tipo, []);
    grupos.get(tipo).push(String(ch));
  }
  const xmls = [];
  let cookie = await cookiesDoPortal();
  for (const [tipo, lista] of grupos) {
    for (let i = 0; i < lista.length; i += 500) {
      const pedir = () => fetch(APP + '/api/v1/client-details/docs-fiscals/' + encodeURIComponent(id) + '/xmls/download/access-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: APP, Referer: APP + '/detalhes-do-cliente/docs-fiscais?id=' + id },
        body: JSON.stringify({ clientId: id, fiscalDocumentType: tipo, accessKeys: lista.slice(i, i + 500), fileType: 1 }),
        signal: AbortSignal.timeout(5 * 60000),
      });
      // (31/10/2026: o mesmo leitor do "baixar período", para quando o portal mandar o endereço do .zip aqui também)
      let buf;
      try { buf = await zipDaResposta(await pedir(), cookie); }
      catch (err) {
        // como antes: o que não é .zip fica de fora (o que faltar sai do .zip do Drive)
        if (err.message.startsWith(SEM_NADA)) continue;
        if (!err.message.startsWith(SEM_LOGIN)) throw err;
        cookie = await cookiesDoPortal(true, cookie);
        buf = await zipDaResposta(await pedir(), cookie);
      }
      if (buf) xmls.push(...lerZip(buf));
    }
  }
  return xmls;
}

/**
 * Os XMLs de qualquer origem (o .zip do Drive, os que o cliente mandou) no mesmo formato do download: { arquivos, resumo,
 * contagem }. Emitida = o emitente é o cliente; o resto, recebida. As canceladas vêm marcadas.
 */
function montarXmls(doc, xmls, opcoes) {
  doc = soDigitos(doc);
  // o CT-e segue a regra do tomador, menos nos XMLs que o cliente mandou (quem mandou escolheu)
  if (!(opcoes && opcoes.todosOsCte)) xmls = sx.cteQueEntram(doc, xmls);
  const arquivos = new Map();
  const resumo = { emitidas: [], recebidas: [] };
  const contagem = { emitidas: { NFe: 0, NFCe: 0, CTe: 0, NFSe: 0, CFe: 0 }, recebidas: { NFe: 0, NFCe: 0, CTe: 0, NFSe: 0, CFe: 0 } };
  const canceladas = new Set();
  for (const x of xmls) {
    const nome = sx.nomeDoArquivo(x);
    if (arquivos.has(nome)) continue;
    arquivos.set(nome, x);
    const r = sx.resumoDaNota(x);
    if (!r) continue;
    if (r.cancela) { canceladas.add(r.cancela); continue; }
    const grupo = soDigitos(r.emitente && r.emitente.doc) === doc ? 'emitidas' : 'recebidas';
    resumo[grupo].push(r);
    const chave = r.tipo.replace('-', '');
    if (chave in contagem[grupo]) contagem[grupo][chave]++;
  }
  sx.marcarCanceladas(resumo, canceladas);
  return { arquivos: [...arquivos].map(([nome, xml]) => ({ nome, xml })), resumo, contagem };
}

/**
 * Dos XMLs que o cliente mandou, só os dele (08/10/2026: "importar os XMLs que os clientes mandam"): a nota em que ele é o
 * emitente, o destinatário ou o tomador, e o evento (cancelamento) de uma dessas notas ou com o CNPJ dele na chave.
 */
function soDoCliente(doc, xmls) {
  doc = soDigitos(doc);
  const notas = [];
  const eventos = [];
  const chaves = new Set();
  for (const x of xmls) {
    if (!sx.tipoDoXml(x)) continue;
    const r = sx.resumoDaNota(x);
    if (r && r.cancela) { eventos.push([x, r.cancela]); continue; }
    if (!r) { eventos.push([x, ((/<(?:\w+:)?ch(?:NFe|CTe)>(\d{6}[A-Z\d]{12}\d{26})</.exec(x)) || [])[1] || '']); continue; }
    const dele = [r.emitente, r.destinatario].some(p => p && soDigitos(p.doc) === doc);
    if (!dele) continue;
    notas.push(x);
    if (sx.idParaCancelamento(r)) chaves.add(sx.idParaCancelamento(r));
  }
  // (11/11/2026) o cancelamento da NFS-e nacional vem como "NFSE:<prestador>:<número>": o do cliente tem o documento dele
  const deles = eventos.filter(([, chave]) => chave && (chaves.has(chave) || chave.slice(6, 20) === doc || chave.startsWith('NFSE:' + doc.replace(/^0+/, '') + ':'))).map(([x]) => x);
  return [...notas, ...deles];
}

/** node sieg-portal.js entrar: abre o Chrome do robô, visível, para a pessoa entrar no SIEG (a sessão fica no perfil). */
async function entrar() {
  fs.mkdirSync(PERFIL, { recursive: true });
  const puppeteer = require('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: false, userDataDir: PERFIL, defaultViewport: null, ignoreDefaultArgs: ['--enable-automation'], args: ['--start-maximized', '--lang=pt-BR'] });
  const [pg] = await browser.pages();
  // o app (e não só o hub): é nele que a sessão do robô é lida; o SIEG leva ao login e volta para a lista de clientes
  await pg.goto(APP, { waitUntil: 'domcontentloaded' });
  console.log('Entre com o login do SIEG na janela. Espere aqui a mensagem LOGADO antes de fechar.');
  // (16/12/2026: o login feito aqui não ficava valendo para o robô) a cada 3 s, confere se o app já aceita a sessão; aceitou,
  // grava a sessão no disco na hora (o robô lê dali), sem depender do que o Chrome guarda ao fechar
  let guardou = false, ocupado = false, vezesNoApp = 0;
  const relogio = setInterval(async () => {
    if (guardou || ocupado) return;
    ocupado = true;
    try {
      const aberta = (await browser.pages()).find(x => x.url().startsWith(APP));
      if (!aberta) return;
      const cookies = await aberta.cookies(APP);
      // duas olhadas seguidas (6 s) no app, sem ir ao login: o app abre antes de mandar ao login quando não há sessão
      if (motivoDoAppSemLogin({ url: aberta.url(), cookies: cookies.length })) { vezesNoApp = 0; return; }
      if (++vezesNoApp < 2) return;
      fs.writeFileSync(SESSAO, cookies.map(c => c.name + '=' + c.value).join('; '));
      guardou = true;
      console.log('LOGADO: a sessão do portal foi guardada para o robô (' + SESSAO + '). Pode fechar a janela.');
    } catch (_) { /* a página ainda carregando: tenta de novo */ } finally { ocupado = false; }
  }, 3000);
  await new Promise(r => browser.on('disconnected', r));
  clearInterval(relogio);
  if (!guardou) console.log('A janela fechou antes de o login valer no app do SIEG. Rode de novo e espere a mensagem LOGADO.');
}

/**
 * node sieg-portal.js testar (16/12/2026: "já ta logado e ta acusando de estar pedindo login"): diz na hora se o perfil do robô
 * está logado no SIEG, sem baixar nada e sem esperar a contagem da madrugada. Mostra o perfil, o Chrome e a sessão guardada;
 * abre o perfil escondido (como o robô) e confere se o portal aceita. A sessão boa fica guardada, como no robô.
 */
async function testar() {
  const existe = p => fs.existsSync(p);
  console.log('Perfil do robô:', PERFIL, existe(PERFIL) ? '(existe)' : '(NÃO existe: rode "node sieg-portal.js entrar" neste PC)');
  console.log('Chrome:', CHROME, existe(CHROME) ? '(existe)' : '(NÃO existe: defina SIEG_CHROME com o caminho do chrome.exe)');
  try { console.log('Sessão guardada em:', fs.statSync(SESSAO).mtime.toLocaleString('pt-BR')); } catch (_) { console.log('Sessão guardada: nenhuma'); }
  if (!existe(PERFIL) || !existe(CHROME)) return false;
  try {
    const cookies = await abrirSessao();
    console.log('LOGADO: o portal do SIEG aceitou a sessão do perfil (' + cookies.split('; ').length + ' cookies). O robô vai usar o portal.');
    return true;
  } catch (e) {
    console.log('NÃO LOGADO: ' + e.message);
    console.log('Feche todas as janelas do Chrome e rode de novo. Se continuar, entre de novo com "node sieg-portal.js entrar", com o mesmo usuário do Windows e a mesma NADS_LOCAL do robô.');
    return false;
  }
}

if (require.main === module && process.argv[2] === 'entrar') entrar().catch(e => { console.error(e.message); process.exit(1); });
if (require.main === module && process.argv[2] === 'testar') testar().then(ok => process.exit(ok ? 0 : 1)).catch(e => { console.error(e.message); process.exit(1); });

module.exports = { motivoDoPerfilSemLogin, motivoDoAppSemLogin, cookiesDoPortal, xmlsPeloPortal, xmlsQueEntraram, xmlsPorChaves, montarXmls, soDoCliente, zipDaResposta, SEM_LOGIN, SEM_NADA, PERFIL };
