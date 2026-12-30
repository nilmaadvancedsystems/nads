// A ponte entre o nads e o aplicativo: o site só ganha estas funções (window.nadszapApp), nada do computador.
const { contextBridge, ipcRenderer, webFrame } = require('electron');
let agir = null;
ipcRenderer.on('acao', async (_e, id, pedido) => {
  let motivo = 'O nads ainda está abrindo. Tente de novo.';
  try { if (agir) motivo = await agir(pedido); } catch { motivo = 'Não deu certo. Abra a conversa e tente por lá.'; }
  ipcRenderer.send('resultado', id, motivo || '');
});
// "Não avisar por 1 hora" (o menu do ícone): o site não toca nesse período
let caladoAte = 0;
ipcRenderer.on('calado', (_e, ate) => { caladoAte = Number(ate) || 0; });
// a versão nova do aplicativo já baixada ('' = nenhuma): o botão Atualizar no cabeçalho do nads
let versaoNova = '', mudouAVersao = null;
ipcRenderer.on('versao', (_e, v) => { versaoNova = String(v || ''); if (mudouAVersao) mudouAVersao(); });
// os downloads: o site mostra o botão no cabeçalho; a lista é do aplicativo
let baixando = { baixando: 0, andamento: -1, tem: 0 }, mudouODownload = null;
ipcRenderer.on('downloads', (_e, r) => { baixando = r; if (mudouODownload) mudouODownload(); });
contextBridge.exposeInMainWorld('nadszapApp', {
  downloads: () => baixando,
  aoMudarDownloads: f => { mudouODownload = f; },
  abrirDownloads: () => ipcRenderer.send('downloads'),
  versaoNova: () => versaoNova,
  aoMudarVersao: f => { mudouAVersao = f; },
  atualizar: () => ipcRenderer.send('atualizar'),
  calado: () => Date.now() < caladoAte,
  mostrar: aviso => ipcRenderer.send('mostrar', aviso),
  pendentes: ids => ipcRenderer.send('pendentes', ids),
  fecharTodas: () => ipcRenderer.send('fechar-todas'),
  aoAgir: f => { agir = f; },
  /** o cabeçalho do nads é a barra da janela (null = deixou de ser): a altura dele e a cor do texto; 138 = os três botões do Windows */
  topo: t => {
    const zoom = webFrame.getZoomFactor();
    document.documentElement.style.setProperty('--botoes-da-janela', Math.ceil(138 / zoom) + 'px');
    ipcRenderer.send('topo', t && { altura: Math.round(Number(t.altura) * zoom), texto: String(t.texto) });
  },
});

// a cor do nads agora (claro ou escuro), para a barra de cima acompanhar
let cor = '';
function mandarACor() {
  const vidro = 'rgba(0, 0, 0, 0)', de = e => (e ? getComputedStyle(e).backgroundColor : vidro);
  const c = [document.body, document.documentElement].map(de).find(x => x !== vidro) || '';
  if (c && c !== cor) { cor = c; ipcRenderer.send('cor', c); }
}
window.addEventListener('DOMContentLoaded', () => {
  new MutationObserver(() => setTimeout(mandarACor, 60)).observe(document.documentElement, { attributes: true });
  new MutationObserver(() => setTimeout(mandarACor, 60)).observe(document.body, { attributes: true });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => setTimeout(mandarACor, 60));
  setTimeout(mandarACor, 300); setTimeout(mandarACor, 3000);
});
