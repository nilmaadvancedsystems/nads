'use strict';
// Os pagamentos da Receita Federal (DAS, DARF) pelo robô do PC, sem o Claude (03/12/2026, o Vitor: "o robô do DAS sem depender
// do Claude ... pega o que você aprendeu, ensina para esse robô"). O caminho que ele ensinou (a gravação "PUXAR GUIA DO DAS"):
// servicos.receitafederal.gov.br › Entrar com GovBR › Seu certificado digital (o certificado da NILMA CONTABILIDADE, que o Chrome
// do PC escolhe sozinho) › o CNPJ da empresa e o perfil Procurador › Representar › Meus Pagamentos, com o período de ARRECADAÇÃO
// um mês depois da competência (o Simples é pago no mês seguinte).
//
// A lista vem do mesmo pedido de dados que a página faz (api/v1/documento-arrecadacao), feito de dentro da página logada: a data
// de arrecadação, o código (3333 Simples, 1410 DCTF-Web...), o período de apuração, o valor, o número do documento e o banco.
// Um Chrome só do robô (o perfil NADS_LOCAL\robo\receita-chrome, com a porta de controle), como o do FGTS. Nunca digita senha nem
// resolve "não sou um robô": com o desafio na tela, para e diz.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { ROBO } = require('./pastas-locais');

const CHROME = process.env.RECEITA_CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PERFIL = path.join(ROBO, 'receita-chrome');
const PORTA = Number(process.env.RECEITA_PORTA || 9336);
const SERVICO = 'https://servicos.receitafederal.gov.br/servico/pagamentos';
const LOGIN = 'https://servicos.receitafederal.gov.br/login/?redirectUrl=' + SERVICO;
const ESCRITORIO = process.env.RECEITA_ESCRITORIO || '27.872.981/0001-13';   // a Nilma Contabilidade, o procurador
const dormir = ms => new Promise(r => setTimeout(r, ms));
const { limparDocumento, ehCnpj } = require('./gerado/documento');
const digitos = s => limparDocumento(s || '');   // só é usada em CNPJ; com letras fica inteiro
const cnpjFormatado = c => { const d = digitos(c).padStart(14, '0'); return d.slice(0, 2) + '.' + d.slice(2, 5) + '.' + d.slice(5, 8) + '/' + d.slice(8, 12) + '-' + d.slice(12); };

