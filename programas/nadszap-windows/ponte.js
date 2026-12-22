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
