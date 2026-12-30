// Os downloads do NADS no Windows (30/12/2026, o dono: "refinando principalmente os downloads, ja q n tem selecao nem nada no app
// pra desktop"). Antes tudo caía calado em Downloads. Agora há a lista (baixados.html, no canto de cima): o andamento, abrir, ver na
// pasta, arrastar para fora, levar para outra pasta, e a escolha de onde salvar (sempre a mesma pasta ou perguntar cada vez).
// O arquivo é baixado numa pasta nossa e só vai para o lugar dele inteiro: é isso que deixa perguntar sem segurar o download.
const fs = require('fs');
const path = require('path');

const GUARDA = 40, /** em volta da caixa, para a sombra (o padding do body no baixados.css) */ FOLGA = { cima: 4, lado: 16, baixo: 24 }, JUNTOS_MS = 400, SOME_MS = 6000;

/** O nome que o Windows aceita, sem caminho escondido dentro. */
function nomeSeguro(nome) {
  // eslint-disable-next-line no-control-regex
  const limpo = String(nome || '').split(/[\\/]/).pop().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '').slice(-180);
  return !limpo || /^\.+$/.test(limpo) ? 'arquivo' : /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(limpo) ? '_' + limpo : limpo;
}
/** "nota.pdf", "nota (1).pdf"…: nunca por cima do que já existe. */
function lugarLivre(pasta, nome, existe = fs.existsSync) {
  const { name, ext } = path.parse(nomeSeguro(nome));
  let onde = path.join(pasta, name + ext);
  for (let n = 1; existe(onde); n++) onde = path.join(pasta, name + ' (' + n + ')' + ext);
  return onde;
}
const PROGRAMA = /\.(exe|msi|bat|cmd|com|scr|ps1|vbs|js|jse|wsf|hta|lnk|reg|jar|appx|msix|url|cpl|dll|iso)$/i;
/** programa não abre pelo clique na lista: mostra na pasta, e a pessoa decide */
const abreDireto = caminho => !PROGRAMA.test(caminho);

function mover(de, para) {
  fs.mkdirSync(path.dirname(para), { recursive: true });
  try { fs.renameSync(de, para); }
  catch (e) {
    if (e.code !== 'EXDEV') throw e;
    // outro disco (o G:, a rede): copia sem passar por cima, e só depois tira daqui
    fs.copyFileSync(de, para, fs.constants.COPYFILE_EXCL); fs.unlinkSync(de);
  }
}

/** O "substituir?" já foi respondido na janela do Windows. O antigo só sai com o novo inteiro ao lado; se ele está aberto (no Excel), o novo ganha o " (1)". */
function trocar(de, para) {
  const pasta = path.dirname(para), aoLado = lugarLivre(pasta, path.basename(para) + '.baixando');
  mover(de, aoLado);
  try { fs.renameSync(aoLado, para); return para; }
  catch { const outro = lugarLivre(pasta, path.basename(para)); fs.renameSync(aoLado, outro); return outro; }
}

