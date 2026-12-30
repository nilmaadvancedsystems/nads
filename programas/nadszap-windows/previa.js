// O arquivo aberto aqui dentro (30/12/2026, o dono: "coloca a visualizacao no app nao em outro que abre"). As telas do nads abrem
// arquivo com window.open: no navegador é uma aba, aqui era uma janela solta. Agora a "janela" que o site ganha é esta prévia, por cima
// do nads (a moldura é previa.html; o arquivo, uma página embaixo do título dela). Vale para o Drive e para todas as outras telas.
const path = require('path');

const TITULO = 52, FOLGA = { lado: 24, cima: 8, baixo: 20 }, BORDA = 8, SEM_BARRA = '#toolbar=0&navpanes=0&view=FitH';
const ARQUIVOS = ['firebasestorage.googleapis.com', 'storage.googleapis.com'];
/** o endereço de um arquivo guardado pelo nads (o robô entrega o do Drive por ali) */
function ehArquivo(url) { try { const u = new URL(url); return u.protocol === 'https:' && ARQUIVOS.includes(u.hostname); } catch { return false; } }
/** a janelinha com tamanho pedido (imprimir o código, por exemplo) continua sendo janela */
const cabeNaPrevia = (url, detalhes, site) => !/\b(width|height|popup)\b/.test(detalhes || '') && (!url || url === 'about:blank' || url.startsWith('blob:' + site) || ehArquivo(url));
/** o nome pelo endereço do arquivo: o último pedaço do caminho */
function nomeDoEndereco(url) {
  if (!ehArquivo(url)) return '';
  try { return decodeURIComponent(new URL(url).pathname).split('/').pop() || ''; } catch { return ''; }
}
/** onde ficam a moldura e o arquivo, pelo tamanho da janela */
function lugares({ width, height }, alto) {
  const lado = width < 700 ? 8 : FOLGA.lado, y = alto + FOLGA.cima;
  const caixa = { x: lado, y, width: width - 2 * lado, height: Math.max(120, height - y - FOLGA.baixo) };
  return { caixa, arquivo: { x: caixa.x + BORDA, y: caixa.y + TITULO, width: caixa.width - 2 * BORDA, height: caixa.height - TITULO - BORDA } };
}

// O leitor de PDF do Chromium sem a barra escura dele (o dono: "nao quero esse layout de impressao"): os botões são os da moldura, e
// mexem no leitor por dentro. São nomes do leitor desta versão do Electron: ao subir o Electron, conferir os botões.
const LEITOR = "const v=document.querySelector('pdf-viewer'),p=v&&v.viewport;";
/** roda assim que o leitor nasce: o fundo em volta do papel, no tom do nads */
const fundoDoLeitor = claro => { const [r, g, b] = claro ? [238, 238, 240] : [34, 34, 38]; const cor = 'rgb(' + [r, g, b] + ')', n = 0xff000000 + r * 65536 + g * 256 + b;
  return "customElements.whenDefined('pdf-viewer').then(()=>{customElements.get('pdf-viewer').prototype.getBackgroundColor=()=>" + n + ";document.documentElement.style.background='" + cor + "';if(document.body)document.body.style.background='" + cor + "'});0"; };
/** a primeira vez: na largura, sem passar de 115% (o papel gigante cansa); depois, só diz a página e o zoom */
const OLHAR = '(()=>{' + LEITOR + 'if(!p||!p.documentDimensions&&!v.documentDimensions)return null;if(!window.nadsAjustou){window.nadsAjustou=1;if(p.getZoom()>1.15)p.setZoom(1.15)}return {pagina:p.getMostVisiblePage()+1,paginas:(v.documentDimensions||p.documentDimensions).pageDimensions.length,zoom:Math.round(p.getZoom()*100)}})()';
const NO_LEITOR = { mais: 'p.zoomIn()', menos: 'p.zoomOut()', largura: 'p.fitToWidth()', girar: 'v.rotateClockwise()', imprimir: 'v.currentController.print()' };

