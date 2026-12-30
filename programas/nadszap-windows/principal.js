// O NADS no Windows (22/12/2026, o dono: "gostei, da pra melhorar mais? pode ate ser um app externo"): o nads publicado numa
// janela própria, que fica perto do relógio, e a notificação desenhada por nós (cartoes.html), que não some sozinha e responde ali
// mesmo. Nada de banco aqui: quem lê, avisa e manda é o próprio site, pela ponte (ponte.js; no site, suporte/avisoDoComputador.ts).
const electron = require('electron');
const { app, BrowserWindow, clipboard, ipcMain, Menu, nativeImage, net, screen, session, shell, Tray, WebContentsView } = electron;
const fs = require('fs');
const path = require('path');
const { ligarAtualizacao, voltarEscondido } = require('./atualizar');
const { ligarDownloads } = require('./baixar');
const { ligarPrevia } = require('./previa');
const { claroOuEscuro, Fila, Calado, enderecoNosso, externoSeguro, lerAviso, textoDaFalha, LARGURA, lugarNaTela } = require('./fila');

const TESTE = !app.isPackaged && process.env.NADSZAP_ENDERECO;
const SITE = TESTE || 'https://nads.nilmacontabilidade.com';
const INICIO = SITE + '/tarefas/inicio';
const nosso = url => enderecoNosso(url, SITE);
const ICONE = path.join(__dirname, 'icone.png');
// a pasta continua a de quando se chamava Nadszap: trocar o nome não pode tirar a pessoa do login
app.setPath('userData', TESTE ? process.env.NADSZAP_PERFIL : path.join(app.getPath('appData'), 'Nadszap'));
// o de teste com outra identidade: com a mesma, o Windows punha o ícone do Electron no programa instalado
app.setAppUserModelId(TESTE ? 'br.com.nilma.nadszap.teste' : 'br.com.nilma.nadszap');
// escondido, o nads para de desenhar (a neve gastava 84% de um núcleo com a janela fechada), mas os relógios dele não podem cair
// para um por minuto: é por eles que o aviso sai na hora
app.commandLine.appendSwitch('disable-features', 'IntensiveWakeUpThrottling');

/** janela = a moldura com a nossa barra (barra.html); nads = o site, embaixo dela */
let nads = null, semInternet = false, fundo = '#111114', esperandoN = 0;
const BARRA = 36;
/** o cabeçalho do nads no lugar da nossa barra (o site novo pede pela ponte); null = a nossa */
let topo = null, relogioDoTopo = 0;
let atualizacao = null;
let janela = null, cartoes = null, bandeja = null, saindo = false, escondidaDesde = Date.now();
const calado = new Calado();
const fila = new Fila(() => desenhar());

function abrirJanela() {
  if (!janela) return;
  if (janela.isMinimized()) janela.restore();
  janela.show();
  janela.focus();
}

// ---------- a janela ----------
const ONDE = () => path.join(app.getPath('userData'), 'janela.json');
function lerLugar() { try { return JSON.parse(fs.readFileSync(ONDE(), 'utf8')); } catch { return null; } }
let relogioDoLugar = 0;
function guardarLugar() {
  clearTimeout(relogioDoLugar);
  relogioDoLugar = setTimeout(() => { if (!janela || janela.isDestroyed() || janela.isMinimized()) return; try { fs.writeFileSync(ONDE(), JSON.stringify({ ...janela.getNormalBounds(), maximizada: janela.isMaximized() })); } catch { /* na próxima */ } }, 500);
}
function arrumarNads() { const { width, height } = janela.getContentBounds(); const y = topo && !semInternet ? 0 : BARRA; nads.setBounds({ x: 0, y, width, height: Math.max(0, height - y) }); previa?.arrumar(); downloads?.arrumar(); }
function mudarBarra() {
  const texto = claroOuEscuro(fundo) === 'claro' ? '#1b1b1d' : '#f3f3f4', h = nads.webContents.navigationHistory;
  if (topo && !semInternet) janela.setTitleBarOverlay({ color: '#00000000', symbolColor: topo.claro ? '#f3f3f4' : '#1b1b1d', height: topo.altura });
  else janela.setTitleBarOverlay({ color: fundo, symbolColor: texto, height: BARRA });
  janela.webContents.send('estado', { fundo, texto, semInternet, escondida: !!topo && !semInternet, voltar: h.canGoBack(), avancar: h.canGoForward() });
}
function mudarTopo(t) { clearTimeout(relogioDoTopo); topo = t; arrumarNads(); mudarBarra(); }
const alto = () => (topo && !semInternet ? topo.altura : BARRA);
/**
 * Qualquer enfeite se mexendo faz a placa de vídeo redesenhar a janela inteira a cada quadro (120 por segundo), e com o vidro
 * embaçado do cabeçalho por cima, mais de um núcleo do processador com a janela parada. Aqui o cabeçalho é liso e os enfeites
 * do Natal ficam parados; a neve caindo e o trenó, que só existem se mexendo, saem.
 */
