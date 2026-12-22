// A CDT de Minas num navegador de verdade (22/12/2026): uma página local imita a tela "CDT emitida" e entrega o PDF de cada
// jeito que um portal costuma usar. Precisa do Chrome ou do Edge; sem nenhum, avisa e não testa. node teste-certidoes-cdt.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const R = require('./certidoes');
const P = require('./gerado/danfse');

const NAVEGADOR = [process.env.FGTS_CHROME, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find(p => p && fs.existsSync(p));
let falhas = 0, total = 0;
const igual = (nome, obtido, esperado) => { total++; if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU  ' + nome + '\n  obtido:   ' + JSON.stringify(obtido) + '\n  esperado: ' + JSON.stringify(esperado)); } };

const CNPJ = '99888777000100';
const CERTIDAO = '<h3>SECRETARIA DE ESTADO DE FAZENDA DE MINAS GERAIS</h3><p>Certidão de Débitos Tributários</p><p>Negativa</p><p>Data de emissão</p><p>22/12/2026</p><p>Data de validade</p><p>22/03/2027</p><p>CNPJ</p><p>99.888.777/0001-00</p>';
const TELA = (botao, script) => '<meta charset="utf-8"><p>CNPJ 99.888.777/0001-00</p><p>Data de validade 22/03/2027</p><p>Secretaria de Estado de Fazenda de Minas Gerais</p><h2>CDT emitida</h2><p>Situação: NEGATIVA</p>' + botao + '<p>VOLTAR PARA A PÁGINA INICIAL</p><script>' + script + '</script>';
const BOTAO = '<button onclick="baixar()"><span>BAIXAR CERTIDÃO</span></button>';
const TELAS = {
  blob: TELA(BOTAO, 'async function baixar(){const j=await (await fetch("/json")).json();const b=Uint8Array.from(atob(j.arquivo),c=>c.charCodeAt(0));const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([b],{type:"application/pdf"}));a.download="cdt.pdf";a.click()}'),
  janela: TELA(BOTAO, 'function baixar(){window.open("/pdf")}'),
  link: TELA('<a href="/anexo" download>BAIXAR CERTIDÃO</a>', ''),
  base64: TELA(BOTAO, 'async function baixar(){const j=await (await fetch("/json")).json();const a=document.createElement("a");a.href="data:application/pdf;base64,"+j.arquivo;a.download="cdt.pdf";a.click()}'),
  sozinho: TELA(BOTAO, 'function baixar(){location.href="/anexo"}'),
  nada: TELA(BOTAO, 'window.cliques=0;function baixar(){window.cliques++}'),
  html: TELA(BOTAO, 'function baixar(){window.open("/html")}'),
  menu: '<meta charset="utf-8"><p>Selecione uma das opções abaixo para emitir uma nova CDT</p>',
};

(async () => {
  if (!NAVEGADOR) { console.log('sem Chrome nem Edge neste computador: não testado'); return; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nads-cdt-'));
  const baixados = path.join(tmp, 'baixados'); fs.mkdirSync(baixados);
  const browser = await require('puppeteer-core').launch({ executablePath: NAVEGADOR, headless: true, userDataDir: path.join(tmp, 'perfil'), args: ['--lang=pt-BR', '--no-first-run'] });
  let servidor;
  try {
    const p0 = await browser.newPage();
    await p0.setContent('<meta charset="utf-8">' + CERTIDAO);
    const PDF = Buffer.from(await p0.pdf({ format: 'A4' }));
    await p0.close();
    servidor = http.createServer((q, r) => {
      const u = q.url.slice(1);
      if (u === 'pdf') { r.setHeader('Content-Type', 'application/pdf'); return r.end(PDF); }
      if (u === 'anexo') { r.setHeader('Content-Type', 'application/octet-stream'); r.setHeader('Content-Disposition', 'attachment; filename="cdt.pdf"'); return r.end(PDF); }
      if (u === 'json') { r.setHeader('Content-Type', 'application/json'); return r.end(JSON.stringify({ arquivo: PDF.toString('base64') })); }
      r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.end(TELAS[u] || '<p>erro</p>');
    });
    await new Promise(ok => servidor.listen(0, '127.0.0.1', ok));
    const raiz = 'http://127.0.0.1:' + servidor.address().port + '/';
    const cdp = await browser.target().createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: baixados, eventsEnabled: true });
    const rodar = async nome => {
      const page = await browser.newPage();
      try {
        await page.goto(raiz + nome);
        const desde = Date.now() - 50;
        const r = await R.esperarOPdfDaCdt(page, { passoMs: 200, voltas: nome === 'nada' || nome === 'html' || nome === 'menu' ? 8 : 40, pelaPasta: () => R.cdtNaPasta(baixados, desde, CNPJ) });
        const texto = r.pdf ? P.textoDoPdf(await P.itensDoPdf(new Uint8Array(r.pdf))) : '';
        const c = texto && P.certidaoEstadualDoTexto(texto);
        return { clicou: r.clicou, certidao: c ? [c.cnpj, c.emitidaEm, c.vence] : null, cliques: await page.evaluate(() => window.cliques).catch(() => null) };
      } finally { await page.close(); }
    };
    const BOA = [CNPJ, '2026-12-22', '2027-03-22'];
    for (const nome of ['blob', 'janela', 'link', 'base64', 'sozinho']) { const x = await rodar(nome); igual('o PDF por ' + nome, [x.clicou, x.certidao], [true, BOA]); }
    igual('a pasta do robô do FGTS fica sem a CDT', fs.readdirSync(baixados), []);
    const n = await rodar('nada'); igual('o botão que não entrega nada: sem PDF, um clique só', [n.clicou, n.certidao, n.cliques], [true, null, 1]);
    igual('a janela que não é PDF não vira certidão', (await rodar('html')).certidao, null);
    const m = await rodar('menu'); igual('o menu: não clica', [m.clicou, m.certidao], [false, null]);
    // o PDF de outro CNPJ e o de antes do clique ficam onde estão
    fs.writeFileSync(path.join(baixados, 'guia.pdf'), PDF);
    igual('na pasta: de outro CNPJ, ou de antes', [await R.cdtNaPasta(baixados, 0, '11222333000181'), await R.cdtNaPasta(baixados, Date.now() + 1e6, CNPJ), fs.existsSync(path.join(baixados, 'guia.pdf'))], [null, null, true]);
  } finally {
    if (servidor) servidor.close();
    await browser.close().catch(() => {});
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (_) { /* o Windows ainda segura o perfil */ }
  }
  console.log(falhas ? falhas + ' de ' + total + ' FALHARAM' : 'ok: ' + total + ' testes da CDT no navegador');
  process.exitCode = falhas ? 1 : 0;
})().catch(err => { console.error(err); process.exit(1); });