/** A lista e as preferências, no disco da pessoa. Só os que terminaram ficam de uma vez para a outra. */
class Baixados {
  constructor(dados, padrao, agora = Date.now) {
    this.arquivo = path.join(dados, 'baixados.json'); this.padrao = padrao; this.agora = agora; this.itens = []; this.pasta = ''; this.perguntar = false; this.n = 0;
    try {
      const g = JSON.parse(fs.readFileSync(this.arquivo, 'utf8'));
      this.pasta = typeof g.pasta === 'string' ? g.pasta : ''; this.perguntar = g.perguntar === true;
      this.itens = (Array.isArray(g.itens) ? g.itens : []).filter(x => x && typeof x.caminho === 'string' && typeof x.nome === 'string').slice(0, GUARDA).map(x => ({ id: 'v' + ++this.n, nome: x.nome, caminho: x.caminho, total: +x.total || 0, recebido: +x.total || 0, em: +x.em || 0, estado: 'pronto', url: '' }));
    } catch { /* a primeira vez */ }
  }
  guardar() {
    const itens = this.itens.filter(x => x.estado === 'pronto').slice(0, GUARDA).map(({ nome, caminho, total, em }) => ({ nome, caminho, total, em }));
    try { fs.writeFileSync(this.arquivo, JSON.stringify({ pasta: this.pasta, perguntar: this.perguntar, itens })); } catch { /* na próxima */ }
  }
  /** a pasta escolhida; se ela sumiu (o pen drive saiu), a Downloads */
  destino() { try { if (this.pasta && fs.statSync(this.pasta).isDirectory()) return this.pasta; } catch { /* sumiu */ } return this.padrao; }
  novo(nome, total, url) {
    const x = { id: 'b' + ++this.n, nome: nomeSeguro(nome), caminho: '', total, recebido: 0, em: this.agora(), estado: 'baixando', url: /^https?:/i.test(url) ? url : '', porSegundo: 0 };
    this.itens.unshift(x);
    const prontos = this.itens.filter(i => i.estado !== 'baixando');
    for (const velho of prontos.slice(GUARDA)) this.itens.splice(this.itens.indexOf(velho), 1);
    return x;
  }
  achar(id) { return this.itens.find(x => x.id === id); }
  tirar(ids) { this.itens = this.itens.filter(x => x.estado === 'baixando' || !ids.includes(x.id)); this.guardar(); }
  baixando() { return this.itens.filter(x => x.estado === 'baixando'); }
  /** 0 a 1 somando todos; 2 = sem saber o tamanho; -1 = nada baixando */
  andamento() {
    const b = this.baixando();
    if (!b.length) return -1;
    return b.some(x => !x.total) ? 2 : b.reduce((s, x) => s + x.recebido, 0) / b.reduce((s, x) => s + x.total, 0);
  }
  paraATela() { return this.itens.map(({ id, nome, caminho, total, recebido, em, estado, url, porSegundo, erro }) => ({ id, nome, total, recebido, em, estado, porSegundo, erro: erro || '', pasta: caminho ? path.basename(path.dirname(caminho)) : '', sumiu: estado === 'pronto' && !fs.existsSync(caminho), denovo: !!url })); }
}

/**
 * Liga os downloads ao Electron. `o`: { electron, dados, icone, janela(), nads(), alto() (onde o cabeçalho termina), claro(), mudou(resumo) }.
 * Devolve { baixar (will-download), abrir, alternar, arrumar, ativos, resumo, salvarComo(url) }.
 */