/** `o`: { electron, site, janela(), nads(), alto(), claro(), nosso(url), fora(url) } */
function ligarPrevia(o) {
  const { ipcMain, WebContentsView } = o.electron;
  let moldura = null, arquivo = null, pagina = null, leitor = null, estado = null, relogio = 0;

  const desenhar = () => { if (moldura && estado) moldura.webContents.send('previa', { ...estado, claro: o.claro(), caixa: lugares(o.janela().getContentBounds(), o.alto()).caixa, alto: o.alto() }); };
  function arrumar() {
    if (!estado || o.janela().isMinimized()) return;
    const b = o.janela().getContentBounds();
    moldura.setBounds({ x: 0, y: 0, width: b.width, height: b.height });
    arquivo?.setBounds(lugares(b, o.alto()).arquivo);
    desenhar();
  }
  function criarMoldura() {
    moldura = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'previa-ponte.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
    moldura.setBackgroundColor('#00000000');
    moldura.webContents.on('will-navigate', e => e.preventDefault());
    moldura.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    moldura.webContents.on('did-finish-load', desenhar);
    moldura.webContents.on('before-input-event', tecla);
    void moldura.webContents.loadFile(path.join(__dirname, 'previa.html'));
  }
  const noLeitor = codigo => (leitor && !leitor.isDestroyed() ? leitor.executeJavaScript(codigo).catch(() => null) : Promise.resolve(null));
  const mexer = acao => void noLeitor('(()=>{' + LEITOR + 'if(p)' + NO_LEITOR[acao] + ';return 0})()');
  const tecla = (e, t) => {
    if (t.type !== 'keyDown') return;
    const acao = t.key === 'Escape' ? 'fechar' : estado?.pdf && t.control && !t.alt ? { '+': 'mais', '=': 'mais', '-': 'menos', 0: 'largura', p: 'imprimir', P: 'imprimir' }[t.key] : '';
    if (!acao) return;
    e.preventDefault();
    if (acao === 'fechar') fechar(); else mexer(acao);
  };
  function mostrar() { if (!estado || !estado.buscando) return; if (!leitor) clearInterval(relogio); estado.buscando = false; arquivo.setVisible(true); pagina.focus(); desenhar(); }

  function fechar() {
    if (!estado) return;
    clearInterval(relogio);
    const j = o.janela(), a = arquivo, w = pagina;
    estado = null; arquivo = null; pagina = null; leitor = null;
    j.contentView.removeChildView(moldura); moldura.webContents.send('previa', null);
    if (a) j.contentView.removeChildView(a);
    // quando é o site que fecha, a página já se foi
    if (w && !w.isDestroyed()) w.close();
    if (j.isFocused()) o.nads().webContents.focus();
  }

  /** o createWindow do setWindowOpenHandler: devolve a página que o site pensa que é a janela nova */
  function criar(opcoes) {
    fechar();
    if (!moldura) criarMoldura();
    const v = arquivo = new WebContentsView({ ...opcoes, webPreferences: { ...opcoes.webPreferences, preload: undefined, contextIsolation: true, sandbox: true, nodeIntegration: false } }), w = pagina = v.webContents;
    v.setBorderRadius(8); v.setBackgroundColor('#ffffff'); v.setVisible(false);
    estado = { nome: '', buscando: true, baixar: '' };
    o.janela().contentView.addChildView(moldura); o.janela().contentView.addChildView(v);
    arrumar();
    moldura.webContents.focus();
    const meu = f => (...a) => { if (arquivo === v) f(...a); };
    const chegou = meu(() => {
      const url = w.getURL().replace(SEM_BARRA, '');
      if (!url || url === 'about:blank') return;
      estado.nome = estado.nome || nomeDoEndereco(url); estado.baixar = url.startsWith('blob:') ? '' : url; estado.buscando = true; mostrar();
    });
    w.on('did-frame-navigate', meu((_e, url, _c, _t, _p, processo, quadro) => {
      if (!url.startsWith('chrome-extension://')) return;
      leitor = o.electron.webFrameMain.fromId(processo, quadro);
      if (!leitor) return;
      void leitor.executeJavaScript(fundoDoLeitor(o.claro())).catch(() => {});
      clearInterval(relogio);
      relogio = setInterval(() => { if (arquivo === v) noLeitor(OLHAR).then(meu(d => { if (d && JSON.stringify(d) !== JSON.stringify(estado.pdf)) { estado.pdf = d; desenhar(); } })); }, 250);
    }));
    w.on('did-navigate', chegou);
    // "Abrindo guia.pdf" é o título que as telas põem enquanto o robô busca
    w.on('page-title-updated', meu((_e, t) => { const n = /^(?:Abrindo|Buscando)\s+"?(.+?)"?…?$/.exec(t); if (n) estado.nome = n[1]; else if (!estado.nome && w.getURL() === 'about:blank') estado.nome = t; desenhar(); }));
    w.on('will-navigate', (e, url) => {
      // o PDF na largura da caixa, sem a barra e as miniaturas do leitor (nos outros arquivos não muda nada)
      if ((ehArquivo(url) || url.startsWith('blob:') || o.teste) && !url.includes('#')) { e.preventDefault(); void w.executeJavaScript('location.href=' + JSON.stringify(url + SEM_BARRA)).catch(() => {}); return; }
      if (!ehArquivo(url) && !url.startsWith('blob:') && !o.nosso(url)) { e.preventDefault(); o.fora(url); if (arquivo === v) fechar(); }
    });
    w.setWindowOpenHandler(({ url }) => { o.fora(url); return { action: 'deny' }; });
    w.on('before-input-event', tecla);
    w.once('destroyed', () => setImmediate(meu(fechar)));
    // a tela que escreve o papel aqui em vez de ir a um endereço (imprimir): aparece quando tem o que ver
    clearInterval(relogio);
    relogio = setInterval(() => {
      if (arquivo !== v || w.isDestroyed()) return;
      if (w.getURL() && w.getURL() !== 'about:blank') return;
      w.executeJavaScript('[document.title,!!document.body&&document.body.children.length>0]').then(meu(([t, tem]) => { const n = /^Abrindo\s+(.+)$/.exec(t); if (t && !estado.nome) { estado.nome = n ? n[1] : t; desenhar(); } if (tem) mostrar(); }), () => {});
    }, 250);
    return w;
  }
  /** virou download (Word, .zip): não há o que ver aqui */
  /** o nome para o download que sai do leitor: o PDF feito na hora só tem um código no lugar do nome */
  const nomeDe = w => (pagina && w === pagina && estado.pdf && estado.nome ? estado.nome.replace(/(\.pdf)?$/i, '.pdf') : '');
  const virouDownload = w => { if (pagina && w === pagina && estado.buscando) fechar(); };

  ipcMain.on('previa', (e, acao) => {
    if (!moldura || e.sender !== moldura.webContents || !estado) return;
    if (acao === 'fechar') fechar();
    else if (acao === 'baixar' && estado.baixar) o.nads().webContents.downloadURL(estado.baixar);
    // o PDF feito na hora pelo nads não tem endereço que dure: quem baixa é o leitor, que já está com ele
    else if (acao === 'baixar' && estado.pdf) void noLeitor('(()=>{' + LEITOR + "v.onToolbarSave_?.(new CustomEvent('save',{detail:'ORIGINAL'}));return 0})()");
    else if (estado.pdf && Object.hasOwn(NO_LEITOR, acao)) mexer(acao);
  });
  return { cabe: (url, detalhes) => cabeNaPrevia(url, detalhes, o.site), criar, fechar, arrumar, desenhar: () => desenhar(), virouDownload, nomeDe };
}
module.exports = { ligarPrevia, cabeNaPrevia, ehArquivo, nomeDoEndereco, lugares };