function chromeNoAr() {
  return new Promise(resolve => {
    const req = http.get({ host: '127.0.0.1', port: PORTA, path: '/json/version', timeout: 2000 }, r => { r.resume(); resolve(r.statusCode === 200); });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

// o perfil do Chrome do Vitor (03/12/2026: o Chrome do robô começando do zero levava o "não sou um robô" do gov.br; com a cópia
// do perfil de sempre, os cookies vêm juntos e o gov.br reconhece o navegador, como no robô do FGTS). O Chrome não deixa ligar a
// porta de controle no perfil de sempre: o robô abre uma cópia, refeita a cada vez que o Chrome do robô abre. Sem os caches.
const PERFIS = process.env.RECEITA_PERFIL_ORIGEM || path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'User Data');
function perfilDoVitor() {
  if (process.env.RECEITA_PERFIL_NOME) return process.env.RECEITA_PERFIL_NOME;
  try {
    const cache = JSON.parse(fs.readFileSync(path.join(PERFIS, 'Local State'), 'utf8')).profile.info_cache || {};
    const achou = Object.entries(cache).find(([, v]) => /vitor\s*dias/i.test(String(v.name || '') + ' ' + String(v.gaia_name || '')));
    if (achou) return achou[0];
  } catch (_) { /* sem o Local State: o Default */ }
  return 'Default';
}
function copiarPerfil(log) {
  const nome = perfilDoVitor();
  if (!fs.existsSync(path.join(PERFIS, nome))) { log('Receita: sem o perfil ' + nome + ' do Chrome; abrindo o perfil do robô'); return; }
  try { fs.copyFileSync(path.join(PERFIS, 'Local State'), path.join(PERFIL, 'Local State')); } catch (err) { log('Receita: não copiei o Local State:', err.message); }
  const r = require('child_process').spawnSync('robocopy', [path.join(PERFIS, nome), path.join(PERFIL, 'Default'), '/MIR', '/R:1', '/W:1', '/NFL', '/NDL', '/NJH', '/NJS', '/NP',
    '/XD', 'Cache', 'Code Cache', 'GPUCache', 'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'CacheStorage', 'ScriptCache', 'Service Worker', 'File System', 'IndexedDB', 'blob_storage', 'Extensions'], { windowsHide: true, encoding: 'utf8' });
  log('Receita: perfil ' + nome + ' do Chrome copiado' + (r.status >= 8 ? ' (com arquivos presos)' : ''));
}

/** Liga no Chrome do robô (abre se estiver fechado). Devolve { browser, page }. */
async function ligarNoChrome(log = () => {}) {
  if (!fs.existsSync(CHROME)) throw new Error('falta o Chrome em ' + CHROME);
  fs.mkdirSync(PERFIL, { recursive: true });
  // a regra do Chrome que escolhe o certificado da Nilma sozinho no gov.br (03/12/2026, o Vitor: "pode configurar"; sem ela, o
  // Chrome do robô parava na janela de escolher o certificado). Só acrescenta; nunca apaga nem troca as outras regras.
  let regra = '';
  try { regra = require('./chrome-certificado').garantirRegra('https://[*.]acesso.gov.br', 'acesso.gov.br'); log('Receita:', regra); } catch (err) { log('Receita: a regra do certificado não foi gravada:', err.message); }
  // a regra nova só vale com o Chrome aberto de novo
  if (/gravada/.test(regra) && (await chromeNoAr())) {
    try { const b = await require('puppeteer-core').connect({ browserURL: 'http://127.0.0.1:' + PORTA }); await b.close(); } catch (_) { /* segue */ }
    for (let i = 0; i < 10 && (await chromeNoAr()); i++) await dormir(500);
  }
  if (!(await chromeNoAr())) {
    copiarPerfil(log);
    log('Receita: abrindo o Chrome do robô');
    spawn(CHROME, ['--remote-debugging-port=' + PORTA, '--user-data-dir=' + PERFIL, '--no-first-run', '--no-default-browser-check', '--lang=pt-BR', LOGIN],
      { detached: true, stdio: 'ignore', windowsHide: false }).unref();
    for (let i = 0; i < 30 && !(await chromeNoAr()); i++) await dormir(1000);
    if (!(await chromeNoAr())) throw new Error('o Chrome do robô não abriu a porta de controle');
  }
  const puppeteer = require('puppeteer-core');
  const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:' + PORTA, defaultViewport: null });
  const abas = await browser.pages();
  const page = abas.find(p => /receitafederal|acesso\.gov\.br/.test(p.url())) || abas[0] || await browser.newPage();
  return { browser, page };
}

// a página da Receita monta os botões dentro de componentes com "shadow DOM" (03/12/2026: o querySelectorAll comum não achava o
// "Entrar com GovBR" nem o botão da conta). Esta busca entra neles; vai como texto para dentro de cada page.evaluate.
const FUNDO = `function fundo(sel) { const out = []; const ver = raiz => { raiz.querySelectorAll(sel).forEach(e => out.push(e)); raiz.querySelectorAll('*').forEach(e => { if (e.shadowRoot) ver(e.shadowRoot); }); }; ver(document); return out; }
function visivel(e) { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; }
function rotulo(e) { return ((e.innerText || e.textContent || e.value || e.getAttribute('aria-label') || '') + '').replace(/\\s+/g, ' ').trim(); }`;
const avaliar = (page, corpo, ...args) => page.evaluate(new Function('args', FUNDO + '\n' + corpo), args).catch(() => null);

const texto = page => page.evaluate(() => (document.body ? document.body.innerText : '')).catch(() => '');

async function clicarTexto(page, re, textoExato) {
  // o seletor de texto do puppeteer, que atravessa os componentes da página (03/12/2026: o "Entrar com GovBR" da Receita não
  // aparecia nem na busca pelos componentes)
  if (textoExato) {
    try { await page.locator('::-p-text(' + textoExato + ')').setTimeout(4000).click(); return true; } catch (_) { /* tenta pela busca */ }
  }
  return !!(await avaliar(page, `const re = new RegExp(args[0], 'i');
    const el = fundo('button, a, [role=button], input[type=submit]').find(e => visivel(e) && re.test(rotulo(e)));
    if (!el) return false;
    el.click();
    return true;`, re.source));
}

/** O desafio "não sou um robô" na tela (o site carrega um invisível sempre; só conta o que aparece de verdade, dentro da janela).
 * 03/12/2026: ele aparece também na página de login da Receita, depois do "Entrar com GovBR", e não só no gov.br. */
// O quadro do captcha fica dentro dos componentes da página (shadow DOM): a busca entra neles, e a visibilidade sobe pelos pais
// atravessando os componentes.
const captchaNaBusca = async page => !!(await avaliar(page, `return fundo('iframe').some(f => {
    if (!/hcaptcha|recaptcha/i.test(f.src || '')) return false;
    const r = f.getBoundingClientRect();
    if (r.width < 250 || r.height < 60 || r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false;
    for (let e = f; e && e.nodeType === 1; e = e.parentElement || (e.getRootNode && e.getRootNode().host) || null) {
      const s = getComputedStyle(e);
      if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity || 1) < 0.1) return false;
    }
    return true;
  });`));

// a segunda olhada, pelos quadros que o Chrome conhece: o quadro do desafio, com caixa grande dentro da janela
async function captchaNosQuadros(page) {
  for (const fr of page.frames()) {
    if (!/hcaptcha|recaptcha/i.test(fr.url()) || !/challenge|bframe/i.test(fr.url())) continue;
    try {
      const el = await fr.frameElement();
      const caixa = el && await el.boundingBox();
      if (caixa && caixa.width > 250 && caixa.height > 60 && caixa.y + caixa.height > 0 && await el.isIntersectingViewport()) return true;
    } catch (_) { /* segue */ }
  }
  return false;
}
const temCaptcha = async page => (await captchaNaBusca(page)) || (await captchaNosQuadros(page));

/** Logado no serviço: a página de pagamentos mostra no alto um CNPJ (o do escritório ou o representado) e não o "Entrar com
 * gov.br" (03/12/2026: o pedido de sessão responde OK mesmo sem login). */
async function logado(page) {
  if (!/servicos\.receitafederal\.gov\.br\/servico\/pagamentos/.test(page.url())) return false;
  // o botão da conta com o CNPJ, no alto (03/12/2026: a página logada também tem um "Entrar com gov.br" escondido fora da tela;
  // ele não diz nada)
  return !!(await avaliar(page, `return fundo('button').some(e => {
    if (!visivel(e) || !/[A-Z\\d]{2}\\.[A-Z\\d]{3}\\.[A-Z\\d]{3}\\/[A-Z\\d]{4}-\\d{2}/.test(rotulo(e))) return false;
    const r = e.getBoundingClientRect();
    return r.top < 200 && r.bottom > 0;
  });`));
}

/** A aba do Chrome do robô que já está logada em Meus Pagamentos (03/12/2026: depois do "não sou um robô", o login terminou
 * noutra aba, e a do robô ficou parada no /login/ em branco). */
async function abaLogada(page) {
  let abas = [];
  try { abas = await page.browser().pages(); } catch (_) { return null; }
  for (const aba of abas) if (await logado(aba)) return aba;
  return null;
}

/** Entra com o certificado (o Chrome escolhe o da Nilma). Devolve { estado: '' (logado) | 'captcha' | 'login', page } (a aba logada). */
async function garantirLogin(page, passo) {
  const r = await entrar(page, passo);
  if (!r.estado) { try { await r.page.bringToFront(); } catch (_) { /* segue */ } }
  return r;
}
async function entrar(page, passo) {
  const pronto = async () => { const aba = await abaLogada(page); return aba ? { estado: '', page: aba } : null; };
  let ok = await pronto();
  if (ok) return ok;
  await page.goto(LOGIN, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 8 && !(await logado(page)); i++) {
    if (/receitafederal\.gov\.br\/login/.test(page.url()) && /Entrar com gov/i.test(await texto(page))) break;
    await dormir(1000);
  }
  if ((ok = await pronto())) return ok;
  passo('entrando no gov.br com o certificado da Nilma');
  // com o "não sou um robô" na tela, o robô não resolve: traz a janela para a frente e espera o Vitor resolver nela (até 4 min)
  const ESPERA_CAPTCHA = 4 * 60000;
  let ate = Date.now() + 90000, esperando = false, clicouGov = 0, clicouCert = 0;
  while (Date.now() < ate) {
    if ((ok = await pronto())) return ok;
    if (await temCaptcha(page)) {
      if (!esperando) {
        esperando = true;
        ate = Date.now() + ESPERA_CAPTCHA;
        try { await page.bringToFront(); } catch (_) { /* segue */ }
        passo('esperando a verificação "não sou um robô" ser resolvida na janela do Chrome do robô no PC (o robô não resolve)');
      }
      await dormir(2000);
      continue;
    }
    if (esperando) { esperando = false; ate = Date.now() + 90000; passo('verificação resolvida; continuando a entrada'); }
    const url = page.url();
    // clica de novo se a página não mudou em 20 s
    if (/acesso\.gov\.br/.test(url) && Date.now() - clicouCert > 20000) { if (await clicarTexto(page, /^Seu certificado digital$/, 'Seu certificado digital')) clicouCert = Date.now(); }
    else if (/receitafederal\.gov\.br\/login/.test(url) && Date.now() - clicouGov > 20000) { if (await clicarTexto(page, /Entrar com gov\.?br/, 'Entrar com GovBR')) clicouGov = Date.now(); }
    await dormir(2000);
  }
  if ((ok = await pronto())) return ok;
  return { estado: (await temCaptcha(page)) ? 'captcha' : 'login', page };
}

/** Já representa a empresa (o alto da página mostra o CNPJ dela e "Procurador")? */
async function representando(page, cnpj) {
  const t = await texto(page);
  return t.includes(cnpjFormatado(cnpj)) && /Procurador/i.test(t);
}

/** O CNPJ da empresa, o perfil Procurador e Representar (o caminho da gravação). */
async function representar(page, cnpj, passo) {
  if (await representando(page, cnpj)) { passo('já representando ' + cnpjFormatado(cnpj)); return; }
  passo('representando ' + cnpjFormatado(cnpj) + ' como procurador');
  // o botão da conta, no alto (mostra o CNPJ do escritório ou da empresa representada)
  const abriu = await avaliar(page, `const b = fundo('button').find(e => visivel(e) && /[A-Z\\d]{2}\\.[A-Z\\d]{3}\\.[A-Z\\d]{3}\\/[A-Z\\d]{4}-\\d{2}/.test(rotulo(e)) && e.getBoundingClientRect().top < 200);
    if (!b) return false;
    b.click();
    return true;`);
  if (!abriu) throw new Error('não achei o botão da conta no alto da página');
  await dormir(1500);
  // o campo do CNPJ: o foco nele e as teclas pelo teclado da página (o campo está dentro do componente)
  const focou = await avaliar(page, `const c = fundo('input').find(e => visivel(e) && /CPF ou CNPJ/i.test(e.placeholder || ''));
    if (!c) return false;
    c.focus(); c.select && c.select();
    return true;`);
  if (!focou) throw new Error('não achei o campo do CNPJ para representar');
  await page.keyboard.type(digitos(cnpj), { delay: 40 });
  const abriuPerfil = await avaliar(page, `const c = fundo('input').find(e => visivel(e) && /perfil de representa/i.test(e.placeholder || ''));
    if (!c) return false;
    c.focus(); c.click();
    return true;`);
  if (!abriuPerfil) throw new Error('não achei o campo do perfil');
  await dormir(900);
  const escolheu = await avaliar(page, `const op = fundo('li, [role=option], .br-item, div, span').find(e => visivel(e) && rotulo(e) === 'Procurador' && e.children.length < 3);
    if (!op) return false;
    op.click();
    return true;`);
  if (!escolheu) throw new Error('não achei o perfil Procurador na lista');
  await dormir(900);
  // o Representar do formulário: o que fica logo abaixo do campo do perfil (os de baixo são das representações recentes)
  const clicou = await avaliar(page, `const p = fundo('input').find(e => visivel(e) && /perfil de representa/i.test(e.placeholder || ''));
    const py = p ? p.getBoundingClientRect().bottom : 0;
    const bs = fundo('button').filter(b => visivel(b) && !b.disabled && /^Representar$/i.test(rotulo(b)) && b.getBoundingClientRect().top >= py - 5)
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    if (!bs.length) return false;
    bs[0].click();
    return true;`);
  if (!clicou) throw new Error('não achei o botão Representar');
  for (let i = 0; i < 15 && !(await representando(page, cnpj)); i++) {
    await dormir(1000);
  }
  if (!(await representando(page, cnpj))) throw new Error('a representação de ' + cnpjFormatado(cnpj) + ' não entrou');
  // fecha o painel da conta
  await page.keyboard.press('Escape').catch(() => {});
}

/** Os pagamentos do período de arrecadação (aaaa-mm-dd), todas as páginas, pelo pedido de dados da própria página. */
async function lerPagamentos(page, ini, fim) {
  await page.goto(SERVICO + '/#/consulta', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await dormir(2000);
  return page.evaluate(async (ini, fim) => {
    const todos = [];
    for (let p = 0; p < 50; p++) {
      const u = '/servico/pagamentos/api/v1/documento-arrecadacao?tn=K9&intervaloDataArrecadacao.dataInicial=' + ini + '&intervaloDataArrecadacao.dataFinal=' + fim
        + '&page=' + p + '&size=100&sort=pgtoDtArrecadacao%2Cdesc&sort=pgtoNr%2Casc';
      const r = await fetch(u, { credentials: 'include', headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error('a Receita respondeu ' + r.status + ' à lista de pagamentos');
      const j = await r.json();
      todos.push(...(j.content || []));
      if (j.last !== false || !(j.content || []).length) break;
    }
    return todos;
  }, ini, fim);
}

/**
 * Os pagamentos de uma empresa. cnpj; ini e fim do período de ARRECADAÇÃO (aaaa-mm-dd). Devolve { ok, pagamentos } ou
 * { ok: false, erro }. Cada pagamento: dataArrecadacao, codigo, descricao, periodoApuracao, valorTotal (principal, multa,
 * juros), numeroDocumento, tipo (DAS/DARF), banco.
 */
async function puxarPagamentos({ cnpj, ini, fim }, passo = () => {}, log = () => {}) {
  if (!ehCnpj(digitos(cnpj))) return { ok: false, erro: 'CNPJ inválido: ' + cnpj };
  let page;
  try { ({ page } = await ligarNoChrome(log)); } catch (err) { return { ok: false, erro: 'o Chrome do robô não abriu: ' + err.message }; }
  try {
    const entrada = await garantirLogin(page, passo);
    const l = entrada.estado;
    page = entrada.page;
    if (l === 'captcha') {
      // a janela do Chrome do robô fica aberta na verificação (03/12/2026: o gov.br pede o "não sou um robô" no Chrome do robô
      // mesmo com a cópia do perfil): o Vitor resolve uma vez nela, e os pedidos seguintes usam a mesma sessão
      try { await page.bringToFront(); } catch (_) { /* segue */ }
      return { ok: false, captcha: true, erro: 'a Receita pediu a verificação "não sou um robô" e ninguém resolveu em 4 min (o robô não resolve). Resolva na janela do Chrome do robô no PC (ela ficou aberta) e peça de novo: a sessão vale para os próximos pedidos' };
    }
    if (l === 'login') {
      const onde = page.url().replace(/[?#].*$/, '');
      const visto = await page.evaluate(() => {
        const botoes = [...document.querySelectorAll('button')].filter(e => e.offsetParent !== null).slice(0, 8).map(e => { const r = e.getBoundingClientRect(); return (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40) + '@' + Math.round(r.top); });
        return (document.body ? document.body.innerText : '').replace(/\s+/g, ' ').slice(0, 160) + ' | botões: ' + botoes.join(' ; ');
      }).catch(() => '');
      let foto = null;
      try { foto = await page.screenshot({ type: 'png' }); } catch (_) { /* sem foto */ }
      return { ok: false, foto, erro: 'não consegui entrar no gov.br com o certificado (na página ' + onde + ': ' + visto + ')' };
    }
    await representar(page, cnpj, passo);
    passo('pagamentos com arrecadação de ' + ini.split('-').reverse().join('/') + ' a ' + fim.split('-').reverse().join('/'));
    const brutos = await lerPagamentos(page, ini, fim);
    // a trava: todos os pagamentos têm de ser da empresa pedida
    const outro = brutos.find(b => digitos(b.contribuinteNi) !== digitos(cnpj));
    if (outro) return { ok: false, erro: 'a lista veio com pagamento de outro contribuinte (' + outro.contribuinteNi + '): a representação não é a da empresa' };
    const pagamentos = brutos.map(b => ({
      dataArrecadacao: b.dataArrecadacao, dataVencimento: b.dataVencimento || '', periodoApuracao: b.periodoApuracao || '',
      codigo: String((b.receitaPrincipal || {}).codigo || ''), descricao: String((b.receitaPrincipal || {}).descricao || ''),
      tipo: b.tipoDocumento || '', numeroDocumento: String(b.numeroDocumento || ''), banco: String(b.nomeBanco || ''),
      valorPrincipal: Number(b.valorPrincipal || 0), valorMulta: Number(b.valorMulta || 0), valorJuros: Number(b.valorJuros || 0), valorTotal: Number(b.valorTotal || 0),
    }));
    passo(pagamentos.length + ' pagamento(s)');
    return { ok: true, pagamentos };
  } catch (err) {
    return { ok: false, erro: String(err.message || err).slice(0, 300) };
  }
}

module.exports = { puxarPagamentos, ligarNoChrome, garantirLogin, representar, lerPagamentos, cnpjFormatado, PORTA, PERFIL };
