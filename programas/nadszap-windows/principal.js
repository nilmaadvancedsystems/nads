// O Nadszap no Windows (22/12/2026, o dono: "gostei, da pra melhorar mais? pode ate ser um app externo"): o nads publicado numa
// janela própria, que fica perto do relógio, e a notificação desenhada por nós (cartoes.html), que não some sozinha e responde ali
// mesmo. Nada de banco aqui: quem lê, avisa e manda é o próprio site, pela ponte (ponte.js; no site, suporte/avisoDoComputador.ts).
const { app, BrowserWindow, ipcMain, Menu, nativeImage, net, screen, session, shell, Tray } = require('electron');
const path = require('path');
const { Fila, enderecoNosso, externoSeguro, lerAviso, LARGURA } = require('./fila');

const TESTE = !app.isPackaged && process.env.NADSZAP_ENDERECO;
const SITE = TESTE || 'https://nads.nilmacontabilidade.com';
const INICIO = SITE + '/tarefas/inicio';
const nosso = url => enderecoNosso(url, SITE);
const ICONE = path.join(__dirname, 'icone.png');
if (TESTE) app.setPath('userData', process.env.NADSZAP_PERFIL);
app.setAppUserModelId('br.com.nilma.nadszap');

let janela = null, cartoes = null, bandeja = null, saindo = false, escondidaDesde = Date.now(), caladoAte = 0;
const fila = new Fila(() => desenhar());

function abrirJanela() {
  if (!janela) return;
  if (janela.isMinimized()) janela.restore();
  janela.show();
  janela.focus();
}

