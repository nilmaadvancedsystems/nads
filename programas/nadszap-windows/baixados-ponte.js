const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('baixados', {
  aoDesenhar: f => ipcRenderer.on('desenhar', (_e, d) => f(d)),
  aoAbrir: f => ipcRenderer.on('abriu', () => f()),
  aoFechar: f => ipcRenderer.on('fechou', () => f()),
  fazer: (acao, ids) => ipcRenderer.invoke('baixados', acao, ids || []),
  arrastar: ids => ipcRenderer.send('baixados-arrastar', ids),
  altura: h => ipcRenderer.send('baixados-altura', h),
  emCima: v => ipcRenderer.send('baixados-em-cima', v),
  tocou: () => ipcRenderer.send('baixados-tocou'),
});
