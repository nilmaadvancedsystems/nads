// A ponte entre o nads e o aplicativo: o site só ganha estas funções (window.nadszapApp), nada do computador.
const { contextBridge, ipcRenderer } = require('electron');
let agir = null;
ipcRenderer.on('acao', async (_e, id, pedido) => {
  let motivo = 'O nads ainda está abrindo. Tente de novo.';
  try { if (agir) motivo = await agir(pedido); } catch { motivo = 'Não deu certo. Abra a conversa e tente por lá.'; }
  ipcRenderer.send('resultado', id, motivo || '');
});
contextBridge.exposeInMainWorld('nadszapApp', {
  mostrar: aviso => ipcRenderer.send('mostrar', aviso),
  pendentes: ids => ipcRenderer.send('pendentes', ids),
  fecharTodas: () => ipcRenderer.send('fechar-todas'),
  aoAgir: f => { agir = f; },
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