function criarJanela(aparecer) {
  janela = new BrowserWindow({
    width: 1280, height: 820, minWidth: 420, minHeight: 560, show: aparecer, title: 'Nadszap', icon: ICONE, backgroundColor: '#111114', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'ponte.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  janela.removeMenu();
  // o X só esconde: continua avisando perto do relógio; para fechar de vez, "Sair" no ícone
  janela.on('close', e => { if (!saindo) { e.preventDefault(); janela.hide(); } });
  janela.on('hide', () => { escondidaDesde = Date.now(); });
  janela.on('page-title-updated', e => e.preventDefault());
  const w = janela.webContents;
  // só o nads abre aqui dentro; o resto vai para o navegador da pessoa
  w.on('will-navigate', (e, url) => { if (!nosso(url)) { e.preventDefault(); if (externoSeguro(url)) void shell.openExternal(url); } });
  w.setWindowOpenHandler(({ url }) => {
    if (nosso(url) || url === 'about:blank' || url.startsWith('blob:' + SITE)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: ICONE, webPreferences: { preload: undefined, contextIsolation: true, sandbox: true, nodeIntegration: false } } };
    if (externoSeguro(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  // F5 recarrega; sem internet na partida, tenta de novo
  w.on('before-input-event', (e, t) => { if (t.type === 'keyDown' && (t.key === 'F5' || (t.control && t.key.toLowerCase() === 'r'))) { e.preventDefault(); w.reload(); } });
  w.on('did-fail-load', (_e, codigo, _d, _u, principal) => { if (principal && codigo !== -3) setTimeout(() => void janela?.loadURL(INICIO).catch(() => {}), 15000); });
  w.on('render-process-gone', () => setTimeout(() => w.reload(), 3000));
  // a página nova não conhece os avisos da anterior: ela manda os dela
  w.on('did-start-navigation', d => { if (d.isMainFrame && !d.isSameDocument) fila.limpar(); });
  void janela.loadURL(INICIO).catch(() => { /* did-fail-load tenta de novo */ });
}

// ---------- os cartões ----------
function criarCartoes() {
  cartoes = new BrowserWindow({
    width: LARGURA, height: 10, show: false, frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, title: 'Nadszap',
    webPreferences: { preload: path.join(__dirname, 'cartoes-ponte.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  cartoes.setAlwaysOnTop(true, 'screen-saver');
  cartoes.webContents.on('will-navigate', e => e.preventDefault());
  cartoes.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  cartoes.on('close', e => { if (!saindo) e.preventDefault(); });
  void cartoes.loadFile(path.join(__dirname, 'cartoes.html'));
}
function desenhar() {
  if (!cartoes || cartoes.isDestroyed()) return;
  const vistos = Date.now() < caladoAte ? [] : fila.visiveis();
  cartoes.webContents.send('desenhar', { cartoes: vistos, mais: Math.max(0, fila.quantos() - vistos.length) });
  if (!vistos.length) cartoes.hide();
}
/** no canto de baixo da tela principal, da altura do que está desenhado; aparece sem roubar o teclado de quem está digitando */
function arrumar(altura) {
  const { x, y, width, height } = screen.getPrimaryDisplay().workArea, h = Math.min(Math.max(1, Math.ceil(altura)), height);
  cartoes.setBounds({ x: x + width - LARGURA, y: y + height - h, width: LARGURA, height: h });
  if (!cartoes.isVisible()) cartoes.showInactive();
}

// ---------- as mensagens entre as partes ----------
const doSite = e => janela && e.sender === janela.webContents && e.senderFrame === janela.webContents.mainFrame && nosso(e.senderFrame.url);
const dosCartoes = e => cartoes && e.sender === cartoes.webContents;
ipcMain.on('mostrar', (e, bruto) => { const a = doSite(e) && lerAviso(bruto); if (a) fila.mostrar(a); });
ipcMain.on('pendentes', (e, ids) => { if (doSite(e) && Array.isArray(ids)) fila.soEstas(ids.map(String)); });
ipcMain.on('fechar-todas', e => { if (doSite(e)) fila.limpar(); });
const esperando = new Map();
let pedidoN = 0;
ipcMain.on('resultado', (e, id, motivo) => { if (doSite(e)) { esperando.get(id)?.(String(motivo || '')); esperando.delete(id); } });
/** pede ao site; sem resposta em 30 s, avisa que não sabe se foi */
const pedirAoSite = pedido => new Promise(ok => {
  const id = ++pedidoN, relogio = setTimeout(() => { esperando.delete(id); ok('O nads não respondeu. Confira na conversa antes de mandar de novo.'); }, 30000);
  esperando.set(id, m => { clearTimeout(relogio); ok(m); });
  janela.webContents.send('acao', id, pedido);
});
ipcMain.on('altura', (e, h) => { if (dosCartoes(e) && Number.isFinite(h) && h > 0) arrumar(h); });
ipcMain.handle('agir', async (e, p) => {
  if (!dosCartoes(e) || !p || !fila.tem(String(p.conversa))) return '';
  const conversa = String(p.conversa), texto = String(p.texto || '').trim().slice(0, 3000);
  if (p.acao === 'fechar') { fila.tirar(conversa); return ''; }
  if (p.acao === 'lembrar') { fila.lembrar(conversa); return ''; }
  if (p.acao === 'responder') {
    if (!texto) return '';
    const motivo = await pedirAoSite({ acao: 'responder', conversa, texto });
    if (!motivo) fila.tirar(conversa);
    return motivo;
  }
  if (p.acao !== 'abrir' && p.acao !== 'aceitar') return '';
  fila.tirar(conversa);
  abrirJanela();
  return pedirAoSite({ acao: p.acao, conversa });
});

// ---------- o ícone perto do relógio ----------
const comOWindows = () => app.getLoginItemSettings({ args: ['--escondido'] }).openAtLogin;
function menuDaBandeja() {
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir o Nadszap', click: abrirJanela },
    { type: 'separator' },
    { label: 'Não avisar por 1 hora', type: 'checkbox', checked: Date.now() < caladoAte, click: () => { caladoAte = Date.now() < caladoAte ? 0 : Date.now() + 3600000; desenhar(); menuDaBandeja(); } },
    ...(app.isPackaged ? [{ label: 'Abrir junto com o Windows', type: 'checkbox', checked: comOWindows(), click: i => { app.setLoginItemSettings({ openAtLogin: i.checked, args: ['--escondido'] }); menuDaBandeja(); } }] : []),
    { type: 'separator' },
    { label: 'Sair', click: () => { saindo = true; app.quit(); } },
  ]));
}
function criarBandeja() {
  bandeja = new Tray(nativeImage.createFromPath(ICONE).resize({ width: 32, height: 32, quality: 'best' }));
  bandeja.setToolTip('Nadszap');
  bandeja.on('click', abrirJanela);
  bandeja.on('right-click', () => { menuDaBandeja(); });
  menuDaBandeja();
}

/** Escondido há meia hora e sem aviso na tela: se saiu versão nova do nads, recarrega (senão ficaria dias com o código velho). */
let versao = '';
async function conferirVersao() {
  try {
    const nova = String((await (await net.fetch(SITE + '/versao.json?' + Date.now(), { cache: 'no-store' })).json()).versao || '');
    if (!versao) { versao = nova; return; }
    if (nova && nova !== versao && !janela.isVisible() && !fila.quantos() && Date.now() - escondidaDesde > 1800000) { versao = nova; janela.webContents.reloadIgnoringCache(); }
  } catch { /* sem internet: na próxima */ }
}

if (!TESTE && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', abrirJanela);
  app.on('before-quit', () => { saindo = true; });
  app.on('window-all-closed', () => { /* fica no ícone */ });
  void app.whenReady().then(() => {
    // o microfone (áudio do WhatsApp) e copiar, só para o nads
    const PODE = new Set(['media', 'clipboard-read', 'clipboard-sanitized-write', 'notifications', 'fullscreen']);
    session.defaultSession.setPermissionRequestHandler((_w, p, ok, d) => ok(PODE.has(p) && nosso(d.requestingUrl)));
    session.defaultSession.setPermissionCheckHandler((_w, p, origem) => PODE.has(p) && nosso(origem));
    criarCartoes();
    criarJanela(!process.argv.includes('--escondido'));
    criarBandeja();
    screen.on('display-metrics-changed', desenhar);
    setInterval(() => fila.acordar(), 15000);
    if (!TESTE) { void conferirVersao(); setInterval(() => void conferirVersao(), 1800000); }
  });
}
