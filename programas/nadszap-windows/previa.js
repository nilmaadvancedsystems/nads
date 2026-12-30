// O arquivo aberto aqui dentro (30/12/2026, o dono: "coloca a visualizacao no app nao em outro que abre"). As telas do nads abrem
// arquivo com window.open: no navegador é uma aba, aqui era uma janela solta. Agora a "janela" que o site ganha é esta prévia, por cima
// do nads (a moldura é previa.html; o arquivo, uma página embaixo do título dela). Vale para o Drive e para todas as outras telas.
const path = require('path');

const TITULO = 52, FOLGA = { lado: 24, cima: 8, baixo: 20 }, BORDA = 8, SEM_MINIATURAS = '#navpanes=0&view=FitH';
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

/** `o`: { electron, site, janela(), nads(), alto(), claro(), nosso(url), fora(url) } */
function ligarPrevia(o) {
  const { ipcMain, WebContentsView } = o.electron;
  let moldura = null, arquivo = null, pagina = null, estado = null, relogio = 0;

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
  const tecla = (e, t) => { if (t.type === 'keyDown' && t.key === 'Escape') { e.preventDefault(); fechar(); } };
  function mostrar() { if (!estado || !estado.buscando) return; clearInterval(relogio); estado.buscando = false; arquivo.setVisible(true); pagina.focus(); desenhar(); }

  function fechar() {
    if (!estado) return;
    clearInterval(relogio);
    const j = o.janela(), a = arquivo, w = pagina;
    estado = null; arquivo = null; pagina = null;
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
      const url = w.getURL().replace(SEM_MINIATURAS, '');
      if (!url || url === 'about:blank') return;
      estado.nome = estado.nome || nomeDoEndereco(url); estado.baixar = url.startsWith('blob:') ? '' : url; estado.buscando = true; mostrar();
    });
    // o leitor de PDF tem o baixar e o imprimir dele
    w.on('did-frame-navigate', meu((_e, url) => { if (url.startsWith('chrome-extension://')) { estado.baixar = ''; desenhar(); } }));
    w.on('did-navigate', chegou);
    // "Abrindo guia.pdf" é o título que as telas põem enquanto o robô busca
    w.on('page-title-updated', meu((_e, t) => { const n = /^(?:Abrindo|Buscando)\s+"?(.+?)"?…?$/.exec(t); if (n) estado.nome = n[1]; else if (!estado.nome && w.getURL() === 'about:blank') estado.nome = t; desenhar(); }));
    w.on('will-navigate', (e, url) => {
      // o PDF na largura da caixa, sem a coluna das miniaturas (nos outros arquivos não muda nada)
      if ((ehArquivo(url) || url.startsWith('blob:') || o.teste) && !url.includes('#')) { e.preventDefault(); void w.executeJavaScript('location.href=' + JSON.stringify(url + SEM_MINIATURAS)).catch(() => {}); return; }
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
  const virouDownload = w => { if (pagina && w === pagina && estado.buscando) fechar(); };

  ipcMain.on('previa', (e, acao) => {
    if (!moldura || e.sender !== moldura.webContents || !estado) return;
    if (acao === 'fechar') fechar();
    else if (acao === 'baixar' && estado.baixar) o.nads().webContents.downloadURL(estado.baixar);
  });
  return { cabe: (url, detalhes) => cabeNaPrevia(url, detalhes, o.site), criar, fechar, arrumar, desenhar: () => desenhar(), virouDownload };
}
module.exports = { ligarPrevia, cabeNaPrevia, ehArquivo, nomeDoEndereco, lugares };