const LEVE = '.gh-header::before{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;background:var(--header-bg)!important;}'
  + '.natal-neve,.natal-treno{display:none!important;}'
  + ':is(.gh-header,.main,.drawer) [class*="natal-"],:is(.ini-cartao,.card)::before,:is(.ini-cartao,.card)::after{animation-iteration-count:1!important;}';
const NAVEGAR = {
  voltar: w => w.navigationHistory.goBack(), avancar: w => w.navigationHistory.goForward(),
  downloads: () => downloads?.alternar(),
  recarregar: w => { if (semInternet || !nosso(w.getURL())) void w.loadURL(INICIO).catch(() => {}); else w.reload(); },
};

function criarJanela(aparecer) {
  const lugar = lugarNaTela(lerLugar(), screen.getAllDisplays().map(d => d.workArea));
  janela = new BrowserWindow({
    width: 1280, height: 820, ...lugar, minWidth: 480, minHeight: 560, show: false, title: 'NADS', icon: ICONE, backgroundColor: fundo,
    titleBarStyle: 'hidden', titleBarOverlay: { color: fundo, symbolColor: '#f3f3f4', height: BARRA },
    webPreferences: { preload: path.join(__dirname, 'barra-ponte.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  janela.removeMenu();
  nads = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'ponte.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', spellcheck: true } });
  nads.setVisible(false);
  janela.contentView.addChildView(nads);
  arrumarNads();
  janela.webContents.on('will-navigate', e => e.preventDefault());
  janela.webContents.on('did-finish-load', mudarBarra);
  void janela.loadFile(path.join(__dirname, 'barra.html'));
  if (aparecer) { if (lugar.maximizada) janela.maximize(); janela.show(); } else if (lugar.maximizada) janela.once('show', () => janela.maximize());
  for (const ev of ['resize', 'maximize', 'unmaximize', 'restore', 'show']) janela.on(ev, () => { arrumarNads(); guardarLugar(); });
  janela.on('move', guardarLugar);
  // quem recebe o teclado é o nads, não a barra (e é por aí que ele sabe que a pessoa está olhando)
  janela.on('focus', () => { janela.flashFrame(false); if (nads.getVisible()) nads.webContents.focus(); });
  // o X só esconde: continua avisando perto do relógio; para fechar de vez, "Sair" no ícone
  janela.on('close', e => { if (!saindo) { e.preventDefault(); janela.hide(); } });
  janela.on('hide', () => { escondidaDesde = Date.now(); });
  const w = nads.webContents;
  // só o nads abre aqui dentro; o resto vai para o navegador da pessoa
  w.on('will-navigate', (e, url) => { if (!nosso(url)) { e.preventDefault(); if (externoSeguro(url)) void shell.openExternal(url); } });
  w.setWindowOpenHandler(({ url, features }) => {
    // o arquivo abre aqui dentro (previa.js)
    if (previa.cabe(url, features)) return { action: 'allow', createWindow: previa.criar };
    if (nosso(url) || url === 'about:blank' || url.startsWith('blob:' + SITE)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: ICONE, webPreferences: { preload: undefined, contextIsolation: true, sandbox: true, nodeIntegration: false } } };
    if (externoSeguro(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  w.on('before-input-event', (e, t) => {
    if (t.type !== 'keyDown') return;
    const k = t.key, zoom = t.control && !t.alt && { '+': 0.5, '=': 0.5, '-': -0.5, 0: 0 }[k];
    const fazer = k === 'F5' || (t.control && k.toLowerCase() === 'r') ? 'recarregar' : t.alt && k === 'ArrowLeft' ? 'voltar' : t.alt && k === 'ArrowRight' ? 'avancar' : t.control && !t.alt && !t.shift && k.toLowerCase() === 'j' ? 'downloads' : '';
    if (fazer) { e.preventDefault(); NAVEGAR[fazer](w); } else if (typeof zoom === 'number') { e.preventDefault(); w.setZoomLevel(zoom ? Math.max(-3, Math.min(3, w.getZoomLevel() + zoom)) : 0); }
  });
  // o botão direito: onde se escreve, corrigir, recortar, copiar e colar; no texto e no link, copiar
  w.on('context-menu', (_e, m) => {
    const itens = [];
    if (m.isEditable) {
      for (const certa of m.dictionarySuggestions.slice(0, 4)) itens.push({ label: certa, click: () => w.replaceMisspelling(certa) });
      if (m.misspelledWord) itens.push({ label: 'Adicionar ao dicionário', click: () => w.session.addWordToSpellCheckerDictionary(m.misspelledWord) }, { type: 'separator' });
      itens.push({ label: 'Recortar', role: 'cut', enabled: m.editFlags.canCut }, { label: 'Copiar', role: 'copy', enabled: m.editFlags.canCopy }, { label: 'Colar', role: 'paste', enabled: m.editFlags.canPaste }, { label: 'Selecionar tudo', role: 'selectAll' });
    } else if (m.selectionText.trim()) itens.push({ label: 'Copiar', role: 'copy' });
    if (m.mediaType === 'image' && /^(https?|blob|data):/.test(m.srcURL)) itens.push({ label: 'Salvar a imagem como…', click: () => downloads?.salvarComo(m.srcURL) }, { label: 'Copiar a imagem', click: () => w.copyImageAt(m.x, m.y) });
    if (m.linkURL) itens.push({ label: 'Copiar o link', click: () => clipboard.writeText(m.linkURL) });
    if (itens.length) Menu.buildFromTemplate(itens).popup({ window: janela });
  });
  // sem internet na partida: diz isso no lugar do nads e tenta de novo
  w.on('did-fail-load', (_e, codigo, _d, _u, principal) => {
    if (!principal || codigo === -3) return;
    semInternet = true; nads.setVisible(false); arrumarNads(); mudarBarra();
    setTimeout(() => { if (semInternet) void w.loadURL(INICIO).catch(() => {}); }, 15000);
  });
  w.on('did-navigate', (_e, _u, codigo) => { if (codigo > 0 && codigo < 400) { semInternet = false; nads.setVisible(true); if (janela.isFocused()) w.focus(); }
    // a página nova diz de novo se usa a barra; se não disser (a tela de entrar, por exemplo), volta a nossa
    clearTimeout(relogioDoTopo); relogioDoTopo = setTimeout(() => mudarTopo(null), 6000);
    arrumarNads(); mudarBarra();
  });
  w.on('did-navigate-in-page', (_e, _u, principal) => { if (principal) previa.fechar(); mudarBarra(); });
  // o que pesa sai (o dono, 22/12/2026: "ta travando mto"): ver LEVE
  w.on('dom-ready', () => { void w.insertCSS(LEVE, { cssOrigin: 'user' }).catch(() => {}); avisarOSite(); });
  w.on('render-process-gone', () => setTimeout(() => w.reload(), 3000));
  // a página nova não conhece os avisos da anterior: ela manda os dela
  w.on('did-start-navigation', d => { if (d.isMainFrame && !d.isSameDocument) { fila.limpar(); contar(0); previa.fechar(); } });
  void w.loadURL(INICIO).catch(() => { /* did-fail-load tenta de novo */ });
}
/** quantas conversas esperam a pessoa: no ícone da barra de tarefas e no do lado do relógio */
function contar(n) {
  if (n === esperandoN) return;
  esperandoN = n;
  janela.webContents.send('contar', n);
  bandeja?.setToolTip(n ? 'NADS · ' + n + (n === 1 ? ' conversa esperando' : ' conversas esperando') : 'NADS');
}

// ---------- os cartões ----------
function criarCartoes() {
  cartoes = new BrowserWindow({
    width: LARGURA, height: 10, show: false, frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, title: 'NADS',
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
  const vistos = calado.ligado() ? [] : fila.visiveis();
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
const doSite = e => nads && e.sender === nads.webContents && e.senderFrame === nads.webContents.mainFrame && nosso(e.senderFrame.url);
const daBarra = e => janela && e.sender === janela.webContents;
const dosCartoes = e => cartoes && e.sender === cartoes.webContents;
ipcMain.on('mostrar', (e, bruto) => { const a = doSite(e) && lerAviso(bruto); if (!a) return; fila.mostrar(a); if (!janela.isFocused() && janela.isVisible() && !calado.ligado()) janela.flashFrame(true); });
ipcMain.on('pendentes', (e, ids) => { if (doSite(e) && Array.isArray(ids)) { fila.soEstas(ids.map(String)); contar(ids.length); } });
ipcMain.on('cor', (e, c) => { if (doSite(e) && claroOuEscuro(c)) { fundo = c; mudarBarra(); downloads?.desenhar(); previa?.desenhar(); } });
ipcMain.on('topo', (e, t) => {
  if (!doSite(e)) return;
  const tom = t && claroOuEscuro(String(t.texto));
  mudarTopo(tom && t.altura >= 28 && t.altura <= 160 ? { altura: t.altura, claro: tom === 'claro' } : null);
});
ipcMain.on('downloads', e => { if (doSite(e)) downloads?.alternar(); });
ipcMain.on('atualizar', e => { if (doSite(e)) atualizacao?.instalar(false); });
ipcMain.on('barra', (e, acao) => { if (daBarra(e) && Object.hasOwn(NAVEGAR, acao)) NAVEGAR[acao](nads.webContents); });
ipcMain.on('selo', (e, url) => { if (daBarra(e) && (url === '' || /^data:image\/png;base64,/.test(url))) janela.setOverlayIcon(url ? nativeImage.createFromDataURL(url) : null, url ? esperandoN + ' esperando' : ''); });
ipcMain.on('fechar-todas', e => { if (doSite(e)) fila.limpar(); });
const esperando = new Map();
let pedidoN = 0;
ipcMain.on('resultado', (e, id, motivo) => { if (doSite(e)) { esperando.get(id)?.(String(motivo || '')); esperando.delete(id); } });
/** pede ao site; sem resposta no limite, avisa que não sabe se foi */
const pedirAoSite = (pedido, limite = 30000) => new Promise(ok => {
  const id = ++pedidoN, relogio = setTimeout(() => { esperando.delete(id); ok('O nads não respondeu. Confira na conversa antes de mandar de novo.'); }, limite);
  esperando.set(id, m => { clearTimeout(relogio); ok(m); });
  nads.webContents.send('acao', id, pedido);
});
ipcMain.on('altura', (e, h) => { if (dosCartoes(e) && Number.isFinite(h) && h > 0) arrumar(h); });
ipcMain.handle('agir', async (e, p) => {
  if (!dosCartoes(e) || !p || !fila.tem(String(p.conversa))) return '';
  const conversa = String(p.conversa), texto = String(p.texto || '').trim().slice(0, 3000);
  if (p.acao === 'fechar') { fila.tirar(conversa); return ''; }
  if (p.acao === 'lembrar') { fila.lembrar(conversa); return ''; }
  if (p.acao === 'responder') {
    if (!texto) return '';
    // o site espera o robô por 60 s antes de dizer "está na fila": aqui um pouco mais, para a resposta dele chegar
    const motivo = await pedirAoSite({ acao: 'responder', conversa, texto }, 70000);
    if (!motivo) fila.tirar(conversa);
    return motivo && textoDaFalha(motivo);
  }
  if (p.acao === 'ia') {
    // a IA leva uns segundos: o cartão sai já e só volta se ela não conseguir
    const era = fila.itens.get(conversa);
    fila.tirar(conversa);
    void pedirAoSite({ acao: 'ia', conversa }, 240000).then(motivo => { if (motivo) fila.devolver(era, textoDaFalha(motivo, 'A IA não respondeu: ')); });
    return '';
  }
  if (p.acao !== 'abrir' && p.acao !== 'aceitar') return '';
  fila.tirar(conversa);
  abrirJanela();
  return pedirAoSite({ acao: p.acao, conversa });
});

// ---------- o que se baixa (baixar.js) ----------
let downloads = null, previa = null;
const mandarDownloads = r => { if (nads && !nads.webContents.isDestroyed()) nads.webContents.send('downloads', r); if (janela && !janela.isDestroyed()) janela.webContents.send('downloads', r); };

// ---------- o ícone perto do relógio ----------
const comOWindows = () => app.getLoginItemSettings({ args: ['--escondido'] }).openAtLogin;
/** diz ao site se é para ficar calado (o toque é dele) e se há versão nova pronta (o botão Atualizar); vale também para a página que acabou de carregar */
const avisarOSite = () => {
  if (!nads || nads.webContents.isDestroyed()) return;
  nads.webContents.send('calado', calado.ate);
  nads.webContents.send('versao', atualizacao?.pronta() || '');
  if (downloads) mandarDownloads(downloads.resumo());
};
/** ligou, desligou ou a hora acabou: os cartões (guardados enquanto calado), o menu e o site */
function mudouOCalado() { desenhar(); menuDaBandeja(); avisarOSite(); }
function menuDaBandeja() {
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir o NADS', click: abrirJanela },
    { label: 'Downloads', accelerator: 'Ctrl+J', registerAccelerator: false, click: () => { abrirJanela(); downloads?.abrir(); } },
    { label: 'Recarregar', click: () => { NAVEGAR.recarregar(nads.webContents); abrirJanela(); } },
    { type: 'separator' },
    { label: 'Não avisar por 1 hora', type: 'checkbox', checked: calado.ligado(), click: () => { calado.alternar(); mudouOCalado(); } },
    ...(app.isPackaged ? [{ label: 'Abrir junto com o Windows', type: 'checkbox', checked: comOWindows(), click: i => { app.setLoginItemSettings({ openAtLogin: i.checked, args: ['--escondido'] }); menuDaBandeja(); } }] : []),
    { type: 'separator' },
    ...(atualizacao?.pronta() ? [{ label: 'Atualizar agora para a ' + atualizacao.pronta(), click: () => atualizacao.instalar(!janela.isVisible()) }] : []),
    { label: 'Versão ' + app.getVersion(), enabled: false },
    { label: 'Sair', click: () => { saindo = true; app.quit(); } },
  ]));
}
function criarBandeja() {
  bandeja = new Tray(nativeImage.createFromPath(ICONE).resize({ width: 32, height: 32, quality: 'best' }));
  bandeja.setToolTip('NADS');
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
    if (nova && nova !== versao && !janela.isVisible() && !fila.quantos() && !downloads.ativos() && Date.now() - escondidaDesde > 1800000) { versao = nova; nads.webContents.reloadIgnoringCache(); }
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
    try { session.defaultSession.setSpellCheckerLanguages(['pt-BR']); } catch { /* sem corretor */ }
    downloads = ligarDownloads({ electron, dados: app.getPath('userData'), icone: ICONE, janela: () => janela, nads: () => nads, alto, claro: () => claroOuEscuro(fundo) === 'claro', mudou: mandarDownloads });
    session.defaultSession.on('will-download', (e, item, w) => { downloads.baixar(e, item, previa.nomeDe(w)); previa.virouDownload(w); });
    previa = ligarPrevia({ electron, site: SITE, teste: !app.isPackaged, janela: () => janela, nads: () => nads, alto, claro: () => claroOuEscuro(fundo) === 'claro', nosso, fora: url => { if (externoSeguro(url)) void shell.openExternal(url); } });
    criarCartoes();
    // depois de se atualizar escondido, volta escondido
    const escondido = voltarEscondido(app.getPath('userData')) || process.argv.includes('--escondido');
    criarJanela(!escondido);
    criarBandeja();
    screen.on('display-metrics-changed', desenhar);
    setInterval(() => { fila.acordar(); if (calado.acabou()) mudouOCalado(); }, 15000);
    if (app.isPackaged) atualizacao = ligarAtualizacao({
      atualizador: require('electron-updater').autoUpdater, pasta: app.getPath('userData'), mudou: () => { menuDaBandeja(); avisarOSite(); }, saindo: () => { saindo = true; },
      ocioso: () => ({ visivel: janela.isVisible(), cartoes: fila.quantos() + downloads.ativos(), escondidaHa: Date.now() - escondidaDesde }),
    });
    if (!TESTE) { void conferirVersao(); setInterval(() => void conferirVersao(), 1800000); }
  });
}