function ligarDownloads(o) {
  const { app, dialog, ipcMain, nativeImage, Notification, shell, WebContentsView } = o.electron;
  const lista = new Baixados(o.dados, app.getPath('downloads'));
  const PARCIAL = path.join(o.dados, 'baixando');
  // o que ficou pela metade quando o aplicativo fechou não serve
  try { fs.rmSync(PARCIAL, { recursive: true, force: true }); fs.mkdirSync(PARCIAL, { recursive: true }); } catch { /* o download diz o erro */ }
  const itens = new Map(), vivos = new Set(), icones = new Map();
  // o ícone do Windows vai junto no arrastar; ele não espera, então fica pronto antes
  const guardarIcone = async x => { const ext = path.extname(x.caminho).toLowerCase(); if (!icones.has(ext)) try { icones.set(ext, await app.getFileIcon(x.caminho, { size: 'normal' })); } catch { /* vai o do nads */ } };
  for (const x of lista.itens) void guardarIcone(x);
  let painel = null, aberto = false, aMao = false, emCima = false, sumir = 0, altura = 200, fechouEm = 0, comDialogo = false;

  // ---------- a lista na tela ----------
  function arrumar() {
    if (!painel || o.janela().isMinimized()) return;
    const { width, height } = o.janela().getContentBounds(), largura = Math.min(420 + 2 * FOLGA.lado, width), y = o.alto() + 2;
    painel.setBounds({ x: width - largura + 6, y, width: largura, height: Math.max(80, Math.min(altura + FOLGA.cima + FOLGA.baixo, height - y)) });
  }
  function criar() {
    painel = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'baixados-ponte.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
    painel.setBackgroundColor('#00000000');
    painel.setVisible(false);
    o.janela().contentView.addChildView(painel);
    painel.webContents.on('will-navigate', e => e.preventDefault());
    painel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    painel.webContents.on('did-finish-load', desenhar);
    // clicou fora: fecha, como em todo menu
    painel.webContents.on('blur', () => { if (aberto && aMao && !comDialogo) fechar(); });
    void painel.webContents.loadFile(path.join(__dirname, 'baixados.html'));
  }
  function abrir(mao) {
    if (!painel) criar();
    clearTimeout(sumir);
    const antes = aberto;
    aberto = true; aMao = aMao || mao;
    // por cima do nads
    o.janela().contentView.addChildView(painel);
    arrumar(); painel.setVisible(true); desenhar();
    if (!antes) painel.webContents.send('abriu');
    if (mao) painel.webContents.focus();
  }
  function fechar() {
    if (!aberto) return;
    const tinhaFoco = painel.webContents.isFocused();
    aberto = false; aMao = false; emCima = false; fechouEm = Date.now(); clearTimeout(sumir);
    painel.setVisible(false); painel.webContents.send('fechou');
    if (tinhaFoco && o.janela().isFocused()) o.nads().webContents.focus();
  }
  // o clique no botão tira o foco da lista e ela já fechou: não é para abrir de novo
  const alternar = () => { if (aberto && aMao) fechar(); else if (Date.now() - fechouEm > 350) abrir(true); };
  function someSozinha() { clearTimeout(sumir); if (aberto && !aMao && !lista.baixando().length) sumir = setTimeout(() => { if (emCima) someSozinha(); else if (!aMao) fechar(); }, SOME_MS); }
  const resumo = () => ({ baixando: lista.baixando().length, andamento: lista.andamento(), tem: lista.itens.length });
  function desenhar() {
    const j = o.janela();
    if (j && !j.isDestroyed()) j.setProgressBar(lista.andamento());
    o.mudou(resumo());
    if (painel && aberto) painel.webContents.send('desenhar', { itens: lista.paraATela(), perguntar: lista.perguntar, pasta: lista.destino(), claro: o.claro() });
  }

  // ---------- onde salvar ----------
  let grupo = null;
  /** os que chegam juntos (Baixar tudo) são uma pergunta só: um arquivo, o nome e o lugar; vários, a pasta */
  function perguntar(x) {
    if (!grupo) {
      const g = grupo = { nomes: [], resposta: null };
      g.resposta = new Promise(ok => setTimeout(async () => {
        const um = g.nomes.length === 1, janela = o.janela(), base = lista.ultima || lista.destino();
        comDialogo = true;
        let r = null;
        try {
          if (um) { const d = await dialog.showSaveDialog(janela, { title: 'Salvar como', defaultPath: path.join(base, g.nomes[0]) }); r = d.canceled ? null : { arquivo: d.filePath }; }
          else { const d = await dialog.showOpenDialog(janela, { title: 'Onde salvar os ' + g.nomes.length + ' arquivos', buttonLabel: 'Salvar aqui', defaultPath: base, properties: ['openDirectory', 'createDirectory'] }); r = d.canceled ? null : { pasta: d.filePaths[0] }; }
        } catch { r = { pasta: lista.destino() }; }
        comDialogo = false; grupo = null;
        if (r) lista.ultima = r.pasta || path.dirname(r.arquivo);
        ok(r);
      }, JUNTOS_MS));
    }
    grupo.nomes.push(x.nome);
    const g = grupo, primeiro = g.nomes.length === 1;
    // quem chegou com a pergunta já aberta vai para a mesma pasta
    return g.resposta.then(r => (!r ? null : r.arquivo ? (primeiro ? r : { pasta: path.dirname(r.arquivo) }) : r));
  }
  let comoVezes = 0;

  function baixar(_e, item, nome) {
    const x = lista.novo(nome || item.getFilename(), item.getTotalBytes(), item.getURL()), parcial = path.join(PARCIAL, x.id + '-' + Date.now());
    itens.set(x.id, item);
    item.setSavePath(parcial);
    const como = comoVezes > 0;
    if (como) comoVezes--;
    const onde = lista.perguntar || como ? perguntar(x) : Promise.resolve({ pasta: lista.destino() });
    let marco = { em: Date.now(), bytes: 0 };
    let quedas = 0, caiu = false;
    item.on('updated', (_u, situacao) => {
      // a internet caiu no meio: o Chromium já tentou 5 vezes sozinho; mais uma daqui a pouco e, se não for, diz que falhou
      if (situacao === 'interrupted') { if (item.canResume() && !quedas++) setTimeout(() => { if (itens.has(x.id)) item.resume(); }, 5000); else { caiu = true; item.cancel(); } }
      x.recebido = item.getReceivedBytes(); x.total = item.getTotalBytes();
      const passou = Date.now() - marco.em;
      if (passou > 700) { x.porSegundo = (x.recebido - marco.bytes) / passou * 1000; marco = { em: Date.now(), bytes: x.recebido }; }
      desenhar();
    });
    const acabou = new Promise(ok => item.once('done', (_x, estado) => { x.recebido = item.getReceivedBytes(); itens.delete(x.id); ok(estado); }));
    void Promise.all([onde, acabou]).then(([r, estado]) => {
      // desistiu na pergunta: é como não ter baixado
      if (!r) { x.estado = 'cancelado'; lista.tirar([x.id]); fs.rmSync(parcial, { force: true }); }
      else if (estado === 'completed') {
        try {
          let para = r.arquivo;
          if (para) para = trocar(parcial, para); else { para = lugarLivre(r.pasta, x.nome); mover(parcial, para); }
          Object.assign(x, { estado: 'pronto', caminho: para, nome: path.basename(para), total: x.recebido, recebido: x.recebido, em: Date.now() });
          void guardarIcone(x);
        } catch { Object.assign(x, { estado: 'falhou', erro: 'Não consegui salvar nessa pasta.' }); fs.rmSync(parcial, { force: true }); }
      } else { Object.assign(x, estado === 'cancelled' && !caiu ? { estado: 'cancelado' } : { estado: 'falhou', erro: 'A internet caiu no meio.' }); fs.rmSync(parcial, { force: true }); }
      lista.guardar(); desenhar(); someSozinha();
      if (x.estado === 'pronto' || x.estado === 'falhou') avisar(x);
    });
    const j = o.janela();
    if (j.isVisible() && !j.isMinimized() && !lista.perguntar && !como) abrir(false); else desenhar();
    if (lista.perguntar || como) void onde.then(r => { if (r && j.isVisible()) { abrir(false); someSozinha(); } });
  }
  /** com a pessoa olhando o nads, a lista já diz; fora dele, a notificação do Windows */
  function avisar(x) {
    const deu = x.estado === 'pronto';
    if (o.janela().isFocused()) return;
    const aviso = new Notification({ title: deu ? x.nome : 'Não consegui baixar ' + x.nome, body: deu ? 'Baixado. Clique para ver na pasta.' : x.erro, icon: o.icone, silent: true });
    if (deu) aviso.on('click', () => shell.showItemInFolder(x.caminho));
    vivos.add(aviso); aviso.on('close', () => vivos.delete(aviso));
    aviso.show();
  }

  // ---------- o que a pessoa faz na lista ----------
  const daLista = e => painel && e.sender === painel.webContents;
  const prontos = ids => (Array.isArray(ids) ? ids : []).map(i => lista.achar(String(i))).filter(x => x && x.estado === 'pronto' && fs.existsSync(x.caminho));
  const escolherPasta = async (titulo, botao) => {
    comDialogo = true;
    try { const d = await dialog.showOpenDialog(o.janela(), { title: titulo, buttonLabel: botao, defaultPath: lista.destino(), properties: ['openDirectory', 'createDirectory'] }); return d.canceled ? '' : d.filePaths[0]; }
    finally { comDialogo = false; if (aberto) painel.webContents.focus(); }
  };
  const FAZER = {
    fechar,
    abrir: ids => { for (const x of prontos(ids)) { if (abreDireto(x.caminho)) void shell.openPath(x.caminho); else shell.showItemInFolder(x.caminho); } },
    pasta: ids => { const x = prontos(ids)[0]; if (x) shell.showItemInFolder(x.caminho); else void shell.openPath(lista.destino()); },
    cancelar: ids => { for (const i of ids) itens.get(String(i))?.cancel(); },
    denovo: ids => { for (const i of ids) { const x = lista.achar(String(i)); if (x && x.url && x.estado !== 'baixando') { lista.tirar([x.id]); o.nads().webContents.downloadURL(x.url); } } },
    tirar: ids => lista.tirar(ids.map(String)),
    limpar: () => lista.tirar(lista.itens.map(x => x.id)),
    perguntar: () => { lista.perguntar = !lista.perguntar; lista.guardar(); },
    destino: async () => { const p = await escolherPasta('Onde salvar o que for baixado', 'Salvar sempre aqui'); if (p) { lista.pasta = p; lista.guardar(); } },
    mover: async ids => {
      const quais = prontos(ids);
      if (!quais.length) return '';
      const p = await escolherPasta(quais.length > 1 ? 'Levar os ' + quais.length + ' arquivos para' : 'Levar "' + quais[0].nome + '" para', 'Mover para cá');
      if (!p) return '';
      let falhas = 0;
      for (const x of quais) { if (path.dirname(x.caminho) === p) continue; try { const para = lugarLivre(p, x.nome); mover(x.caminho, para); x.caminho = para; x.nome = path.basename(para); } catch { falhas++; } }
      lista.guardar();
      return falhas ? (falhas === 1 ? 'Um arquivo não saiu do lugar. Ele está aberto?' : falhas + ' arquivos não saíram do lugar. Estão abertos?') : '';
    },
  };
  ipcMain.handle('baixados', async (e, acao, ids) => {
    if (!daLista(e) || !Object.hasOwn(FAZER, acao)) return '';
    const r = await FAZER[acao](Array.isArray(ids) ? ids.slice(0, 200) : []);
    desenhar();
    return typeof r === 'string' ? r : '';
  });
  ipcMain.on('baixados-altura', (e, h) => { if (daLista(e) && Number.isFinite(h) && h > 0) { altura = Math.ceil(h); arrumar(); } });
  ipcMain.on('baixados-em-cima', (e, v) => { if (daLista(e)) emCima = v === true; });
  ipcMain.on('baixados-tocou', e => { if (daLista(e)) aMao = true; });
  // arrastar para o e-mail, o WhatsApp ou uma pasta: o arquivo de verdade
  ipcMain.on('baixados-arrastar', (e, ids) => {
    const quais = daLista(e) ? prontos(ids) : [];
    if (!quais.length) return;
    const icone = icones.get(path.extname(quais[0].caminho).toLowerCase()) || nativeImage.createFromPath(o.icone).resize({ width: 32, height: 32 });
    try { e.sender.startDrag({ file: quais[0].caminho, files: quais.map(x => x.caminho), icon: icone }); } catch { /* sumiu no meio */ }
  });
  return { baixar, abrir: () => abrir(true), alternar, fechar, arrumar, desenhar, resumo, ativos: () => lista.baixando().length, salvarComo: url => { comoVezes++; o.nads().webContents.downloadURL(url); } };
}

module.exports = { ligarDownloads, Baixados, nomeSeguro, lugarLivre, abreDireto, mover, trocar, GUARDA };
